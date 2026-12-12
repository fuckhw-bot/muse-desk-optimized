import React from 'react';
import { X } from 'lucide-react';
import { accountPlatform, PLATFORM_LABEL } from '../types';
import type { Account, AccountRuntimeState } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';
import { PlatformIcon } from './PlatformIcon';
import { wechatTimeLabel } from './Sidebar';

interface Props {
  open: boolean;
  accounts: Account[];
  runtime: Record<string, AccountRuntimeState>;
  activeAccountId: string | null;
  onClose: () => void;
  onSelectAccount: (id: string) => void;
}

export const OverviewModal: React.FC<Props> = ({
  open, accounts, runtime, activeAccountId, onClose, onSelectAccount,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--wf-scrim)] backdrop-blur-[2px] p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-[760px] max-h-[86vh] flex flex-col rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden wf-modal-pop">
        <div className="px-6 py-4 border-b border-[var(--wf-hairline)] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-[17px] font-medium text-[var(--wf-ink)]">账号总览</h2>
            <p className="text-[12px] text-[var(--wf-secondary)] mt-0.5">
              共 {accounts.length} 位朋友，点击任意账号切换过去
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭"
            className="wf-press w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 grid grid-cols-3 gap-3 content-start">
          {accounts.map((acct) => {
            const rt = runtime[acct.id];
            const platform = accountPlatform(acct);
            const status = rt?.needsLogin
              ? '待登录'
              : rt?.authExpired
                ? '登录已过期'
                : rt?.status === 'active'
                  ? '在线'
                  : rt?.status === 'loading'
                    ? '加载中'
                    : rt?.status === 'error'
                      ? '异常'
                      : '待机';
            return (
              <button key={acct.id} type="button"
                onClick={() => { onSelectAccount(acct.id); onClose(); }}
                className={`text-left p-3 rounded-lg border transition-colors hover:bg-[var(--wf-list-hover)] ${
                  acct.id === activeAccountId
                    ? 'border-[var(--wf-primary)] bg-[var(--wf-accent-soft)]/40'
                    : 'border-[var(--wf-hairline)] bg-[var(--wf-list)]'
                }`}>
                <div className="flex items-center gap-2.5">
                  {acct.avatarUrl
                    ? <img src={acct.avatarUrl} alt="" className="w-10 h-10 rounded-[6px] object-cover bg-[var(--wf-well)]" />
                    : <DefaultMuseAvatar color={acct.color} size={40} className="rounded-[6px]" />}
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-medium text-[var(--wf-ink)] truncate">
                      {acct.note?.trim() || acct.name}
                    </p>
                    <p className="flex items-center gap-1 text-[12px] text-[var(--wf-secondary)]">
                      <PlatformIcon platform={platform} className="w-3 h-3" />
                      {PLATFORM_LABEL[platform]}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[12px]">
                  <span className={status === '待登录' || status === '登录已过期' || status === '异常'
                    ? 'text-[#B96A1B] font-medium' : 'text-[var(--wf-secondary)]'}>
                    {status}
                  </span>
                  <span className="text-[var(--wf-tertiary)] tabular-nums">
                    {rt?.lastActiveAt ? `最近 ${wechatTimeLabel(rt.lastActiveAt)}` : ''}
                  </span>
                </div>
              </button>
            );
          })}
          {accounts.length === 0 && (
            <p className="col-span-3 py-10 text-center text-[13px] text-[var(--wf-secondary)]">
              还没有账号，先添加朋友吧。
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
