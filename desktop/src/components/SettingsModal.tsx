import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderArchive,
  Gauge,
  Lock,
  MoonStar,
  Network,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  Sun,
  Moon,
  SunMoon,
  Upload,
  X,
} from 'lucide-react';
import { assignProxiesRoundRobin, parseProxyList } from '../lib/parsers';
import { parseSyncStatus } from '../lib/syncPayload';
import { useModalA11y } from '../lib/useModalA11y';
import { accountPlatform, PLATFORM_LABEL } from '../types';
import { quotaReasonLabel } from '../lib/quota';
import type { Account, AccountRuntimeState, AppSettings, ProxyTestResult, StorageUsage, ThemeMode, UpdateState } from '../types';

interface SettingsModalProps {
  open: boolean;
  initialSection?: string;
  settings: AppSettings;
  accounts: Account[];
  runtime?: Record<string, AccountRuntimeState>;
  appVersion: string;
  totalMemoryMB: number;
  updateState: UpdateState;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<{ ok: boolean; error?: string }>;
  onHibernateInactive: () => Promise<void>;
  onCheckUpdates: () => Promise<void>;
  onDownloadUpdate: () => Promise<void>;
  onInstallUpdate: () => void;
}

function formatSpeed(bytesPerSecond?: number): string {
  if (!bytesPerSecond || bytesPerSecond <= 0) return '';
  if (bytesPerSecond >= 1024 * 1024) {
    return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`;
  }
  return `${Math.round(bytesPerSecond / 1024)} KB/s`;
}


function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialSection = 'general',
  settings,
  accounts,
  runtime = {},
  appVersion,
  totalMemoryMB,
  updateState,
  onClose,
  onUpdateSettings,
  onHibernateInactive,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
}) => {
  const [shortcutDraft, setShortcutDraft] = useState(settings.globalShortcut);
  const [proxyDraft, setProxyDraft] = useState(settings.globalProxyUrl);
  const [defaultUrlDraft, setDefaultUrlDraft] = useState(settings.defaultUrl);
  const [pinDraft, setPinDraft] = useState('');
  const [currentPinDraft, setCurrentPinDraft] = useState('');
  const [backupPassword, setBackupPassword] = useState('');
  const [testingProxy, setTestingProxy] = useState(false);
  const [proxyResult, setProxyResult] = useState<ProxyTestResult | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const maamFileInputRef = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState(initialSection);
  const [storage, setStorage] = useState<StorageUsage | null>(null);
  const [storageFailed, setStorageFailed] = useState(false);
  const [hibernating, setHibernating] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [syncDraft, setSyncDraft] = useState({
    mode: (settings.syncMode ?? 'nas-service') as 'webdav' | 'nas-service',
    host: settings.webdavHost ?? '',
    port: settings.webdavPort ?? 5005,
    https: Boolean(settings.webdavHttps),
    path: settings.webdavPath ?? '/',
    url: settings.webdavUrl ?? '',
    user: settings.webdavUser ?? '',
    password: '',
    nasUrl: settings.nasServiceUrl ?? '',
    nasToken: '',
  });
  const [syncPassword, setSyncPassword] = useState('');
  const [webdavBusy, setWebdavBusy] = useState('');
  const [syncAdvanced, setSyncAdvanced] = useState(false);
  const [autoSyncDraft, setAutoSyncDraft] = useState(true);
  const [syncResult, setSyncResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [poolText, setPoolText] = useState('');
  const [subUrl, setSubUrl] = useState('');
  const [poolBusy, setPoolBusy] = useState('');
  const [poolResults, setPoolResults] = useState<Record<string, ProxyTestResult>>({});
  const [onlyEmptyProxy, setOnlyEmptyProxy] = useState(true);
  const [quotaRefreshing, setQuotaRefreshing] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (open) {
      setShortcutDraft(settings.globalShortcut);
      setProxyDraft(settings.globalProxyUrl);
      setDefaultUrlDraft(settings.defaultUrl);
      setPinDraft('');
      setCurrentPinDraft('');
      setFeedback(null);
      setSyncDraft({
        mode: settings.syncMode ?? 'nas-service',
        host: settings.webdavHost ?? '',
        port: settings.webdavPort ?? 5005,
        https: Boolean(settings.webdavHttps),
        path: settings.webdavPath ?? '/',
        url: settings.webdavUrl ?? '',
        user: settings.webdavUser ?? '',
        password: '',
        nasUrl: settings.nasServiceUrl ?? '',
        nasToken: '',
      });
      setSyncPassword('');
      setSyncResult(null);
      setAutoSyncDraft(settings.webdavAutoSync !== false);
      // Configured WebDAV users land with 高级 open so their fields show.
      setSyncAdvanced(settings.syncMode === 'webdav' && Boolean(settings.webdavUser));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (open && section === 'performance') {
      setStorageFailed(false);
      void window.museDesk.getStorageUsage().then(setStorage).catch(() => { setStorage(null); setStorageFailed(true); });
    }
  }, [open, section]);
  useEffect(() => {
    if (!open) return;
    const known = ['security', 'general', 'appearance', 'performance', 'proxy', 'backup', 'update'];
    setSection(known.includes(initialSection) ? initialSection : 'general');
    // Secrets never linger in the form between opens.
    setBackupPassword('');
  }, [open, initialSection]);
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);
  const categories = [
    { id: 'security', label: '账号与安全', Icon: Lock },
    { id: 'general', label: '通用', Icon: SlidersHorizontal },
    { id: 'appearance', label: '外观', Icon: Palette },
    { id: 'performance', label: '性能与存储', Icon: Gauge },
    { id: 'proxy', label: '代理池', Icon: Network },
    { id: 'backup', label: '备份与同步', Icon: Archive },
    { id: 'update', label: '更新与关于', Icon: RefreshCw },
  ];

  if (!open) return null;

  const saveSyncSettings = () => onUpdateSettings({
    syncMode: syncDraft.mode,
    webdavHost: syncDraft.host.trim(),
    webdavPort: syncDraft.port || 5005,
    webdavHttps: syncDraft.https,
    webdavPath: syncDraft.path.trim() || '/',
    webdavUrl: syncDraft.url.trim(),
    webdavUser: syncDraft.user.trim(),
    webdavPassword: syncDraft.password,
    nasServiceUrl: syncDraft.nasUrl.trim(),
    nasToken: syncDraft.nasToken,
    webdavAutoSync: autoSyncDraft,
  });

  // The one simple form: save = verify address+token + sync now.
  // Direction (download/upload/merge) is decided in the main process.
  const handleSaveAndSync = async () => {
    if (syncPassword && syncPassword.length < 8) {
      setSyncResult({ ok: false, text: '同步密码至少 8 位。怎么办：自己定一串 8 位以上的密码，三端填同一个。' });
      return;
    }
    if (!syncPassword && !settings.hasSyncPassword) {
      setSyncResult({ ok: false, text: '还没填同步密码。怎么办：自己定一串 8 位以上的密码，三端填同一个，再点保存。' });
      return;
    }
    setWebdavBusy('save');
    setSyncResult(null);
    try {
      const saved = await saveSyncSettings();
      if (!saved.ok) {
        setSyncResult({ ok: false, text: saved.error || '保存失败，请检查填写内容后重试。' });
        return;
      }
      const res = await window.museDesk.syncNow(syncPassword);
      if (res.ok) {
        const time = new Date(res.syncedAt ?? Date.now())
          .toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
        setSyncResult({ ok: true, text: `已同步 ${time}。之后会自动同步，不用再管。` });
        setSyncDraft((d) => ({ ...d, nasToken: '', password: '' }));
        setSyncPassword('');
      } else {
        setSyncResult({ ok: false, text: res.error || '同步失败，请检查地址、令牌和同步密码后重试。' });
      }
    } finally { setWebdavBusy(''); }
  };

  const lastSyncTime = settings.lastSyncAt
    ? new Date(settings.lastSyncAt)
      .toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
    : '';

  const runSync = async (direction: 'up' | 'down') => {
    setWebdavBusy(direction);
    try {
      const saved = await saveSyncSettings();
      if (!saved.ok) { setFeedback(saved.error || '保存同步设置失败'); return; }
      const call = direction === 'up'
        ? window.museDesk.webdavSyncUp
        : window.museDesk.webdavSyncDown;
      let res = await call(syncPassword, false);
      if (!res.ok && res.conflict) {
        const when = res.remoteUpdatedAt
          ? new Date(res.remoteUpdatedAt).toLocaleString('zh-CN') : '未知时间';
        const proceed = window.confirm(
          `${res.error || '同步冲突'}\n远端数据：${when}${res.remoteDevice ? `（${res.remoteDevice}）` : ''}\n继续${direction === 'up' ? '覆盖上传' : '下载合并'}吗？`
        );
        if (!proceed) { setFeedback('已取消同步'); return; }
        res = await call(syncPassword, true);
      }
      setFeedback(res.ok
        ? direction === 'up'
          ? `加密同步已上传（${res.count ?? 0} 个账号配置${res.sessionsExported ? `，含 ${res.sessionsExported} 个账号的登录状态` : '，未开启登录状态同步的账号不含 Cookie'}）`
          : `已下载合并 ${res.count ?? 0} 个账号配置${res.added ? `，新增 ${res.added} 个` : ''}${res.sessionsApplied ? `，已同步登录状态：${(res.sessionNames ?? []).join('、')}` : ''}${res.sessionsSkipped ? `（${res.sessionsSkipped} 个登录状态未应用：本机更新或未开启）` : ''}`
        : `${direction === 'up' ? '上传' : '下载'}失败：${res.error || ''}`);
    } finally { setWebdavBusy(''); }
  };

  const handleSaveNetworkAndShortcut = async () => {
    const res = await onUpdateSettings({
      globalShortcut: shortcutDraft.trim(),
      globalProxyUrl: proxyDraft.trim(),
      defaultUrl: defaultUrlDraft.trim() || 'https://muse.ai',
    });
    if (res.ok) {
      setFeedback('设置已保存并生效');
      setTimeout(() => setFeedback(null), 2500);
    } else {
      setFeedback(res.error || '保存失败');
    }
  };

  const handleExport = async () => {
    if (!window.confirm('明文配置包含账号备注与代理地址（不含 Cookie）。建议优先使用加密导出。仍要导出明文吗？')) return;
    const json = await window.museDesk.exportConfig();
    const res = await window.museDesk.saveTextFile(
      `ai-pro-backup-${new Date().toISOString().slice(0, 10)}.json`, json
    );
    if (res.ok) setFeedback('明文配置已导出（不含 Cookie 与 PIN）');
    else if (res.error !== '已取消') setFeedback(res.error ?? '导出失败');
  };

  const handleEncryptedExport = async () => {
    if (backupPassword.length < 8) {
      setFeedback('加密备份密码至少 8 位');
      return;
    }
    try {
      const json = await window.museDesk.exportEncryptedConfig(backupPassword);
      const res = await window.museDesk.saveTextFile(
        `ai-pro-backup-encrypted-${new Date().toISOString().slice(0, 10)}.json`, json
      );
      if (res.ok) setFeedback('加密配置已导出（AES-256-GCM + scrypt）');
      else if (res.error !== '已取消') setFeedback(res.error ?? '加密导出失败');
    } catch {
      setFeedback('加密导出失败，请检查密码长度');
    }
  };

  const formatMaamFeedback = (res: Awaited<
    ReturnType<typeof window.museDesk.importMaamConfig>
  >): string => {
    if (!res.ok) return res.error || '叠号导入失败';
    const parts = [
      `新增 ${res.addedAccounts} 个账号`,
      res.updatedAccounts ? `更新 ${res.updatedAccounts} 个` : '',
      res.cookieCount
        ? `恢复 ${res.cookieAccounts} 个账号登录态（${res.cookieCount} 条 Cookie）` : '',
      res.proxiesApplied ? `应用 ${res.proxiesApplied} 个代理` : '',
      res.groupsImported ? `群聊记录 ${res.groupsImported} 个（存入笔记本）` : '',
      res.notesImported ? `笔记 ${res.notesImported} 条` : '',
      res.promptsImported ? `模板 ${res.promptsImported} 条` : '',
      ...res.warnings,
    ].filter(Boolean);
    return `叠号导入完成：${parts.join('；')}`;
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 64 * 1024 * 1024) {
      setFeedback('导入文件过大（>64MB），已拒绝');
      return;
    }
    const text = await file.text();
    // A 叠号 file picked in the generic picker must merge incrementally
    // (never overwrite): detect before choosing confirm wording. The
    // main process re-detects robustly (nested/snake_case shapes), so
    // this sniff only needs the common markers + .maam extension.
    const looksMaam = /\.maam$/i.test(file.name)
      || text.includes('MAAM_SYNC')
      || /"provider_?[Ii]d"\s*:/.test(text);
    if (looksMaam) {
      if (!window.confirm(
        '检测到这是叠号备份：将增量合并账号、代理、群聊记录、笔记与模板'
        + '（不删除/不覆盖现有数据），备份中的 Cookie 登录态会写入对应账号'
        + '的隔离空间。加密 .maam 需已在上方填入叠号的同步口令。继续吗？'
      )) return;
      const res = await window.museDesk.importMaamConfig(text, backupPassword);
      setFeedback(formatMaamFeedback(res));
      return;
    }
    if (!window.confirm('导入将覆盖当前账号配置（登录态不受影响），继续吗？')) {
      return;
    }
    const isEncrypted = text.includes('musedesk-encrypted-config');
    const res = isEncrypted
      ? await window.museDesk.importEncryptedConfig(text, backupPassword)
      : await window.museDesk.importConfig(text, backupPassword);
    if (res.maam) {
      setFeedback(formatMaamFeedback(res.maam));
    } else {
      setFeedback(
        res.ok ? `已成功导入 ${res.count ?? 0} 个账号配置` : res.error || '导入失败'
      );
    }
  };

  const handleImportMaamFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 64 * 1024 * 1024) {
      setFeedback('导入文件过大（>64MB），已拒绝');
      return;
    }
    if (!window.confirm(
      '从叠号导入将增量合并账号、代理、群聊记录、笔记与模板（不删除现有数据），'
      + '备份中的 Cookie 登录态会写入对应账号的隔离空间。继续吗？'
    )) return;
    const text = await file.text();
    const res = await window.museDesk.importMaamConfig(text, backupPassword);
    setFeedback(formatMaamFeedback(res));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--wf-scrim)] backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="AI Pro 设置中心" tabIndex={-1} className="w-full max-w-[860px] h-[86vh] flex flex-col rounded-[16px] bg-[var(--wf-canvas)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden wf-modal-pop">
        <div className="px-6 py-5 border-b border-[var(--wf-hairline)] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-[17px] font-semibold leading-tight text-[var(--wf-ink)]">
              AI Pro 设置中心
            </h2>
            <p className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">
              共 {accounts.length} 个账号 · {new Set(accounts.map((a) => accountPlatform(a))).size} 个平台 ·{' '}
              {accounts.filter((a) => { const rt = runtime[a.id]; return rt && !rt.needsLogin && rt.profileSyncState && ['synced','logged_in_syncing','sync_uncertain','sync_failed'].includes(rt.profileSyncState); }).length} 个已登录 · 每账号独立隔离
            </p>
          </div>
          <button
            type="button"
            onClick={onClose} aria-label="关闭"
            className="wf-press w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {feedback && (
          <div role="status" className="px-6 py-2.5 shrink-0 bg-[var(--wf-accent-soft)] text-[13px] leading-relaxed text-[var(--wf-ink)] border-b border-[var(--wf-hairline)]">
            {feedback}
          </div>
        )}
        <div className="flex min-h-0 flex-1">
          <nav className="w-[184px] shrink-0 border-r border-[var(--wf-hairline)] px-3 py-5 space-y-1" aria-label="设置分类">
            {categories.map((c) => (
              <button key={c.id} type="button" onClick={() => setSection(c.id)}
                aria-current={section === c.id ? 'page' : undefined}
                className={`w-full h-11 px-3 rounded-[10px] flex items-center gap-2.5 text-left text-[14px] transition-colors ${
                  section === c.id
                    ? 'bg-[var(--wf-accent-soft)] font-medium text-[var(--wf-ink)]'
                    : 'text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]/60'
                }`}>
                <c.Icon className={`w-[18px] h-[18px] shrink-0 ${section === c.id ? 'text-[var(--wf-accent)]' : ''}`} />
                {c.label}
              </button>
            ))}
          </nav>
        <div className="wf-scroll flex-1 min-w-0 px-6 py-5 overflow-y-auto flex flex-col gap-6">
          {/* Software Updates */}
          <section data-section="update" className={`${section === 'update' ? '' : 'hidden'} space-y-3 rounded-xl bg-[var(--wf-list)] px-6 py-5 flex-1`}>
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[var(--wf-ink)] pb-1">
                软件更新
              </h3>
              <span className="text-[12px] tabular-nums text-[var(--wf-tertiary)] shrink-0">
                当前版本 v{appVersion}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[16px] font-medium text-[var(--wf-ink)]">
                    {updateState.status === 'checking'
                      ? '正在检查新版本…'
                      : updateState.status === 'available'
                        ? `发现新版本 v${updateState.latestVersion}`
                        : updateState.status === 'downloading'
                          ? `正在下载更新 (${updateState.downloadPercent ?? 0}%)`
                          : updateState.status === 'downloaded'
                            ? `v${updateState.latestVersion} 已下载就绪`
                            : updateState.status === 'up-to-date'
                              ? '当前已是最新版本'
                              : updateState.status === 'error'
                                ? '检查更新失败'
                                : `AI Pro v${appVersion}`}
                  </span>
                  {updateState.status === 'up-to-date' && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--wf-accent)] shrink-0" />
                  )}
                  {(updateState.status === 'available' ||
                    updateState.status === 'downloaded') && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]">
                      NEW
                    </span>
                  )}
                </div>
                {updateState.status === 'error' && updateState.errorMessage && (
                  <p className="text-[12px] leading-relaxed text-[var(--wf-flag)] mt-1 break-all">
                    {updateState.errorMessage}
                  </p>
                )}
              </div>

              <div className="shrink-0 flex items-center gap-1.5">
                {updateState.status === 'available' && (
                  <button
                    type="button"
                    onClick={() => void onDownloadUpdate()}
                    className="wf-press h-10 px-4 rounded-full shrink-0 text-[13px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] inline-flex items-center gap-1.5"
                  >
                    {updateState.canAutoInstall ? (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        立即下载更新
                      </>
                    ) : (
                      <>
                        <ExternalLink className="w-3.5 h-3.5" />
                        前往下载新版
                      </>
                    )}
                  </button>
                )}

                {updateState.status === 'downloaded' && (
                  <button
                    type="button"
                    onClick={onInstallUpdate}
                    className="wf-press h-10 px-4 rounded-full shrink-0 text-[13px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] inline-flex items-center gap-1.5"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                    立即重启并安装
                  </button>
                )}

                {(updateState.status === 'idle' ||
                  updateState.status === 'up-to-date' ||
                  updateState.status === 'error' ||
                  updateState.status === 'checking') && (
                  <button
                    type="button"
                    disabled={updateState.status === 'checking'}
                    onClick={() => void onCheckUpdates()}
                    className="wf-press h-10 px-4 rounded-full shrink-0 text-[13px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[var(--wf-ink)] inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        updateState.status === 'checking' ? 'animate-spin' : ''
                      }`}
                    />
                    {updateState.status === 'checking' ? '检查中…' : '检查更新'}
                  </button>
                )}
              </div>
            </div>

            {updateState.status === 'downloading' && (
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-[var(--wf-well)] overflow-hidden" role="progressbar" aria-label="更新下载进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(updateState.downloadPercent ?? 0)}>
                  <div
                    className="h-full rounded-full bg-[var(--wf-accent)] transition-[width] duration-200 ease-out"
                    style={{ width: `${updateState.downloadPercent ?? 0}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[12px] text-[var(--wf-tertiary)] tabular-nums">
                  <span>{formatSpeed(updateState.bytesPerSecond)}</span>
                  <span>{updateState.downloadPercent ?? 0}%</span>
                </div>
              </div>
            )}

            {updateState.releaseNotes &&
              (updateState.status === 'available' ||
                updateState.status === 'downloading' ||
                updateState.status === 'downloaded' ||
                updateState.status === 'up-to-date') && (
                <div className="p-4 rounded-xl bg-[var(--wf-well)] border border-[var(--wf-hairline)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[var(--wf-secondary)]">
                      v{updateState.latestVersion || updateState.currentVersion} 更新内容
                    </span>
                    <button
                      type="button"
                      onClick={() => window.museDesk.openReleasesPage(updateState.releaseUrl)}
                      className="inline-flex items-center gap-1 px-1 py-1 -my-1 text-[12px] font-medium text-[var(--wf-accent)] hover:underline shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                      查看发布页
                    </button>
                  </div>
                  <div className="text-[12px] text-[var(--wf-secondary)] whitespace-pre-wrap max-h-40 overflow-y-auto leading-relaxed select-text">
                    {updateState.releaseNotes}
                  </div>
                </div>
              )}

            {updateState.status === 'error' && (
              <button
                type="button"
                onClick={() => window.museDesk.openReleasesPage()}
                className="inline-flex items-center gap-1 px-1 py-1 -my-1 text-[12px] font-medium text-[var(--wf-accent)] hover:underline shrink-0"
              >
                <ExternalLink className="w-3 h-3" />
                在浏览器中打开 GitHub Releases
              </button>
            )}

            <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer">
              <span className="text-[14px] text-[var(--wf-ink)]">
                启动时自动检查更新
              </span>
              <input
                type="checkbox"
                checked={settings.autoCheckUpdates}
                onChange={(e) =>
                  void onUpdateSettings({ autoCheckUpdates: e.target.checked })
                }
                className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]"
              />
            </label>
          </section>

          {/* Appearance */}
          <section data-section="appearance" className={`${section === 'appearance' ? '' : 'hidden'} space-y-3 rounded-xl bg-[var(--wf-list)] px-6 py-5 flex-1`}>
            <h3 className="text-[15px] font-semibold text-[var(--wf-ink)] pb-1">
              外观与材质
            </h3>

            {/* Warm Folio Segmented Well Capsule */}
            <div className="p-1 rounded-full bg-[var(--wf-well)] grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'light', label: '浅色纸感', Icon: Sun },
                  { id: 'dark', label: '深色浓缩', Icon: Moon },
                  { id: 'system', label: '跟随系统', Icon: SunMoon },
                ] as { id: ThemeMode; label: string; Icon: typeof Sun }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button" aria-pressed={settings.theme === item.id}
                  onClick={() => void onUpdateSettings({ theme: item.id })}
                  className={`h-10 rounded-full text-[13px] inline-flex items-center justify-center gap-1.5 transition-colors duration-150 ease-out ${
                    settings.theme === item.id
                      ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-xs'
                      : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  <item.Icon className="w-4 h-4" aria-hidden="true" />
                  {item.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[var(--wf-secondary)] mb-2">
                新建账号默认网址
              </label>
              <div className="flex gap-2">
                <input
                  type="text" aria-label="新建账号默认网址"
                  value={defaultUrlDraft}
                  onChange={(e) => setDefaultUrlDraft(e.target.value)}
                  className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] placeholder:text-[var(--wf-tertiary)] text-[var(--wf-ink)] outline-none select-text"
                />
                <button type="button"
                  disabled={defaultUrlDraft.trim() === settings.defaultUrl}
                  onClick={async () => {
                    const res = await onUpdateSettings({ defaultUrl: defaultUrlDraft.trim() || 'https://muse.ai' });
                    setFeedback(res.ok ? '默认网址已保存' : res.error || '保存失败');
                  }}
                  className="wf-press h-10 px-4 shrink-0 rounded-full text-[13px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] disabled:opacity-40">
                  保存
                </button>
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer">
              <div>
                <div className="text-[14px] text-[var(--wf-ink)]">
                  随 Muse 头像自动适配强调色
                </div>
                <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">
                  根据当前角色立绘主色调动态切换书签丝带与点缀色
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.dynamicAccent}
                onChange={(e) => void onUpdateSettings({ dynamicAccent: e.target.checked })}
                className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]"
              />
            </label>

            <label className={`flex items-center justify-between gap-4 py-2.5 ${/Win/.test(navigator.platform) ? 'cursor-pointer' : 'opacity-50'}`}>
              <div>
                <div className="text-[14px] text-[var(--wf-ink)]">
                  Windows 11 云母半透明材质 (Mica)
                </div>
                <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">
                  {/Win/.test(navigator.platform)
                    ? '让侧边栏与标题栏柔和透出桌面壁纸色调'
                    : '仅 Windows 11 可用，当前系统不生效'}
                </div>
              </div>
              <input
                type="checkbox" disabled={!/Win/.test(navigator.platform)}
                checked={settings.enableMica}
                onChange={(e) => void onUpdateSettings({ enableMica: e.target.checked })}
                className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]"
              />
            </label>

            <div className="flex items-center justify-between gap-4 py-2.5">
              <div>
                <div className="text-[14px] text-[var(--wf-ink)]">界面字号</div>
                <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">调整外壳根字号（账号网页缩放另行设置）</div>
              </div>
              <div className="p-1 rounded-full bg-[var(--wf-well)] grid grid-cols-3 gap-1 shrink-0">
                {([
                  { value: 0.9, label: '小' },
                  { value: 1, label: '标准' },
                  { value: 1.15, label: '大' },
                ] as const).map((item) => (
                  <button key={item.value} type="button"
                    onClick={() => void onUpdateSettings({ uiFontScale: item.value })}
                    aria-pressed={(settings.uiFontScale ?? 1) === item.value}
                    className={`h-9 px-4 rounded-full text-[13px] transition-colors ${
                      (settings.uiFontScale ?? 1) === item.value
                        ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-xs'
                        : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                    }`}>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--wf-hairline)]">
              <p className="text-[13px] font-medium text-[var(--wf-secondary)] mb-1">发现页管理</p>
              <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer">
                <span className="text-[14px] text-[var(--wf-ink)]">隐藏「双账号分屏剧场」入口</span>
                <input type="checkbox" checked={Boolean(settings.hideDiscoverTheater)}
                  onChange={(e) => void onUpdateSettings({ hideDiscoverTheater: e.target.checked })}
                  className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]" />
              </label>
              <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer">
                <span className="text-[14px] text-[var(--wf-ink)]">隐藏「技能 · MCP」入口</span>
                <input type="checkbox" checked={Boolean(settings.hideDiscoverSkills)}
                  onChange={(e) => void onUpdateSettings({ hideDiscoverSkills: e.target.checked })}
                  className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]" />
              </label>
            </div>
          </section>

          {/* Speed & Memory Optimization */}
          <section data-section="performance" className={`${section === 'performance' ? '' : 'hidden'} space-y-3 rounded-xl bg-[var(--wf-list)] px-6 py-5 flex-1`}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[15px] font-semibold text-[var(--wf-ink)] pb-1">
                  加载速度与内存休眠
                </h3>
                {totalMemoryMB > 0 && (
                  <p className="text-[12px] text-[var(--wf-tertiary)] tabular-nums mt-0.5">
                    当前活跃账号合计占用约 {totalMemoryMB} MB
                  </p>
                )}
              </div>
              <button
                type="button" disabled={hibernating}
                onClick={async () => {
                  setHibernating(true);
                  try { await onHibernateInactive(); setFeedback('后台账号已休眠'); }
                  finally { setHibernating(false); }
                }}
                className="wf-press inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[13px] font-medium shrink-0 bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[var(--wf-ink)] disabled:opacity-50"
              >
                <MoonStar className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
                {hibernating ? '休眠中…' : '立即休眠后台账号'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 py-2.5">
              <div>
                <div className="text-[14px] text-[var(--wf-ink)]">后台保活等级</div>
                <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">
                  {(settings.keepAliveLevel ?? 'standard') === 'off'
                    ? '关：最省电。隐藏账号的页面定时器被系统节流，后台新回复检测可能延迟；窗口最小化/进托盘后更易被系统挂起。'
                    : settings.keepAliveLevel === 'strong'
                      ? '强：隐藏账号不节流、不自动休眠，并阻止系统挂起/App Nap，后台检测最可靠；明显更耗电，笔记本建议插电使用。合盖/关机仍会停止。'
                      : '标准（推荐）：隐藏账号不节流，最小化/进托盘后继续接收回复并提醒；系统仍可休眠，耗电适中。自动休眠设置仍生效。'}
                </div>
              </div>
              <select
                aria-label="后台保活等级"
                value={settings.keepAliveLevel ?? 'standard'}
                onChange={(e) =>
                  void onUpdateSettings({
                    keepAliveLevel: e.target.value as 'off' | 'standard' | 'strong',
                  })
                }
                className="h-10 px-3.5 shrink-0 rounded-xl bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[13px] text-[var(--wf-ink)] outline-none"
              >
                <option value="off">关（最省电）</option>
                <option value="standard">标准（推荐）</option>
                <option value="strong">强（最可靠）</option>
              </select>
            </div>

            <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer">
              <div>
                <div className="text-[14px] text-[var(--wf-ink)]">
                  后台静默预热其他账号（推荐）
                </div>
                <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">
                  打开主号后自动在后台预载其余 Muse 账号，首次切换秒开不等待
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.preloadAccounts}
                onChange={(e) =>
                  void onUpdateSettings({ preloadAccounts: e.target.checked })
                }
                className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]"
              />
            </label>

            <div className="flex items-center justify-between gap-4 py-2.5">
              <span className="text-[14px] text-[var(--wf-ink)]">
                自动休眠闲置账号（已置顶账号除外）
              </span>
              <select
                aria-label="自动休眠闲置账号"
                value={settings.autoHibernateMinutes}
                onChange={(e) =>
                  void onUpdateSettings({ autoHibernateMinutes: Number(e.target.value) })
                }
                className="h-10 px-3.5 shrink-0 rounded-xl bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[13px] text-[var(--wf-ink)] outline-none"
              >
                <option value={0}>关闭</option>
                <option value={15}>15 分钟</option>
                <option value={30}>30 分钟</option>
                <option value={60}>60 分钟</option>
              </select>
            </div>
          <div className="flex items-center justify-between gap-4 py-2.5">
            <div>
              <div className="text-[14px] text-[var(--wf-ink)]">后台保活账号上限</div>
              <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">超过上限按最近使用顺序休眠（可见/置顶账号除外）</div>
            </div>
            <select
              aria-label="后台保活账号上限"
              value={settings.maxActiveAccounts ?? 6}
              disabled={Boolean(settings.onlyKeepCurrentAlive)}
              onChange={(e) => void onUpdateSettings({ maxActiveAccounts: Number(e.target.value) })}
              className="h-10 px-3.5 shrink-0 rounded-xl bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[13px] text-[var(--wf-ink)] outline-none disabled:opacity-50"
            >
              {[1, 2, 4, 6, 8, 12].map((n) => <option key={n} value={n}>{n} 个</option>)}
            </select>
          </div>
          <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer">
            <div>
              <div className="text-[14px] text-[var(--wf-ink)]">只保活当前账号</div>
              <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">分屏时保活左右屏；置顶账号仍不休眠。最省内存/流量</div>
            </div>
            <input type="checkbox" checked={Boolean(settings.onlyKeepCurrentAlive)}
              onChange={(e) => void onUpdateSettings({ onlyKeepCurrentAlive: e.target.checked })}
              className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]" />
          </label>

          <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer border-t border-[var(--wf-hairline)]">
            <div>
              <div className="text-[14px] text-[var(--wf-ink)]">极简缓存（推荐）</div>
              <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">
                限制网页缓存大小，切换账号与退出时自动清理；登录状态保留。
                代价：页面重新加载可能稍慢、流量略增。
              </div>
            </div>
            <input type="checkbox" checked={settings.minimalCache !== false}
              onChange={(e) => void onUpdateSettings({ minimalCache: e.target.checked })}
              className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]" />
          </label>

          <div className="flex items-center justify-between gap-4 py-2.5 border-t border-[var(--wf-hairline)]">
            <div>
              <div className="text-[14px] text-[var(--wf-ink)]">存储占用</div>
              <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1 tabular-nums">
                {storage
                  ? `数据目录 ${formatBytes(storage.totalBytes)} · 其中网页缓存 ${formatBytes(storage.cacheBytes)}`
                  : storageFailed ? '统计失败，重新打开本页重试' : '正在统计…'}
              </div>
            </div>
            <button type="button" disabled={clearingCache}
              onClick={async () => {
                if (!window.confirm('清理全部账号的网页缓存？登录状态（Cookie）会保留。')) return;
                setClearingCache(true);
                try {
                  const res = await window.museDesk.clearCache();
                  setFeedback(res.ok
                    ? `缓存已清理，释放约 ${formatBytes(res.freedBytes ?? 0)}`
                    : res.error || '清理失败');
                  setStorage(await window.museDesk.getStorageUsage());
                } finally {
                  setClearingCache(false);
                }
              }}
              className="wf-press h-10 px-4 rounded-full shrink-0 bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] disabled:opacity-50">
              {clearingCache ? '清理中…' : '清理缓存'}
            </button>
          </div>
          </section>

          {/* Desktop & Proxy */}
          <section data-section="general" className={`${section === 'general' ? '' : 'hidden'} space-y-3 rounded-xl bg-[var(--wf-list)] px-6 py-5 flex-1`}>
            <h3 className="text-[15px] font-semibold text-[var(--wf-ink)] pb-1">
              桌面行为与全局代理
            </h3>

            <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer">
              <div>
                <div className="text-[14px] text-[var(--wf-ink)]">
                  关闭窗口时隐藏到系统托盘（不退出）
                </div>
                <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">
                  已打开账号继续后台保活与新回复提醒；关闭此项则关窗即退出。托盘菜单可随时真正退出
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.minimizeToTray}
                onChange={(e) => void onUpdateSettings({ minimizeToTray: e.target.checked })}
                className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer">
              <div>
                <div className="text-[14px] text-[var(--wf-ink)]">
                  最小化按钮也隐藏到系统托盘
                </div>
                <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">
                  关闭时最小化到任务栏/Dock（保活不受影响）；开启后任务栏不占位，点托盘图标恢复
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(settings.minimizeButtonToTray)}
                onChange={(e) => void onUpdateSettings({ minimizeButtonToTray: e.target.checked })}
                className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer">
              <div>
                <div className="text-[14px] text-[var(--wf-ink)]">
                  重新打开时恢复上次会话
                </div>
                <div className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">
                  恢复退出前打开的账号及其标签页（受保活上限约束）；保活等级为「关」时不恢复后台账号
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.restoreSession !== false}
                onChange={(e) => void onUpdateSettings({ restoreSession: e.target.checked })}
                className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-2.5 cursor-pointer">
              <span className="text-[14px] text-[var(--wf-ink)]">
                静音新回复通知（仍显示未读徽标）
              </span>
              <input
                type="checkbox"
                checked={settings.muteNotifications}
                onChange={(e) => void onUpdateSettings({ muteNotifications: e.target.checked })}
                className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]"
              />
            </label>

            {/* Fixed-height single-line label rows: inputs share a baseline
                even if the longer proxy label would wrap in its column. */}
            <div className="grid grid-cols-2 gap-4 items-start">
              <div className="min-w-0">
                <label className="flex items-center h-5 text-[13px] font-medium leading-5 text-[var(--wf-secondary)] mb-2 whitespace-nowrap overflow-hidden text-ellipsis">
                  全局唤出快捷键
                </label>
                <input
                  type="text" aria-label="全局唤出快捷键"
                  value={shortcutDraft}
                  onChange={(e) => setShortcutDraft(e.target.value)}
                  placeholder="Alt+Shift+M"
                  className="w-full h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] placeholder:text-[var(--wf-tertiary)] text-[var(--wf-ink)] outline-none select-text"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2 h-5 mb-2">
                  <label className="min-w-0 text-[13px] font-medium leading-5 text-[var(--wf-secondary)] whitespace-nowrap overflow-hidden text-ellipsis" title="全局默认代理（留空走系统）">
                    全局默认代理（留空走系统）
                  </label>
                  <button
                    type="button"
                    disabled={testingProxy}
                    onClick={async () => {
                      setTestingProxy(true);
                      try {
                        const res = await window.museDesk.testProxy(proxyDraft);
                        setProxyResult(res);
                      } finally {
                        setTestingProxy(false);
                      }
                    }}
                    className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 px-1 py-0.5 -my-0.5 text-[12px] font-medium text-[var(--wf-accent)] hover:underline disabled:opacity-50"
                  >
                    <Activity className="w-3 h-3" />
                    {testingProxy ? '测速中…' : '测速'}
                  </button>
                </div>
                <input
                  type="text" aria-label="全局默认代理"
                  value={proxyDraft}
                  onChange={(e) => {
                    setProxyDraft(e.target.value);
                    setProxyResult(null);
                  }}
                  placeholder="http://127.0.0.1:7890"
                  className="w-full h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] placeholder:text-[var(--wf-tertiary)] text-[var(--wf-ink)] outline-none select-text"
                />
                {proxyResult && (
                  <p
                    className={`text-[12px] leading-relaxed mt-1.5 ${
                      proxyResult.ok ? 'text-[var(--wf-accent)]' : 'text-[var(--wf-flag)]'
                    }`}
                  >
                    {proxyResult.ok
                      ? `可用 ${proxyResult.latencyMs}ms${proxyResult.region ? ` · ${proxyResult.region}` : ''}${proxyResult.ip ? ` (${proxyResult.ip})` : ''}`
                      : `不可用：${proxyResult.error || '连接失败'}`}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end pt-1">
              <button
                type="button"
                onClick={() => void handleSaveNetworkAndShortcut()}
                className="wf-press h-10 px-5 rounded-full text-[13px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)]"
              >
                应用网络与快捷键设置
              </button>
            </div>
          </section>

          {/* Privacy Lock */}
          <section data-section="security" className={`${section === 'security' ? '' : 'hidden'} space-y-3 rounded-xl bg-[var(--wf-list)] px-6 py-5 flex-1`}>
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[var(--wf-ink)] pb-1">
                隐私锁保护 (PIN)
              </h3>
              {settings.pinHash && (
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--wf-accent)] shrink-0">
                  <Lock className="w-3 h-3" />
                  已启用
                </span>
              )}
            </div>

            {settings.pinHash && (
              <input
                type="password" aria-label="当前 PIN" autoComplete="current-password"
                value={currentPinDraft}
                onChange={(e) => setCurrentPinDraft(e.target.value)}
                placeholder="当前 PIN（修改/关闭时必填）…"
                className="w-full h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] placeholder:text-[var(--wf-tertiary)] text-[var(--wf-ink)] outline-none select-text"
              />
            )}
            <div className="flex items-center gap-2">
              <input
                type="password" aria-label="隐私锁 PIN" autoComplete="new-password"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value)}
                placeholder={settings.pinHash ? '输入新 PIN（至少 4 位）以修改…' : '设置锁屏 PIN（至少 4 位）…'}
                className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] placeholder:text-[var(--wf-tertiary)] text-[var(--wf-ink)] outline-none select-text"
              />
              <button
                type="button"
                disabled={pinDraft.trim().length < 4}
                title={pinDraft.trim().length < 4 ? 'PIN 至少 4 位' : undefined}
                onClick={async () => {
                  const res = await window.museDesk.setPin(pinDraft, currentPinDraft);
                  if (res.ok) {
                    setPinDraft('');
                    setCurrentPinDraft('');
                    setFeedback('隐私锁 PIN 已保存');
                  } else {
                    setFeedback(res.error ?? 'PIN 保存失败');
                  }
                }}
                className="wf-press h-10 px-5 rounded-full text-[13px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] disabled:opacity-40"
              >
                {settings.pinHash ? '更新 PIN' : '启用锁屏'}
              </button>
              {settings.pinHash && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm('关闭隐私锁？之后打开应用不再需要 PIN。')) return;
                    const res = await window.museDesk.clearPin(currentPinDraft);
                    if (res.ok) {
                      setCurrentPinDraft('');
                      setFeedback('隐私锁已关闭');
                    } else {
                      setFeedback(res.error ?? '关闭隐私锁失败');
                    }
                  }}
                  className="wf-press h-10 px-5 rounded-full text-[13px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-danger-solid)]/12 hover:text-[var(--wf-flag)] text-[var(--wf-secondary)]"
                >
                  清除
                </button>
              )}
            </div>

            {settings.pinHash && (
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-[14px] text-[var(--wf-ink)]">
                  电脑空闲自动锁定
                </span>
                <select
                  aria-label="电脑空闲自动锁定"
                  value={settings.autoLockMinutes}
                  onChange={(e) =>
                    void onUpdateSettings({ autoLockMinutes: Number(e.target.value) })
                  }
                  className="h-10 px-3.5 shrink-0 rounded-xl bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[13px] text-[var(--wf-ink)] outline-none"
                >
                  <option value={0}>关闭</option>
                  <option value={5}>5 分钟</option>
                  <option value={15}>15 分钟</option>
                  <option value={30}>30 分钟</option>
                </select>
              </div>
            )}
          </section>

          {/* Backup */}
          <section data-section="backup" className={`${section === 'backup' ? '' : 'hidden'} space-y-3 rounded-xl bg-[var(--wf-list)] px-6 py-5 flex-1`}>
            <h3 className="text-[15px] font-semibold text-[var(--wf-ink)] pb-1">
              配置备份与整机迁移
            </h3>
            <input
              type="password" aria-label="加密备份密码" autoComplete="off"
              value={backupPassword}
              onChange={(e) => setBackupPassword(e.target.value)}
              placeholder="备份密码 / 叠号同步口令（导入加密文件或 .maam 时填这里）"
              className="w-full h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] placeholder:text-[var(--wf-tertiary)] text-[var(--wf-ink)] outline-none select-text"
            />
            <button
              type="button"
              onClick={() => void handleEncryptedExport()}
              className="wf-press w-full h-10 rounded-full bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] text-[13px] font-medium text-white flex items-center justify-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              加密导出配置（推荐，AES-256-GCM）
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleExport()}
                className="wf-press flex-1 h-10 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                明文导出（有警告）
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="wf-press flex-1 h-10 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                导入配置 JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json,.maam,text/plain"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
            </div>
            <button
              type="button"
              onClick={() => maamFileInputRef.current?.click()}
              className="wf-press w-full h-10 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] flex items-center justify-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
              从叠号导入（.maam 加密备份 / 明文 JSON，增量合并）
            </button>
            <input
              ref={maamFileInputRef}
              type="file"
              accept=".maam,application/json,.json,text/plain"
              onChange={(e) => void handleImportMaamFile(e)}
              className="hidden"
            />
            <p className="text-[12px] text-[var(--wf-tertiary)] leading-relaxed">
              叠号 .maam 需先在上方填入叠号的同步口令；导入合并账号、代理、Cookie 登录态、群聊记录、笔记与模板，不覆盖现有数据。选错按钮也没关系：「导入配置 JSON」选到 .maam 会自动识别并增量合并。
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await window.museDesk.backupEnvironment();
                  if (res.ok) setFeedback(`完整环境已备份至 ${res.path}`);
                  else if (res.error) setFeedback(res.error);
                }}
                className="wf-press flex-1 h-10 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] flex items-center justify-center gap-1.5"
              >
                <Archive className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
                打包完整环境 (.zip，含登录态，明文！)
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await window.museDesk.restoreEnvironment();
                  if (res.ok) setFeedback('环境已恢复，应用即将重启');
                  else if (res.error) setFeedback(res.error);
                }}
                className="wf-press flex-1 h-10 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] flex items-center justify-center gap-1.5"
              >
                <FolderArchive className="w-3.5 h-3.5" />
                从 .zip 恢复环境
              </button>
            </div>
            <p className="text-[12px] text-[var(--wf-flag)] leading-relaxed">
              完整环境 .zip 含全部登录态且未加密，等同账号凭证，请只存放在可信位置；日常迁移优先用加密配置导出。
            </p>
            <div className="pt-4 border-t border-[var(--wf-hairline)] space-y-3">
              <p className="text-[13px] font-medium text-[var(--wf-secondary)]">NAS 同步</p>
              {/* One clear status line, plain Chinese. */}
              {syncResult ? (
                <p role="status" className={`text-[13px] leading-relaxed ${syncResult.ok ? 'text-[var(--wf-accent)]' : 'text-[var(--wf-flag)]'}`}>
                  {syncResult.ok ? '✅ ' : '❌ '}{syncResult.text}
                </p>
              ) : settings.lastSyncError ? (
                <p className="text-[13px] leading-relaxed text-[var(--wf-flag)]">
                  ❌ 同步失败：{settings.lastSyncError}
                </p>
              ) : settings.lastSyncAt ? (
                <p className="text-[13px] leading-relaxed text-[var(--wf-accent)]">
                  ✅ 已同步 {lastSyncTime}
                  {(() => {
                    const st = parseSyncStatus(settings.lastSyncNotice);
                    const dev = st.deviceName || st.device;
                    return dev ? ` · ${dev}` : '';
                  })()}
                  {autoSyncDraft ? ' · 自动同步已开启' : ''}
                </p>
              ) : (
                <p className="text-[13px] leading-relaxed text-[var(--wf-tertiary)]">
                  还没同步过。填下面三项，点保存即可，之后自动同步。
                </p>
              )}

              {syncDraft.mode === 'nas-service' ? (
                <>
                  <div>
                    <label htmlFor="sync-nas-url" className="text-[13px] text-[var(--wf-ink)]">1. NAS 地址</label>
                    <input id="sync-nas-url" type="text" value={syncDraft.nasUrl}
                      onChange={(e) => setSyncDraft((d) => ({ ...d, nasUrl: e.target.value }))}
                      placeholder="http://192.168.1.10:18787（你的 NAS 地址）" aria-label="NAS 地址" autoComplete="off" spellCheck={false}
                      className="mt-1.5 w-full h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
                    <p className="mt-1 text-[12px] leading-relaxed text-[var(--wf-tertiary)]">
                      在飞牛打开「AI Pro 同步」应用，状态页上复制地址粘贴到这里。
                    </p>
                    {/^http:\/\//i.test(syncDraft.nasUrl.trim())
                      && !/^http:\/\/(localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(syncDraft.nasUrl.trim()) && (
                      <p className="mt-1 text-[12px] leading-relaxed text-[var(--wf-flag)]">
                        注意：这是公网 HTTP 地址，访问令牌将以明文传输。建议改用 HTTPS 或仅在局域网/VPN 内同步。
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="sync-nas-token" className="text-[13px] text-[var(--wf-ink)]">2. 访问令牌</label>
                    <input id="sync-nas-token" type="password" value={syncDraft.nasToken}
                      onChange={(e) => setSyncDraft((d) => ({ ...d, nasToken: e.target.value }))}
                      placeholder={settings.hasNasToken ? '已保存，留空不改' : '粘贴 NAS 状态页生成的那串令牌'}
                      aria-label="访问令牌" autoComplete="off" spellCheck={false}
                      className="mt-1.5 w-full h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
                    <p className="mt-1 text-[12px] leading-relaxed text-[var(--wf-tertiary)]">
                      NAS 状态页首次打开会生成令牌，复制过来；三端填同一个。
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-[12px] leading-relaxed text-[var(--wf-tertiary)]">
                  当前用 WebDAV 同步（账号在下方高级设置里）。想更省事，可在高级设置切回「NAS 服务」，
                  只需地址 + 令牌 + 同步密码。
                </p>
              )}
              <div>
                <label htmlFor="sync-password" className="text-[13px] text-[var(--wf-ink)]">
                  {syncDraft.mode === 'nas-service' ? '3. 同步密码' : '同步密码'}
                </label>
                <input id="sync-password" type="password" value={syncPassword}
                  onChange={(e) => setSyncPassword(e.target.value)}
                  placeholder={settings.hasSyncPassword ? '已保存，留空不改' : '自己定一串 8 位以上，三端填同一个'}
                  aria-label="同步密码" autoComplete="off"
                  className="mt-1.5 w-full h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--wf-tertiary)]">
                  数据先用同步密码加密再存到 NAS，NAS 上只有密文。密码忘了无法找回，请记好。
                </p>
              </div>

              <button type="button" disabled={webdavBusy !== ''}
                onClick={() => void handleSaveAndSync()}
                className="wf-press w-full h-11 rounded-full bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] text-white text-[14px] font-medium disabled:opacity-50">
                {webdavBusy === 'save' ? '正在连接 NAS 并同步…' : '保存并立即同步'}
              </button>
              <p className="text-[12px] leading-relaxed text-[var(--wf-tertiary)]">
                保存时会自动测试连接并同步一次；之后启动、改动后和每 5 分钟自动同步，
                不用手动上传下载。
              </p>

              <button type="button" aria-expanded={syncAdvanced}
                onClick={() => setSyncAdvanced((v) => !v)}
                className="wf-press h-9 px-3 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] text-[var(--wf-secondary)]">
                {syncAdvanced ? '收起高级设置' : '高级设置（WebDAV / 手动同步）'}
              </button>

              {syncAdvanced ? (
                <div className="space-y-3 rounded-xl bg-[var(--wf-well)]/50 px-4 py-4">
                  <div className="p-1 rounded-full bg-[var(--wf-well)] grid grid-cols-2 gap-1">
                    {([
                      { id: 'nas-service', label: 'NAS 服务（推荐）' },
                      { id: 'webdav', label: 'WebDAV' },
                    ] as const).map((item) => (
                      <button key={item.id} type="button" aria-pressed={syncDraft.mode === item.id}
                        onClick={() => setSyncDraft((d) => ({ ...d, mode: item.id }))}
                        className={`h-10 rounded-full text-[13px] transition-colors ${
                          syncDraft.mode === item.id
                            ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-xs'
                            : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                        }`}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                  {syncDraft.mode === 'webdav' ? (
                    <>
                      <p className="text-[12px] leading-relaxed text-[var(--wf-tertiary)]">
                        飞牛 fnOS 先开启 WebDAV 服务（默认端口 5005，HTTPS 5006），
                        再填主机、路径与飞牛账号密码。
                      </p>
                      <div className="grid grid-cols-[1fr_110px] gap-2">
                        <input type="text" value={syncDraft.host}
                          onChange={(e) => setSyncDraft((d) => ({ ...d, host: e.target.value }))}
                          placeholder="主机，如 nas.example.com 或 192.168.1.10" aria-label="WebDAV 主机"
                          className="h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
                        <input type="number" value={syncDraft.port}
                          onChange={(e) => setSyncDraft((d) => ({ ...d, port: e.target.value === '' ? 0 : Math.min(65535, Math.max(0, Number(e.target.value) || 0)) }))}
                          placeholder="5005" aria-label="WebDAV 端口"
                          className="h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
                      </div>
                      <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
                        <input type="text" value={syncDraft.path}
                          onChange={(e) => setSyncDraft((d) => ({ ...d, path: e.target.value }))}
                          placeholder="路径，如 /dav/共享文件夹/" aria-label="WebDAV 路径"
                          className="h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
                        <label className="flex items-center gap-1.5 text-[13px] text-[var(--wf-secondary)] cursor-pointer">
                          <input type="checkbox" checked={syncDraft.https}
                            onChange={(e) => setSyncDraft((d) => ({
                              ...d, https: e.target.checked,
                              port: e.target.checked && d.port === 5005 ? 5006
                                : !e.target.checked && d.port === 5006 ? 5005 : d.port,
                            }))}
                            className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]" />
                          HTTPS
                        </label>
                      </div>
                      <input type="text" value={syncDraft.url}
                        onChange={(e) => setSyncDraft((d) => ({ ...d, url: e.target.value }))}
                        placeholder="完整 WebDAV 地址（可选，填了则覆盖上方主机/端口/路径）"
                        aria-label="WebDAV 完整地址"
                        className="w-full h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
                      <div className="grid grid-cols-2 gap-2">
                        <input type="text" value={syncDraft.user}
                          onChange={(e) => setSyncDraft((d) => ({ ...d, user: e.target.value }))}
                          placeholder="WebDAV 账号" aria-label="WebDAV 账号" autoComplete="off"
                          className="h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
                        <input type="password" value={syncDraft.password}
                          onChange={(e) => setSyncDraft((d) => ({ ...d, password: e.target.value }))}
                          placeholder={settings.hasWebdavPassword ? 'WebDAV 密码（已保存，留空不改）' : 'WebDAV 密码'}
                          aria-label="WebDAV 密码" autoComplete="off"
                          className="h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
                      </div>
                    </>
                  ) : null}
                  <label className="flex items-center justify-between gap-4 py-1 cursor-pointer">
                    <span className="text-[13px] text-[var(--wf-ink)]">
                      自动同步（默认开：启动、改动后、每 5 分钟）
                    </span>
                    <input type="checkbox" checked={autoSyncDraft}
                      onChange={async (e) => {
                        setAutoSyncDraft(e.target.checked);
                        await onUpdateSettings({ webdavAutoSync: e.target.checked });
                      }}
                      className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]" />
                  </label>
                  <label className="flex items-center justify-between gap-4 py-1 cursor-pointer">
                    <span className="text-[13px] text-[var(--wf-ink)]">
                      同步登录状态（本机总开关；仍需逐账号在编辑朋友中开启）
                      <span className="block text-[12px] leading-relaxed text-[var(--wf-flag)] mt-1">
                        Cookie 等同密码：NAS 文件已加密，但同步密码勿泄露。关闭后本机不发送也不接收任何登录状态。
                      </span>
                    </span>
                    <input type="checkbox" checked={settings.syncLoginStateEnabled !== false}
                      onChange={async (e) => {
                        await onUpdateSettings({ syncLoginStateEnabled: e.target.checked });
                      }}
                      className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]" />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={webdavBusy !== ''}
                      onClick={async () => {
                        setWebdavBusy('test');
                        try {
                          await saveSyncSettings();
                          const res = await window.museDesk.webdavTest();
                          setFeedback(res.ok ? '✅ 连接正常，令牌也正确' : `❌ ${res.error || '连接失败'}`);
                        } finally { setWebdavBusy(''); }
                      }}
                      className="wf-press h-10 px-4 rounded-full shrink-0 bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] disabled:opacity-50">
                      {webdavBusy === 'test' ? '测试中…' : '测试连接'}
                    </button>
                    <button type="button"
                      disabled={webdavBusy !== '' || (syncPassword.length > 0 && syncPassword.length < 8)}
                      onClick={() => void runSync('up')}
                      className="wf-press h-10 px-4 rounded-full shrink-0 bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] disabled:opacity-50">
                      {webdavBusy === 'up' ? '上传中…' : '手动上传'}
                    </button>
                    <button type="button"
                      disabled={webdavBusy !== '' || (syncPassword.length > 0 && syncPassword.length < 8)}
                      onClick={() => void runSync('down')}
                      className="wf-press h-10 px-4 rounded-full shrink-0 bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] disabled:opacity-50">
                      {webdavBusy === 'down' ? '下载中…' : '手动下载合并'}
                    </button>
                  </div>
                  <p className="text-[12px] leading-relaxed text-[var(--wf-tertiary)]">
                    同步账号配置、提示词、笔记本与安全设置；逐账号开启「同步登录状态」后
                    Cookie 也随加密文件传输。令牌、WebDAV 密码与同步密码只存系统安全存储。
                  </p>
                </div>
              ) : null}
            </div>

          </section>

          {/* Proxy pool */}
          <section data-section="proxy" className={`${section === 'proxy' ? '' : 'hidden'} space-y-3 rounded-xl bg-[var(--wf-list)] px-6 py-5 flex-1`}>
            <h3 className="text-[15px] font-semibold text-[var(--wf-ink)] pb-1">代理池</h3>
            <p className="text-[12px] leading-relaxed text-[var(--wf-tertiary)]">
              粘贴多行代理（http/https/socks5，支持 host:port、user:pass@host:port、host:port:user:pass），
              或拉取 Clash 订阅。vmess/vless/ss/trojan 等协议桌面端无客户端，会被计为不支持并跳过——
              这类节点请先在 Clash 等本地客户端里转成 http/socks 端口再填。
            </p>
            <textarea value={poolText} onChange={(e) => { setPoolText(e.target.value); setPoolResults({}); }}
              rows={5} spellCheck={false} placeholder={'http://127.0.0.1:7890\nsocks5://user:pass@1.2.3.4:1080'}
              aria-label="代理列表"
              className="w-full px-3.5 py-3 rounded-xl bg-[var(--wf-well)] text-[14px] leading-relaxed text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text resize-y" />
            <div className="flex items-center gap-2">
              <input type="text" value={subUrl} onChange={(e) => setSubUrl(e.target.value)}
                placeholder="Clash 订阅地址 https://…" aria-label="Clash 订阅地址"
                className="flex-1 h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
              <button type="button" disabled={!subUrl.trim() || poolBusy !== ''}
                onClick={async () => {
                  setPoolBusy('fetch');
                  try {
                    const res = await window.museDesk.fetchProxySubscription(subUrl.trim());
                    if (res.ok && res.text) {
                      setPoolText(res.text);
                      setPoolResults({});
                      setFeedback('订阅已拉取，请确认下方解析结果');
                    } else {
                      setFeedback(res.error || '订阅拉取失败');
                    }
                  } finally { setPoolBusy(''); }
                }}
                className="wf-press h-10 px-4 rounded-full shrink-0 bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] disabled:opacity-50">
                {poolBusy === 'fetch' ? '拉取中…' : '拉取订阅'}
              </button>
            </div>
            {(() => {
              const parsed = parseProxyList(poolText);
              if (!poolText.trim()) return null;
              return (
                <div className="space-y-2">
                  <p className="text-[13px] leading-relaxed text-[var(--wf-secondary)]">
                    可用节点 {parsed.proxies.length} 个
                    {parsed.unsupported > 0 && ` · 不支持协议 ${parsed.unsupported} 个（已跳过）`}
                    {parsed.invalid > 0 && ` · 无效行 ${parsed.invalid}`}
                  </p>
                  <div className="max-h-44 overflow-y-auto space-y-1.5">
                    {parsed.proxies.map((proxy) => {
                      const r = poolResults[proxy.url];
                      return (
                        <div key={proxy.url} className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[var(--wf-well)]/60 text-[12px]">
                          <span className="flex-1 min-w-0 truncate text-[var(--wf-ink)]">{proxy.label}</span>
                          <span className="truncate text-[var(--wf-tertiary)]">{proxy.url.replace(/\/\/[^@/]+@/, '//***@')}</span>
                          {r && (
                            <span className={r.ok ? 'text-[var(--wf-accent)] shrink-0' : 'text-[var(--wf-flag)] shrink-0'}>
                              {r.ok ? `${r.latencyMs}ms${r.region ? ` · ${r.region}` : ''}` : '不可用'}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button type="button" disabled={parsed.proxies.length === 0 || poolBusy !== ''}
                      onClick={async () => {
                        setPoolBusy('test');
                        try {
                          for (const proxy of parsed.proxies.slice(0, 50)) {
                            const r = await window.museDesk.testProxy(proxy.url);
                            setPoolResults((prev) => ({ ...prev, [proxy.url]: r }));
                          }
                        } finally { setPoolBusy(''); }
                      }}
                      className="wf-press h-10 px-4 rounded-full shrink-0 bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] disabled:opacity-50">
                      {poolBusy === 'test' ? '逐个测速中…' : parsed.proxies.length > 50 ? '测速前 50 个' : '全部测速'}
                    </button>
                    <label className="flex items-center gap-1.5 text-[13px] text-[var(--wf-secondary)] cursor-pointer">
                      <input type="checkbox" checked={onlyEmptyProxy}
                        onChange={(e) => setOnlyEmptyProxy(e.target.checked)}
                        className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]" />
                      只分配给未设置代理的账号
                    </label>
                    <button type="button" disabled={parsed.proxies.length === 0 || poolBusy !== ''}
                      onClick={async () => {
                        const targets = (accounts ?? []).filter(
                          (a) => !onlyEmptyProxy || !a.proxyUrl.trim()
                        );
                        if (targets.length === 0) {
                          setFeedback('没有可分配的账号（都已设置代理，或取消勾选后重试）');
                          return;
                        }
                        if (!window.confirm(`把 ${parsed.proxies.length} 个代理轮流分配给 ${targets.length} 个账号？`)) return;
                        setPoolBusy('assign');
                        try {
                          const mapping = assignProxiesRoundRobin(
                            targets.map((a) => a.id),
                            parsed.proxies.map((x) => x.url)
                          );
                          for (const [accountId, proxyUrl] of Object.entries(mapping)) {
                            await window.museDesk.updateAccount(accountId, { proxyUrl });
                          }
                          setFeedback(`已轮流分配代理给 ${targets.length} 个账号`);
                        } finally { setPoolBusy(''); }
                      }}
                      className="wf-press h-10 px-4 rounded-full shrink-0 bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] text-white text-[13px] font-medium disabled:opacity-50">
                      {poolBusy === 'assign' ? '分配中…' : '轮流分配到账号'}
                    </button>
                  </div>
                </div>
              );
            })()}
          </section>
          <section data-section="about" className={`${section === 'update' ? '' : 'hidden'} space-y-3 rounded-xl bg-[var(--wf-list)] px-6 py-5 flex-1`}>
            <h3 className="text-[15px] font-semibold text-[var(--wf-ink)] pb-1">关于 AI Pro</h3>
            <p className="text-[13px] leading-relaxed text-[var(--wf-secondary)]">
              当前版本 v{appVersion}。20+ AI 平台多账号工作台，每位账号像好友一样独立隔离。
            </p>
            <p className="text-[12px] leading-relaxed text-[var(--wf-tertiary)]">
              基于 Uki1206/muse-desk（MIT）优化；参考 ldjx7/multi-agent-account-manager
              （Apache-2.0）的多账号模式，未复制其代码。界面模式参考微信/QQ 信息架构，
              不含其商标与素材。
            </p>
            <button type="button"
              onClick={() => window.museDesk.openExternal('https://github.com/fuckhw-bot/muse-desk-optimized/issues')}
              className="wf-press h-10 px-4 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] inline-flex items-center gap-1.5">
              <ExternalLink className="w-3.5 h-3.5" /> 意见反馈
            </button>
          </section>
          <section data-section="quota-diag" className={`${section === 'update' ? '' : 'hidden'} space-y-3 rounded-xl bg-[var(--wf-list)] px-6 py-5`}>
            <h3 className="text-[15px] font-semibold text-[var(--wf-ink)] pb-1">额度检测诊断</h3>
            <p className="text-[12px] leading-relaxed text-[var(--wf-tertiary)]">
              额度优先用账号自己的 Cookie 直连平台用量接口（Muse 订阅接口 / Hark
              账单汇总 / ChatGPT backend-api），检不到再探页面信号，绝不编造。
              未知时这里显示上次检测的时间、来源、原因与试过的接口路径；
              先确认账号已登录，再点「重新检测」（账号未打开也可检测）。
            </p>
            {accounts.length === 0 ? (
              <p className="text-[13px] text-[var(--wf-secondary)] py-2">暂无账号。</p>
            ) : accounts.map((acct) => {
              const rt = runtime[acct.id];
              const diag = rt?.quotaDiag;
              const label = rt?.quotaLabel ?? acct.quotaLabel;
              const reason = diag?.reason ?? acct.quotaUnknownReason;
              const at = diag?.at || acct.quotaCheckedAt;
              return (
                <div key={acct.id} className="flex items-start justify-between gap-4 py-2.5 border-t border-[var(--wf-hairline)] first:border-t-0">
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium text-[var(--wf-ink)] truncate">
                      {acct.note?.trim() || acct.name}
                      <span className="ml-2 text-[12px] font-normal text-[var(--wf-tertiary)]">
                        {PLATFORM_LABEL[accountPlatform(acct)]}
                      </span>
                    </div>
                    <p className="text-[12px] leading-relaxed text-[var(--wf-secondary)] mt-0.5 break-all">
                      {label
                        ? label
                        : `额度未知·${quotaReasonLabel(reason)}`}
                      {at ? ` · 上次检测 ${new Date(at).toLocaleString('zh-CN')}` : ' · 尚未检测'}
                      {diag?.source ? ` · 来源 ${diag.source === 'native' ? '原生接口' : '页面探针'}` : ''}
                      {diag ? ` · payload ${diag.payloadCount} / 文本行 ${diag.lineCount}` : ''}
                      {diag?.actionFound != null && accountPlatform(acct) === 'muse'
                        ? ` · 订阅 action ${diag.actionFound ? '已找到' : '未找到'}`
                        : ''}
                      {diag?.detail ? ` · ${diag.detail}` : ''}
                    </p>
                    {diag && diag.endpointsTried.length > 0 && (
                      <p className="text-[11px] leading-relaxed text-[var(--wf-tertiary)] mt-0.5 break-all font-mono">
                        已试：{diag.endpointsTried.join('  ')}
                      </p>
                    )}
                  </div>
                  <button type="button"
                    disabled={Boolean(quotaRefreshing[acct.id])}
                    onClick={() => {
                      setQuotaRefreshing((m) => ({ ...m, [acct.id]: true }));
                      void window.museDesk.refreshQuota(acct.id)
                        .catch(() => undefined)
                        .finally(() => setQuotaRefreshing((m) => ({ ...m, [acct.id]: false })));
                    }}
                    className="wf-press h-9 px-3.5 rounded-full shrink-0 bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] disabled:opacity-50">
                    {quotaRefreshing[acct.id] ? '检测中…' : '重新检测'}
                  </button>
                </div>
              );
            })}
          </section>
        </div>
        </div>
      </div>
    </div>
  );
};
