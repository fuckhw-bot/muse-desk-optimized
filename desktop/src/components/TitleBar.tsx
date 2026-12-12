import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpCircle,
  Columns2,
  Copy,
  Download,
  Globe,
  Lock,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Minus,
  PanelLeft,
  Pin,
  Plus,
  RotateCw,
  Search,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { EDITORIAL_SWATCHES } from '../theme/tokens';
import type { Account, AccountRuntimeState, SplitState } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';

interface TitleBarProps {
  accounts: Account[];
  focusedAccount: Account | null;
  focusedRuntime: AccountRuntimeState | null;
  sidebarCollapsed: boolean;
  split: SplitState;
  isMaximized: boolean;
  isAlwaysOnTop: boolean;
  isMiniMode: boolean;
  hasPin: boolean;
  updateDownloadedVersion?: string;
  hasDownloads: boolean;
  downloadsOpen: boolean;
  findOpen: boolean;
  onToggleSidebar: () => void;
  onSelectAccount: (id: string) => void;
  onToggleFind: () => void;
  onToggleDownloads: () => void;
  onOpenCommandPalette: () => void;
  onToggleSplit: (secondaryId?: string) => void;
  onCreateTab: () => void;
  onToggleAlwaysOnTop: () => void;
  onToggleMiniMode: () => void;
  onLockApp: () => void;
  onInstallUpdate: () => void;
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export const TitleBar: React.FC<TitleBarProps> = ({
  accounts,
  focusedAccount,
  focusedRuntime,
  sidebarCollapsed,
  split,
  isMaximized,
  isAlwaysOnTop,
  isMiniMode,
  hasPin,
  updateDownloadedVersion,
  hasDownloads,
  downloadsOpen,
  findOpen,
  onToggleSidebar,
  onSelectAccount,
  onToggleFind,
  onToggleDownloads,
  onOpenCommandPalette,
  onToggleSplit,
  onCreateTab,
  onToggleAlwaysOnTop,
  onToggleMiniMode,
  onLockApp,
  onInstallUpdate,
}) => {
  const [urlInput, setUrlInput] = useState(
    focusedRuntime?.currentUrl || focusedAccount?.url || ''
  );
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [overflowOpen, setOverflowOpen] = useState(false);

  useEffect(() => {
    if (!overflowOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); setOverflowOpen(false); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [overflowOpen]);

  useEffect(() => {
    if (!isEditingUrl) {
      setUrlInput(focusedRuntime?.currentUrl || focusedAccount?.url || '');
    }
  }, [focusedRuntime?.currentUrl, focusedAccount?.url, isEditingUrl]);

  const swatch = focusedAccount
    ? EDITORIAL_SWATCHES[focusedAccount.color] ?? EDITORIAL_SWATCHES.sage
    : null;
  const zoomPct = Math.round((focusedAccount?.zoomFactor ?? 1) * 100);
  const isLoading = focusedRuntime?.status === 'loading';

  const startEditingUrl = () => {
    if (!focusedAccount) return;
    setIsEditingUrl(true);
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 10);
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!focusedAccount || !urlInput.trim()) return;
    window.museDesk.navigate(urlInput.trim(), focusedAccount.id);
    setIsEditingUrl(false);
    inputRef.current?.blur();
  };

  const handleSplitClick = () => {
    if (split.enabled) {
      void onToggleSplit();
      return;
    }
    const other = accounts.find((a) => a.id !== focusedAccount?.id);
    if (other) {
      void onToggleSplit(other.id);
    }
  };

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  const modKey = isMac ? '⌘' : 'Ctrl+';
  const iconBtn =
    'wf-press h-9 w-9 shrink-0 rounded-[10px] flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)] disabled:opacity-30 disabled:pointer-events-none';
  const iconBtnActive =
    'wf-press h-9 w-9 shrink-0 rounded-[10px] flex items-center justify-center text-[var(--wf-accent)] bg-[var(--wf-accent-soft)] disabled:opacity-30';
  const menuItem =
    'w-full h-10 px-3.5 rounded-[10px] flex items-center gap-2.5 text-[13px] text-[var(--wf-ink)] hover:bg-[var(--wf-well)] active:bg-[var(--wf-well-hover)] disabled:opacity-40 disabled:pointer-events-none text-left [&>svg]:text-[var(--wf-secondary)] [&>svg]:shrink-0';

  if (isMiniMode) {
    return (
      <header className={`app-drag h-12 shrink-0 pr-3 ${isMac ? 'pl-[76px]' : 'pl-3'} flex items-center justify-between gap-3`}>
        <div className="app-no-drag flex items-center gap-2 overflow-x-auto">
          {accounts.length === 0 && (
            <span className="text-[13px] text-[var(--wf-secondary)]">AI Pro · 还没有账号</span>
          )}
          {accounts.map((acct) => {
            const active = acct.id === focusedAccount?.id;
            return (
              <button
                key={acct.id}
                type="button"
                onClick={() => onSelectAccount(acct.id)}
                title={acct.note?.trim() || acct.name}
                aria-current={active || undefined}
                className={`wf-press h-9 pl-1.5 pr-3.5 rounded-full flex items-center gap-2 text-[13px] shrink-0 transition-colors ${
                  active
                    ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-2xs border border-[var(--wf-accent)]'
                    : 'bg-[var(--wf-well)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                }`}
              >
                {acct.avatarUrl ? (
                  <img src={acct.avatarUrl} alt={acct.name} className="w-6 h-6 rounded-[6px] object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                ) : (
                  <DefaultMuseAvatar color={acct.color} size={24} className="rounded-[6px]" />
                )}
                <span className="max-w-[88px] truncate">{acct.note?.trim() || acct.name}</span>
              </button>
            );
          })}
        </div>
        <div className="app-no-drag flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMiniMode}
            title={`还原主窗口 (${modKey}M)`} aria-label="还原主窗口"
            className="wf-press h-9 px-3.5 rounded-full bg-[var(--wf-primary)] text-white hover:bg-[var(--wf-primary-hover)] inline-flex items-center gap-1.5 text-[12px] font-medium"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>还原</span>
          </button>
          {!isMac && (
            <>
              <button type="button" onClick={() => window.museDesk.windowMinimize()} title="最小化" aria-label="最小化" className={iconBtn}>
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => window.museDesk.windowClose()}
                title="关闭" aria-label="关闭"
                className="h-9 w-9 rounded-[10px] flex items-center justify-center text-[var(--wf-secondary)] hover:text-white hover:bg-[var(--wf-danger-solid)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </header>
    );
  }

  return (
    <header className={`app-drag relative h-14 shrink-0 pr-4 ${isMac ? 'pl-[84px]' : 'pl-4'} flex items-center justify-between gap-3`}>
      {/* Left navigation */}
      <div className="app-no-drag flex items-center gap-1">
        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'} aria-label={sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'} aria-expanded={!sidebarCollapsed}
          className={iconBtn}
        >
          <PanelLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={!focusedRuntime?.canGoBack}
          onClick={() => window.museDesk.goBack(focusedAccount?.id)}
          title="后退" aria-label="后退"
          className={iconBtn}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={!focusedRuntime?.canGoForward}
          onClick={() => window.museDesk.goForward(focusedAccount?.id)}
          title="前进" aria-label="前进"
          className={iconBtn}
        >
          <ArrowRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={!focusedAccount}
          onClick={() => window.museDesk.reload(focusedAccount?.id, false)}
          title={`刷新当前账号 (${modKey}R)`} aria-label="刷新当前账号"
          className={iconBtn}
        >
          <RotateCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Center: persistent current-account identity pill (anti mix-up) */}
      <div className="absolute left-1/2 -translate-x-1/2 w-[min(480px,34vw)] max-[1100px]:hidden flex items-center justify-center px-2">
        {isEditingUrl ? (
          <form
            onSubmit={handleUrlSubmit}
            className="app-no-drag relative w-full h-10 rounded-full bg-[var(--wf-page)] border border-[var(--wf-accent)] shadow-[var(--wf-shadow-card)] flex items-center gap-2 px-4 overflow-hidden"
          >
            <Globe className="w-4 h-4 text-[var(--wf-accent)] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={urlInput}
              onBlur={() => setIsEditingUrl(false)}
              onKeyDown={(e) => { if (e.key === 'Escape') setIsEditingUrl(false); }}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="输入网址或搜索…" aria-label="输入网址或搜索"
              className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text"
            />
            <span className="text-[11px] font-medium text-[var(--wf-tertiary)] shrink-0">Enter</span>
          </form>
        ) : (
          <div
            className="app-no-drag relative h-10 max-w-full rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-border-strong)] flex items-center gap-2 pl-2 pr-1.5 overflow-hidden transition-colors"
          >
            <button
              type="button"
              onClick={startEditingUrl}
              disabled={!focusedAccount}
              title="当前账号 · 点击输入或修改网址"
              aria-label={focusedAccount ? `当前账号 ${focusedAccount.note?.trim() || focusedAccount.name}，点击输入或修改网址` : '暂无当前账号'}
              className="flex items-center gap-2 min-w-0 cursor-text disabled:cursor-default rounded-full"
            >
            {focusedAccount ? (
              <>
                {focusedAccount.avatarUrl ? (
                  <img src={focusedAccount.avatarUrl} alt={focusedAccount.name}
                    className="w-6 h-6 rounded-[6px] object-cover border border-[var(--wf-hairline)] shrink-0" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                ) : (
                  <DefaultMuseAvatar color={focusedAccount.color} size={24} className="rounded-[6px]" />
                )}
                <span className="text-[13px] font-medium text-[var(--wf-ink)] truncate max-w-[180px]">
                  {focusedAccount.note?.trim() || focusedAccount.name}
                </span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${isLoading ? 'animate-pulse' : ''}`}
                  style={{ backgroundColor: swatch?.hex ?? 'var(--wf-accent)' }}
                />
                <span className="hidden sm:inline text-[12px] text-[var(--wf-tertiary)] truncate max-w-[130px]">
                  {extractHost(focusedRuntime?.currentUrl || focusedAccount.url)}
                </span>
              </>
            ) : (
              <span className="text-[13px] text-[var(--wf-tertiary)] px-2">AI Pro</span>
            )}
            </button>
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title={`快速命令面板 (${modKey}K)`} aria-label="打开快速命令面板"
              className="shrink-0 inline-flex items-center h-7 px-3 rounded-full text-[11px] font-medium text-[var(--wf-secondary)] bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] transition-colors"
            >
              {modKey}K
            </button>
            {isLoading && (
              <div className="absolute bottom-0 left-3 right-3 h-[2px] overflow-hidden bg-transparent">
                <div className="h-full w-1/3 rounded-full loading-shimmer"
                  style={{ backgroundColor: swatch?.hex ?? 'var(--wf-accent)' }} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: ≤5 visible actions + overflow */}
      <div className="app-no-drag flex items-center gap-1.5">
        {zoomPct !== 100 && focusedAccount && (
          <button
            type="button"
            onClick={() => window.museDesk.setZoom('reset', focusedAccount.id)}
            title={`点击重置缩放 (${modKey}0)`} aria-label={`当前缩放 ${zoomPct}%，点击重置`}
            className="wf-press h-9 px-3.5 rounded-full text-[12px] font-medium tabular-nums text-[var(--wf-secondary)] bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)]"
          >
            {zoomPct}%
          </button>
        )}
        {updateDownloadedVersion && (
          <button
            type="button"
            onClick={onInstallUpdate}
            title={`v${updateDownloadedVersion} 已就绪，点击立即重启安装`} aria-label={`重启安装 v${updateDownloadedVersion}`}
            className="wf-press h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 text-[12px] font-medium bg-[var(--wf-primary)] text-white hover:bg-[var(--wf-primary-hover)]"
          >
            <ArrowUpCircle className="w-4 h-4" />
            <span className="hidden lg:inline">重启升级</span>
          </button>
        )}

        <button type="button" disabled={!focusedAccount} onClick={onCreateTab}
          title={`当前账号新建子标签页 (${modKey}T)`} aria-label="新建子标签页" className={iconBtn}>
          <Plus className="w-4 h-4" />
        </button>
        <button type="button" disabled={!focusedAccount} onClick={onToggleFind}
          title={`页内查找 (${modKey}F)`} aria-label="页内查找" aria-pressed={findOpen} className={findOpen ? iconBtnActive : iconBtn}>
          <Search className="w-4 h-4" />
        </button>
        <button type="button" disabled={accounts.length < 2} onClick={handleSplitClick}
          title={split.enabled ? `关闭分屏 (${modKey}\\)` : `双账号并排分屏 (${modKey}\\)`}
          aria-label={split.enabled ? '关闭分屏' : '双账号并排分屏'} aria-pressed={split.enabled}
          className={split.enabled ? iconBtnActive : iconBtn}>
          <Columns2 className="w-4 h-4" />
        </button>

        <div className="relative">
          <button type="button" onClick={() => setOverflowOpen((v) => !v)} title="更多" aria-label="更多操作"
            onKeyDown={(e) => { if (e.key === 'Escape') setOverflowOpen(false); }}
            aria-haspopup="menu" aria-expanded={overflowOpen}
            className={overflowOpen ? iconBtnActive : iconBtn}>
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {overflowOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setOverflowOpen(false)} />
              <div role="menu"
                className="wf-menu-pop absolute right-0 top-11 z-50 w-60 p-2 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)]">
                {focusedAccount && (
                  <button type="button" role="menuitem" className={menuItem}
                    onClick={() => { setOverflowOpen(false); window.museDesk.toggleMute(focusedAccount.id); }}>
                    {focusedAccount.muted ? <VolumeX className="w-4 h-4 text-[var(--wf-flag)]" /> : <Volume2 className="w-4 h-4" />}
                    {focusedAccount.muted ? '取消静音' : '静音此账号'}
                  </button>
                )}
                <button type="button" role="menuitem" className={menuItem}
                  onClick={() => { setOverflowOpen(false); onToggleAlwaysOnTop(); }}>
                  <Pin className={`w-4 h-4 ${isAlwaysOnTop ? 'text-[var(--wf-accent)]' : ''}`} />
                  {isAlwaysOnTop ? '取消窗口置顶' : '窗口置顶'}
                </button>
                <button type="button" role="menuitem" className={menuItem}
                  onClick={() => { setOverflowOpen(false); onToggleMiniMode(); }}>
                  <Minimize2 className="w-4 h-4" />
                  迷你小窗
                  <span className="ml-auto text-[11px] tabular-nums text-[var(--wf-tertiary)]">{modKey}M</span>
                </button>
                {hasPin && (
                  <button type="button" role="menuitem" className={menuItem}
                    onClick={() => { setOverflowOpen(false); onLockApp(); }}>
                    <Lock className="w-4 h-4" />
                    立即锁定
                    <span className="ml-auto text-[11px] tabular-nums text-[var(--wf-tertiary)]">{modKey}L</span>
                  </button>
                )}
                <button type="button" role="menuitem" className={menuItem} disabled={!hasDownloads}
                  onClick={() => { setOverflowOpen(false); onToggleDownloads(); }}>
                  <Download className={`w-4 h-4 ${downloadsOpen ? 'text-[var(--wf-accent)]' : ''}`} />
                  {hasDownloads ? '下载列表' : '下载列表（暂无下载）'}
                </button>
              </div>
            </>
          )}
        </div>

        {!isMac && (
          <>
            <div className="w-px h-5 bg-[var(--wf-hairline)] mx-1" />
            <button type="button" onClick={() => window.museDesk.windowMinimize()} title="最小化" aria-label="最小化" className={iconBtn}>
              <Minus className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => window.museDesk.windowToggleMaximize()}
              title={isMaximized ? '还原' : '最大化'} aria-label={isMaximized ? '还原' : '最大化'} className={iconBtn}>
              {isMaximized ? <Copy className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={() => window.museDesk.windowClose()} title="关闭" aria-label="关闭"
              className="h-9 w-9 rounded-[10px] flex items-center justify-center text-[var(--wf-secondary)] hover:text-white hover:bg-[var(--wf-danger-solid)] transition-colors">
              <X className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </header>
  );
};
