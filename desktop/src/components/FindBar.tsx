import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, History, Search, X } from 'lucide-react';
import { loadFindHistory, rememberFind } from '../lib/prefs';

interface FindBarProps {
  open: boolean;
  matchInfo: { activeMatchOrdinal: number; matches: number };
  onClose: () => void;
}

export const FindBar: React.FC<FindBarProps> = ({ open, matchInfo, onClose }) => {
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<string[]>(loadFindHistory);
  const [historyOpen, setHistoryOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 20);
    } else {
      window.museDesk.stopFindInPage();
      setQuery('');
    }
  }, [open]);

  if (!open) return null;

  const triggerFind = (forward: boolean, findNext = true) => {
    if (!query.trim()) return;
    setHistory(rememberFind(query));
    window.museDesk.findInPage(query, { forward, findNext });
  };
  const runHistory = (term: string) => {
    setQuery(term);
    setHistoryOpen(false);
    setHistory(rememberFind(term));
    window.museDesk.findInPage(term, { forward: true, findNext: false });
  };

  return (
    <div className="mx-3 mt-2 mb-2 h-10 px-3.5 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-xs flex items-center justify-between gap-2 shrink-0">
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <Search className="w-3.5 h-3.5 text-[var(--wf-tertiary)] shrink-0" />
        {historyOpen && history.length > 0 ? (
          // Inline chips: a dropdown would be covered by the native page view.
          <span className="flex items-center gap-1.5 flex-1 min-w-0 overflow-x-auto">
            <span className="text-[11px] text-[var(--wf-tertiary)] shrink-0">最近查找</span>
            {history.map((term) => (
              <button key={term} type="button" onClick={() => runHistory(term)}
                className="shrink-0 h-6 px-2.5 rounded-full bg-[var(--wf-well)] text-[12px] text-[var(--wf-ink)] hover:bg-[var(--wf-well-hover)]">
                {term}
              </button>
            ))}
          </span>
        ) : (
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            if (val.trim()) {
              window.museDesk.findInPage(val, { forward: true, findNext: false });
            } else {
              window.museDesk.stopFindInPage();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              triggerFind(!e.shiftKey, true);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
          placeholder="在当前账号页面中查找内容…"
          className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text"
        />
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {query.trim() && (
          <span className="text-[11px] tabular-nums text-[var(--wf-secondary)] mr-1.5">
            {matchInfo.matches > 0
              ? `${matchInfo.activeMatchOrdinal} / ${matchInfo.matches}`
              : '0 匹配'}
          </span>
        )}
        {history.length > 0 && (
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            title="查找历史"
            aria-expanded={historyOpen}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]"
          >
            <History className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => triggerFind(false, true)}
          title="上一个 (Shift+Enter)"
          className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => triggerFind(true, true)}
          title="下一个 (Enter)"
          className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          title="关闭查找 (Esc)"
          className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
