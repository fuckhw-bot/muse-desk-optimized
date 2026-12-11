import React, { useRef } from 'react';
import { AlertCircle, MoonStar, Plus, RefreshCw } from 'lucide-react';
import type { Account, AccountRuntimeState, SplitState } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';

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
      className="relative flex-1 min-w-0 min-h-0 rounded-[18px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden flex items-center justify-center"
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
          <p className="text-[11px] font-medium uppercase tracking-[1.4px] text-[var(--wf-accent)] mb-1.5">
            WARM FOLIO · MUSE WORKSPACE
          </p>
          <h2 className="font-editorial text-[24px] leading-tight text-[var(--wf-ink)] mb-2">
            欢迎来到 Muse<em className="italic text-[var(--wf-accent)]">Desk</em>
          </h2>
          <p className="text-[13px] leading-relaxed text-[var(--wf-secondary)] mb-5">
            每个账号拥有完全独立的会话与本地存储空间，登录后会自动同步你的 Muse 形象与名称。
          </p>
          <button
            type="button"
            onClick={onAddAccount}
            className="wf-press inline-flex items-center gap-1.5 h-10 px-5 rounded-full text-[13px] font-medium text-[var(--wf-page)] bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] shadow-xs"
          >
            <Plus className="w-4 h-4" />
            添加第一个 Muse
          </button>
        </div>
      )}

      {showError && activeAccount && (
        <div className="max-w-md text-center px-6 py-8">
          <div className="w-11 h-11 mx-auto mb-3.5 rounded-full bg-[var(--wf-flag)]/12 flex items-center justify-center">
            <AlertCircle className="w-5 h-5 text-[var(--wf-flag)]" />
          </div>
          <h3 className="font-editorial text-[20px] text-[var(--wf-ink)] mb-1">
            「{activeAccount.name}」页面未能打开
          </h3>
          <p className="text-[12px] text-[var(--wf-tertiary)] mb-5 break-all">
            {activeRuntime?.errorMessage || '请检查网络连接或该账号的代理设置'}
          </p>
          <button
            type="button"
            onClick={() => onRetry(activeAccount.id)}
            className="wf-press inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-[12.5px] font-medium text-[var(--wf-page)] bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            重新加载
          </button>
        </div>
      )}

      {showLoadingOrSleep && activeAccount && (
        <div className="flex flex-col items-center gap-3.5 text-center px-6">
          <div className="relative">
            {activeAccount.avatarUrl ? (
              <img
                src={activeAccount.avatarUrl}
                alt={activeAccount.name}
                className="w-12 h-12 rounded-[14px] object-cover border border-[var(--wf-hairline)] animate-pulse"
              />
            ) : (
              <DefaultMuseAvatar
                color={activeAccount.color}
                size={48}
                className="rounded-[14px] animate-pulse"
              />
            )}
            {activeRuntime?.status === 'sleeping' && (
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] flex items-center justify-center">
                <MoonStar className="w-3 h-3 text-[var(--wf-accent)]" />
              </span>
            )}
          </div>
          <div>
            <p className="font-editorial text-[17px] text-[var(--wf-ink)]">
              {activeRuntime?.status === 'sleeping'
                ? `正在唤醒「${activeAccount.name}」…`
                : `正在打开「${activeAccount.name}」…`}
            </p>
            <p className="text-[11.5px] text-[var(--wf-tertiary)] mt-0.5">
              独立沙盒会话 · {activeAccount.url}
            </p>
          </div>
        </div>
      )}

      {/* Draggable Split-Screen Divider Handle */}
      {split.enabled && split.primaryId && split.secondaryId && (
        <div
          onPointerDown={handleDividerPointerDown}
          title="拖拽调整分屏比例"
          style={{ left: `calc(${split.ratio * 100}% - 4px)` }}
          className="absolute top-0 bottom-0 w-2 cursor-col-resize flex items-center justify-center bg-[var(--wf-canvas)] hover:bg-[var(--wf-accent-soft)] transition-colors z-10"
        >
          <div className="w-[3px] h-9 rounded-full bg-[var(--wf-border-strong)]" />
        </div>
      )}
    </div>
  );
};
