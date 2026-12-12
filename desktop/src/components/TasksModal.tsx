import React from 'react';
import { CalendarClock, ChevronRight, X } from 'lucide-react';
import type { Account } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';
import { useModalA11y } from '../lib/useModalA11y';

interface TasksModalProps {
  open: boolean;
  accounts: Account[];
  onClose: () => void;
  onSelectAccount: (accountId: string) => void;
}

export const TasksModal: React.FC<TasksModalProps> = ({
  open,
  accounts,
  onClose,
  onSelectAccount,
}) => {
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);
  if (!open) return null;

  const accountsWithTasks = accounts.filter(
    (a) => Array.isArray(a.scheduledTasks) && a.scheduledTasks.length > 0
  );
  const totalCount = accountsWithTasks.reduce(
    (sum, a) => sum + (a.scheduledTasks?.length ?? 0),
    0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--wf-scrim)] backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="预定任务日程看板" tabIndex={-1} className="w-full max-w-[520px] max-h-[82vh] flex flex-col rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] wf-modal-pop overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--wf-hairline)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[var(--wf-accent-soft)] flex items-center justify-center">
              <CalendarClock className="w-4 h-4 text-[var(--wf-accent)]" />
            </div>
            <div>
              <h2 className="text-[17px] font-medium text-[var(--wf-ink)]">
                预定任务日程看板
              </h2>
              <p className="text-[12px] text-[var(--wf-secondary)]">
                汇总所有 Muse 账号的预定任务（共 {totalCount} 项），点击直达对应账号
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose} aria-label="关闭"
            className="wf-press w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {accountsWithTasks.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CalendarClock className="w-8 h-8 mx-auto text-[var(--wf-tertiary)] opacity-60" />
              <p className="text-[16px] text-[var(--wf-ink)]">
                暂未采集到预定任务
              </p>
              <p className="text-[12px] text-[var(--wf-secondary)] max-w-xs mx-auto leading-relaxed">
                在 Muse 页面中打开右侧个人资料面板显示「预定任务」后，会自动同步汇总到这里。
              </p>
            </div>
          ) : (
            accountsWithTasks.map((acct) => (
              <div
                key={acct.id}
                className="pb-3 border-b border-[var(--wf-hairline)] last:border-b-0 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {acct.avatarUrl ? (
                      <img
                        src={acct.avatarUrl}
                        alt={acct.name}
                        className="w-6 h-6 rounded-lg object-cover border border-[var(--wf-hairline)]"
                      />
                    ) : (
                      <DefaultMuseAvatar color={acct.color} size={24} className="rounded-lg" />
                    )}
                    <span className="text-[15px] text-[var(--wf-ink)]">
                      {acct.note?.trim() || acct.name}
                    </span>
                  </div>
                  <span className="text-[11px] tabular-nums text-[var(--wf-tertiary)]">
                    {acct.scheduledTasks?.length ?? 0} 项
                  </span>
                </div>

                <div className="space-y-1.5">
                  {acct.scheduledTasks?.map((task, idx) => (
                    <button
                      key={`${acct.id}-${idx}`}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectAccount(acct.id);
                      }}
                      className="wf-press w-full px-3 py-2 rounded-xl bg-[var(--wf-well)]/80 hover:bg-[var(--wf-well)] flex items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[var(--wf-ink)] truncate">
                          {task.title}
                        </div>
                        {(task.timeText || task.frequency) && (
                          <div className="flex items-center gap-1.5 text-[11px] text-[var(--wf-secondary)] mt-0.5">
                            {task.timeText && <span>{task.timeText}</span>}
                            {task.frequency && (
                              <span className="px-1.5 py-px rounded-full text-[11px] bg-[var(--wf-chip)]">
                                {task.frequency}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[var(--wf-tertiary)] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
