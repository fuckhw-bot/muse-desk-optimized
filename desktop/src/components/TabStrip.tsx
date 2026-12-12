import React from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import type { AccountTab } from '../types';

interface TabStripProps {
  accountId: string;
  tabs: AccountTab[];
  activeTabId: string | null;
  accentHex: string;
  onSwitchTab: (accountId: string, tabId: string) => void;
  onCloseTab: (accountId: string, tabId: string) => void;
  onCreateTab: (accountId: string) => void;
}

export const TabStrip: React.FC<TabStripProps> = ({
  accountId,
  tabs,
  activeTabId,
  accentHex,
  onSwitchTab,
  onCloseTab,
  onCreateTab,
}) => {
  if (tabs.length <= 1) return null;

  return (
    <div role="tablist" aria-label="子标签页" className="mx-3 mt-2 mb-2 h-10 px-1.5 rounded-full bg-[var(--wf-well)] border border-[var(--wf-hairline)] flex items-center gap-1 overflow-x-auto shrink-0">
      {tabs.map((tab) => {
        const isActive = tab.id === activeTabId;
        return (
          <div
            key={tab.id}
            role="tab" tabIndex={0} aria-selected={isActive}
            aria-label={tab.title || '新标签页'}
            onClick={() => onSwitchTab(accountId, tab.id)}
            onAuxClick={(e) => {
              if (e.button === 1) { e.preventDefault(); onCloseTab(accountId, tab.id); }
            }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSwitchTab(accountId, tab.id); } }}
            title={tab.url}
            className={`group h-8 max-w-[200px] min-w-[110px] pl-3 pr-1.5 rounded-full flex items-center gap-1.5 cursor-pointer transition-colors duration-150 ease-out text-[13px] shrink-0 ${
              isActive
                ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-xs'
                : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
            }`}
          >
            {tab.loading ? (
              <Loader2 className="w-3 h-3 animate-spin shrink-0" style={{ color: accentHex }} />
            ) : (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor: accentHex,
                  opacity: isActive ? 1 : 0.35,
                }}
              />
            )}
            <span className="truncate flex-1">{tab.title || '新标签页'}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(accountId, tab.id);
              }}
              title="关闭标签页"
              className="w-6 h-6 -mr-0.5 rounded-full flex items-center justify-center shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-[var(--wf-tertiary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)] transition-opacity" aria-label="关闭标签页"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => onCreateTab(accountId)}
        title="新建子标签页" aria-label="新建子标签页"
        className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-page)] shrink-0 transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
