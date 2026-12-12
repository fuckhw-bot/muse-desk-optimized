import React from 'react';
import { CheckCircle2, FileDown, FolderOpen, Play, X } from 'lucide-react';
import type { Account, DownloadItem } from '../types';

interface DownloadBarProps {
  open: boolean;
  downloads: DownloadItem[];
  accounts: Account[];
  onClose: () => void;
  onClearCompleted: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export const DownloadBar: React.FC<DownloadBarProps> = ({
  open,
  downloads,
  accounts,
  onClose,
  onClearCompleted,
}) => {
  if (!open) return null;
  if (downloads.length === 0) {
    return (
      <div className="px-4 py-3 bg-[var(--wf-list)] border-t border-[var(--wf-hairline)] shrink-0 flex items-center justify-between gap-3">
        <span className="text-[13px] text-[var(--wf-secondary)]">暂无下载</span>
        <button type="button" onClick={onClose} title="关闭下载列表" aria-label="关闭下载列表"
          className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-tertiary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)] shrink-0">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const accountNameMap = new Map(accounts.map((a) => [a.id, a.note?.trim() || a.name]));

  return (
    <div className="px-4 py-3 bg-[var(--wf-list)] border-t border-[var(--wf-hairline)] shrink-0">
      <div className="flex items-center justify-between gap-3 mb-2">
        <span className="text-[13px] font-medium text-[var(--wf-secondary)] truncate">
          最近下载 ({downloads.length}{downloads.length > 5 ? '，显示最近 5 个' : ''})
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClearCompleted}
            className="h-8 px-2 text-[12px] font-medium text-[var(--wf-tertiary)] hover:text-[var(--wf-ink)] transition-colors shrink-0"
          >
            清空已完成/已中断
          </button>
          <button
            type="button"
            onClick={onClose} title="关闭下载列表" aria-label="关闭下载列表"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-tertiary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)] shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
        {downloads.slice(0, 5).map((item) => {
          const pct = item.totalBytes > 0
            ? Math.min(100, Math.max(0,
                Math.round((item.receivedBytes / item.totalBytes) * 100)))
            : 0;
          const acctName = accountNameMap.get(item.accountId);
          return (
            <div
              key={item.id}
              className="shrink-0 w-[248px] px-3.5 py-2.5 rounded-xl bg-[var(--wf-well)] flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  {item.state === 'completed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--wf-accent)] shrink-0" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5 text-[var(--wf-accent)] shrink-0" />
                  )}
                  <span className="text-[13px] font-medium text-[var(--wf-ink)] truncate" title={item.filename}>
                    {item.filename}
                  </span>
                </div>
                <div className="text-[12px] tabular-nums text-[var(--wf-tertiary)] truncate mt-1">
                  {acctName ? `${acctName} · ` : ''}
                  {item.state === 'completed'
                    ? formatBytes(item.receivedBytes)
                    : item.state === 'progressing'
                      ? `${pct}% · ${formatBytes(item.receivedBytes)}`
                      : item.state === 'cancelled' ? '已取消' : '已中断'}
                </div>
                {item.state === 'progressing' && item.totalBytes > 0 && (
                  <div className="mt-1.5 h-1 rounded-full bg-[var(--wf-page)] overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="下载进度">
                    <div className="h-full rounded-full bg-[var(--wf-accent)] transition-[width] duration-200" style={{ width: `${pct}%` }} />
                  </div>
                )}
              </div>

              {item.state === 'completed' && item.savePath && (
                <>
                <button
                  type="button"
                  onClick={() => window.museDesk.openDownloadFile(item.savePath)}
                  title="打开文件" aria-label={`打开 ${item.filename}`}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-page)] shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => window.museDesk.showDownloadInFolder(item.savePath)}
                  title="在文件夹中显示" aria-label={`在文件夹中显示 ${item.filename}`}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-page)] shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                </button>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
