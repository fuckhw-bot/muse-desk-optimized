import { BrowserWindow, app, net, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { UpdateState } from '../src/types';

const GITHUB_OWNER = 'fuckhw-bot';
const GITHUB_REPO = 'muse-desk-optimized';
const RELEASES_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const RELEASES_PAGE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

function parseSemver(ver: string): [number, number, number] {
  const clean = ver.trim().replace(/^v/i, '').split('-')[0] ?? '0.0.0';
  const parts = clean.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function isNewerVersion(candidate: string, current: string): boolean {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

function formatReleaseNotes(raw: unknown): string | undefined {
  if (!raw) return undefined;
  let text = '';
  if (typeof raw === 'string') {
    text = raw;
  } else if (Array.isArray(raw)) {
    text = raw
      .map((entry) =>
        typeof entry === 'object' && entry !== null && 'note' in entry
          ? String((entry as { note?: unknown }).note ?? '')
          : ''
      )
      .filter(Boolean)
      .join('\n');
  }
  const formatted = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!formatted) return undefined;
  return formatted.length > 1200 ? `${formatted.slice(0, 1200)}…` : formatted;
}

function isSignatureError(msg: string): boolean {
  return /code signature|did not pass validation|not signed|未签名|签名.*(失败|无效)/i.test(msg);
}
const SIGNATURE_FALLBACK =
  '自动更新签名校验未通过（旧版本未签名）。请点「打开 GitHub 发布页」手动下载最新版 dmg 安装一次，之后即可自动更新。';

export class UpdateService {
  private mainWindow: BrowserWindow;
  private onBeforeInstall: () => void;
  private startupTimer: NodeJS.Timeout | null = null;
  private state: UpdateState;

  constructor(mainWindow: BrowserWindow, onBeforeInstall: () => void) {
    this.mainWindow = mainWindow;
    this.onBeforeInstall = onBeforeInstall;

    const canAutoInstall = app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR;
    this.state = {
      status: 'idle',
      currentVersion: app.getVersion(),
      canAutoInstall,
    };

    if (canAutoInstall) {
      this.wireAutoUpdater();
    }
  }

  private emitState(patch: Partial<UpdateState>): UpdateState {
    this.state = { ...this.state, ...patch };
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('update:state', this.state);
    }
    return this.state;
  }

  private wireAutoUpdater(): void {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowPrerelease = false;
    autoUpdater.allowDowngrade = false;
    // Pin the feed to this fork's releases even if an older packaged
    // app-update.yml still points at the upstream repository.
    autoUpdater.setFeedURL({
      provider: 'github',
      owner: GITHUB_OWNER,
      repo: GITHUB_REPO,
    });

    autoUpdater.on('checking-for-update', () => {
      this.emitState({ status: 'checking', errorMessage: undefined });
    });

    autoUpdater.on('update-available', (info) => {
      this.emitState({
        status: 'available',
        latestVersion: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes),
        releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tag/v${info.version}`,
        checkedAt: Date.now(),
        errorMessage: undefined,
      });
    });

    autoUpdater.on('update-not-available', (info) => {
      this.emitState({
        status: 'up-to-date',
        latestVersion: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes) ?? this.state.releaseNotes,
        releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tag/v${info.version}`,
        checkedAt: Date.now(),
        errorMessage: undefined,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      this.emitState({
        status: 'downloading',
        downloadPercent: Math.min(100, Math.max(0, Math.round(progress.percent))),
        bytesPerSecond: progress.bytesPerSecond,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      this.emitState({
        status: 'downloaded',
        latestVersion: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes) ?? this.state.releaseNotes,
        downloadPercent: 100,
      });
    });

    autoUpdater.on('error', (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (isSignatureError(msg)) {
        // Unsigned legacy build: ShipIt rejects the update. Fall back
        // to manual dmg download with a clear message, not raw error.
        this.emitState({
          status: 'error',
          canAutoInstall: false,
          errorMessage: SIGNATURE_FALLBACK,
          releaseUrl: this.state.latestVersion
            ? `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tag/v${this.state.latestVersion}`
            : RELEASES_PAGE,
          checkedAt: Date.now(),
        });
        return;
      }
      this.emitState({ status: 'error', errorMessage: msg, checkedAt: Date.now() });
    });
  }

  public getState(): UpdateState {
    return this.state;
  }

  public scheduleStartupCheck(enabled: boolean): void {
    if (!enabled) return;
    if (this.startupTimer) clearTimeout(this.startupTimer);
    this.startupTimer = setTimeout(() => {
      void this.checkForUpdates(true);
    }, 6000);
  }

  public async checkForUpdates(silentOnError = false): Promise<UpdateState> {
    if (this.state.status === 'downloading' || this.state.status === 'downloaded') {
      return this.state;
    }

    this.emitState({ status: 'checking', errorMessage: undefined });

    if (this.state.canAutoInstall) {
      try {
        await autoUpdater.checkForUpdates();
        return this.state;
      } catch (err) {
        if (silentOnError) {
          return this.emitState({ status: 'idle', errorMessage: undefined });
        }
        return this.emitState({
          status: 'error',
          errorMessage: err instanceof Error ? err.message : '检查更新失败',
          checkedAt: Date.now(),
        });
      }
    }

    // Fallback for Portable builds and local dev: query GitHub Releases API directly
    try {
      const res = await net.fetch(RELEASES_API, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'AIPro-Updater',
        },
      });
      if (!res.ok) {
        throw new Error(`GitHub API HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        tag_name?: string;
        body?: string;
        html_url?: string;
      };
      const latest = (data.tag_name ?? '').replace(/^v/i, '');
      if (latest && isNewerVersion(latest, this.state.currentVersion)) {
        return this.emitState({
          status: 'available',
          latestVersion: latest,
          releaseNotes: formatReleaseNotes(data.body),
          releaseUrl: data.html_url || RELEASES_PAGE,
          checkedAt: Date.now(),
          errorMessage: undefined,
        });
      }
      return this.emitState({
        status: 'up-to-date',
        latestVersion: latest || this.state.currentVersion,
        releaseNotes: formatReleaseNotes(data.body),
        releaseUrl: data.html_url || RELEASES_PAGE,
        checkedAt: Date.now(),
        errorMessage: undefined,
      });
    } catch (err) {
      if (silentOnError) {
        return this.emitState({ status: 'idle', errorMessage: undefined });
      }
      return this.emitState({
        status: 'error',
        errorMessage:
          err instanceof Error ? err.message : '无法连接 GitHub 检查更新，请检查网络或代理',
        checkedAt: Date.now(),
      });
    }
  }

  public async downloadUpdate(): Promise<void> {
    if (!this.state.canAutoInstall) {
      this.openReleasesPage(this.state.releaseUrl);
      return;
    }
    if (this.state.status === 'downloading' || this.state.status === 'downloaded') {
      return;
    }
    if (this.state.status !== 'available') {
      await this.checkForUpdates(false);
      if (this.getState().status !== 'available') return;
    }
    this.emitState({ status: 'downloading', downloadPercent: 0, errorMessage: undefined });
    try {
      await autoUpdater.downloadUpdate();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '下载更新失败';
      this.emitState(isSignatureError(msg)
        ? { status: 'error', canAutoInstall: false, errorMessage: SIGNATURE_FALLBACK,
            releaseUrl: RELEASES_PAGE }
        : { status: 'error', errorMessage: msg });
    }
  }

  public installUpdate(): void {
    if (!this.state.canAutoInstall || this.state.status !== 'downloaded') return;
    this.onBeforeInstall();
    autoUpdater.quitAndInstall(true, true);
  }

  public openReleasesPage(url?: string): void {
    const target = url || this.state.releaseUrl || RELEASES_PAGE;
    const allowedPrefix = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
    void shell.openExternal(target.startsWith(allowedPrefix) ? target : RELEASES_PAGE);
  }

  public dispose(): void {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
  }
}
