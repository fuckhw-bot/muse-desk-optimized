import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { accountPlatform, PLATFORM_LABEL } from '../types';
import type { Account, SplitState } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';

interface SplitBarProps {
  accounts: Account[];
  split: SplitState;
  theaterOpen: boolean;
  onFocusPane: (pane: 'primary' | 'secondary') => void;
  onToggleTheater: () => void;
  onCloseSplit: () => void;
}

export const SplitBar: React.FC<SplitBarProps> = ({
  accounts,
  split,
  theaterOpen,
  onFocusPane,
  onToggleTheater,
  onCloseSplit,
}) => {
  if (!split.enabled || !split.primaryId || !split.secondaryId) return null;
  const primary = accounts.find((a) => a.id === split.primaryId);
  const secondary = accounts.find((a) => a.id === split.secondaryId);
  if (!primary || !secondary) return null;

  const renderPaneBadge = (
    acct: Account,
    pane: 'primary' | 'secondary',
    label: string
  ) => {
    const focused = split.focusedPane === pane;
    return (
      <button
        type="button"
        onClick={() => onFocusPane(pane)}
        aria-pressed={focused}
        aria-label={`${label} ${acct.note?.trim() || acct.name}${focused ? '（当前焦点）' : ''}`}
        className={`flex-1 h-8 px-3 rounded-full flex items-center gap-2 transition-colors duration-150 ease-out min-w-0 ${
          focused
            ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] shadow-2xs border border-[var(--wf-hairline)]'
            : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
        }`}
      >
        <span
          className={`text-[11px] font-medium px-1.5 py-px rounded-full shrink-0 ${
            pane === 'primary'
              ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]'
              : 'bg-[var(--wf-coral-soft)] text-[var(--wf-coral)]'
          }`}
        >
          {label}
        </span>
        {acct.avatarUrl ? (
          <img
            src={acct.avatarUrl}
            alt={acct.name}
            className="w-4 h-4 rounded-[4px] object-cover shrink-0"
          />
        ) : (
          <DefaultMuseAvatar color={acct.color} size={16} className="rounded-[4px]" />
        )}
        <span className="text-[13px] font-medium truncate">{acct.note?.trim() || acct.name}</span>
        <span className="text-[11px] font-medium px-1.5 py-px rounded-full bg-[var(--wf-chip)] text-[var(--wf-secondary)] shrink-0">
          {PLATFORM_LABEL[accountPlatform(acct)]}
        </span>
      </button>
    );
  };

  return (
    <div className="mx-3 mt-2 mb-2 h-10 p-1 rounded-full bg-[var(--wf-well)] border border-[var(--wf-hairline)] flex items-center gap-1 shrink-0">
      {renderPaneBadge(primary, 'primary', '左屏')}
      {renderPaneBadge(secondary, 'secondary', '右屏')}
      <button
        type="button"
        disabled={accountPlatform(primary) !== 'muse' || accountPlatform(secondary) !== 'muse'}
        onClick={onToggleTheater}
        title={accountPlatform(primary) === 'muse' && accountPlatform(secondary) === 'muse' ? '开启/关闭双 Muse 互动剧场' : '互动剧场仅支持双 Muse 账号，Hark/自定义账号已禁用'}
        className={`wf-press h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-[12px] font-medium shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
          theaterOpen
            ? 'bg-[var(--wf-primary)] text-white'
            : 'bg-[var(--wf-page)] text-[var(--wf-accent)] border border-[var(--wf-hairline)] hover:bg-[var(--wf-accent-soft)]'
        }`}
      >
        <Sparkles className="w-3 h-3" />
        <span>{accountPlatform(primary) === 'muse' && accountPlatform(secondary) === 'muse' ? '互动剧场' : '剧场仅 Muse'}</span>
      </button>
      <button
        type="button"
        onClick={onCloseSplit}
        title="退出分屏" aria-label="退出分屏"
        className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-flag)] hover:bg-[var(--wf-page)] shrink-0 transition-colors"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
