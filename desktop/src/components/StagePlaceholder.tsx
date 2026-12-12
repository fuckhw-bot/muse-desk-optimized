import React, { useRef } from 'react';
import { AlertCircle, MoonStar, Plus, RefreshCw } from 'lucide-react';
import type { Account, AccountRuntimeState, SplitState } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';
import { AccountAvatar } from './AccountAvatar';

interface StagePlaceholderProps {
  accounts: Account[];
  activeAccount: Account | null;
  activeRuntime: AccountRuntimeState | null;
  split: SplitState;
  backdropImage: string | null;
  overlayActive: boolean;
  stageRef: React.RefObject<HTMLDivElement | null>;
  onAddAccount: () => void;
  onRetry: (accountId: string) => void;
  onUpdateSplitRatio: (ratio: number) => void;
}

export const StagePlaceholder: React.FC<StagePlaceholderProps> = ({
  accounts,
  activeAccount,
  activeRuntime,
  split,
  backdropImage,
  overlayActive,
  stageRef,
  onAddAccount,
  onRetry,
  onUpdateSplitRatio,
}) => {
  const draggingRef = useRef(false);

  const handleDividerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const onMove = (moveEvt: PointerEvent) => {
      if (!draggingRef.current) return;
      const rect = stageEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawRatio = (moveEvt.clientX - rect.left) / rect.width;
      const clamped = Math.min(0.75, Math.max(0.25, rawRatio));
      onUpdateSplitRatio(clamped);
    };

    const onUp = () => {
      draggingRef.current = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const showFrostedBackdrop = overlayActive && Boolean(backdropImage);
  const showEmpty = !showFrostedBackdrop && (accounts.length === 0 || !activeAccount);
  const showError =
    !showFrostedBackdrop && !showEmpty && !split.enabled && activeRuntime?.status === 'error';
  const showLoadingOrSleep =
    !showFrostedBackdrop &&
    !showEmpty &&
    !split.enabled &&
    (activeRuntime?.status === 'loading' || activeRuntime?.status === 'sleeping');

  return (
    <div
      ref={stageRef}
      className="relative flex-1 min-w-0 min-h-0 bg-[var(--wf-page)] overflow-hidden flex items-center justify-center"
    >
      {showFrostedBackdrop && backdropImage && (
        <img
          src={backdropImage}
          alt=""
          className="absolute inset-0 w-full h-full object-cover blur-[10px] scale-[1.03] opacity-80 pointer-events-none select-none"
        />
      )}

      {showEmpty && (
        <div className="max-w-sm text-center px-6 py-8">
          <div className="mx-auto mb-4 flex justify-center">
            <DefaultMuseAvatar color="sage" size={56} className="rounded-[14px] shadow-sm" />
          </div>
          <p className="text-[12px] font-medium uppercase tracking-[1.4px] text-[var(--wf-accent)] mb-2">
            AI PRO · 20+ AI 平台
          </p>
          <h2 className="text-[20px] font-semibold leading-tight text-[var(--wf-ink)] mb-2">
            欢迎来到 AI Pro
          </h2>
          <p className="text-[13px] leading-relaxed text-[var(--wf-secondary)] mb-6">
            每位朋友拥有完全独立的会话与本地存储空间，登录后会自动同步形象与名称。
          </p>
          <button
            type="button"
            onClick={onAddAccount}
            className="wf-press inline-flex items-center gap-2 h-11 px-6 rounded-full text-[14px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] shadow-xs"
          >
            <Plus className="w-4 h-4" />
            添加第一位朋友
          </button>
        </div>
      )}

      {showError && activeAccount && (
        <div className="max-w-md text-center px-6 py-8">
          <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-[var(--wf-flag)]/12 flex items-center justify-center">
            <AlertCircle className="w-5 h-5 text-[var(--wf-flag)]" />
          </div>
          <h3 className="text-[17px] font-semibold leading-tight text-[var(--wf-ink)] mb-1.5">
            「{activeAccount.note?.trim() || activeAccount.name}」页面未能打开
          </h3>
          <p className="text-[13px] leading-relaxed text-[var(--wf-secondary)] mb-6 break-all">
            {activeRuntime?.errorMessage || '请检查网络连接或该账号的代理设置'}
          </p>
          <button
            type="button"
            onClick={() => onRetry(activeAccount.id)}
            className="wf-press inline-flex items-center gap-2 h-10 px-5 rounded-full text-[14px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            重新加载
          </button>
        </div>
      )}

      {showLoadingOrSleep && activeAccount && (
        <div className="flex flex-col items-center gap-3.5 text-center px-6">
          <div className="relative">
            <span className="block animate-pulse">
              <AccountAvatar platform={activeAccount.platform} avatarUrl={activeAccount.avatarUrl}
                color={activeAccount.color} size={48}
                alt={activeAccount.name} className="rounded-[14px]" />
            </span>
            {activeRuntime?.status === 'sleeping' && (
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] flex items-center justify-center">
                <MoonStar className="w-3 h-3 text-[var(--wf-accent)]" />
              </span>
            )}
          </div>
          <div>
            <p className="text-[15px] font-medium text-[var(--wf-ink)]">
              {activeRuntime?.status === 'sleeping'
                ? `正在唤醒「${activeAccount.note?.trim() || activeAccount.name}」…`
                : `正在打开「${activeAccount.note?.trim() || activeAccount.name}」…`}
            </p>
            <p className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1.5 break-all max-w-[420px]">
              独立沙盒会话 · {activeAccount.url}
            </p>
            {activeRuntime?.status === 'sleeping' && (
              <button
                type="button"
                onClick={() => onRetry(activeAccount.id)}
                className="wf-press mt-4 inline-flex items-center gap-2 h-10 px-5 rounded-full text-[14px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                立即唤醒
              </button>
            )}
          </div>
        </div>
      )}

      {/* Draggable Split-Screen Divider Handle */}
      {split.enabled && split.primaryId && split.secondaryId && (
        <div
          onPointerDown={handleDividerPointerDown}
          role="slider" tabIndex={0} aria-label="分屏比例"
          aria-valuemin={25} aria-valuemax={75} aria-valuenow={Math.round(split.ratio * 100)}
          aria-valuetext={`左屏 ${Math.round(split.ratio * 100)}%`}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') { e.preventDefault(); onUpdateSplitRatio(Math.max(0.25, split.ratio - 0.05)); }
            if (e.key === 'ArrowRight') { e.preventDefault(); onUpdateSplitRatio(Math.min(0.75, split.ratio + 0.05)); }
          }}
          title="拖拽或用 ←/→ 调整分屏比例"
          style={{ left: `calc((100% - 8px) * ${split.ratio} - 2px)` }}
          className="absolute top-0 bottom-0 w-3 cursor-col-resize flex items-center justify-center bg-[var(--wf-canvas)] hover:bg-[var(--wf-accent-soft)] transition-colors z-10"
        >
          <div className="w-[3px] h-10 rounded-full bg-[var(--wf-border-strong)]" />
        </div>
      )}
    </div>
  );
};
