import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Pin, Plus, SendHorizonal, Trash2, X } from 'lucide-react';
import { notesToMarkdown } from '../lib/parsers';
import type { NoteItem } from '../types';
import { useModalA11y } from '../lib/useModalA11y';

interface Props {
  open: boolean;
  notes: NoteItem[];
  activeAccountId: string | null;
  activeAccountName: string;
  onClose: () => void;
}

export const NotesModal: React.FC<Props> = ({
  open, notes, activeAccountId, activeAccountName, onClose,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tagsDraft, setTagsDraft] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const sorted = useMemo(
    () => [...(notes ?? [])].sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt
    ),
    [notes]
  );
  const selected = sorted.find((n) => n.id === selectedId) ?? sorted[0] ?? null;
  // Local draft + debounced save: every keystroke used to IPC-update
  // the note, rewriting the whole config and re-sorting the list
  // under the user's cursor.
  const [draft, setDraft] = useState<{ id: string; title: string; body: string } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushDraft = () => {
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null; }
    if (draft) {
      void window.museDesk.updateNote(draft.id, { title: draft.title, body: draft.body });
    }
  };
  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
  }, []);
  const editDraft = (patch: { title?: string; body?: string }) => {
    if (!selected) return;
    const next = {
      id: selected.id,
      title: patch.title ?? (draft?.id === selected.id ? draft.title : selected.title),
      body: patch.body ?? (draft?.id === selected.id ? draft.body : selected.body),
    };
    setDraft(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      void window.museDesk.updateNote(next.id, { title: next.title, body: next.body });
    }, 600);
  };
  const shownTitle = selected && draft?.id === selected.id ? draft.title : selected?.title ?? '';
  const shownBody = selected && draft?.id === selected.id ? draft.body : selected?.body ?? '';
  const dialogRef = useModalA11y<HTMLDivElement>(open, () => { flushDraft(); onClose(); });

  if (!open) return null;

  const createNote = async () => {
    const note = await window.museDesk.addNote({ title: '新笔记', body: '', tags: [], pinned: false });
    setSelectedId(note.id);
  };

  const patch = (p: Partial<NoteItem>) => {
    if (selected) void window.museDesk.updateNote(selected.id, p);
  };

  const exportMd = async () => {
    flushDraft();
    const res = await window.museDesk.saveTextFile(
      `ai-pro-notes-${new Date().toISOString().slice(0, 10)}.md`,
      notesToMarkdown(sorted)
    );
    if (res.ok) setFeedback('笔记本已导出为 Markdown');
    else if (res.error !== '已取消') setFeedback(res.error ?? '导出失败');
  };

  const insertIntoComposer = async () => {
    if (!selected || !activeAccountId) {
      setFeedback('没有当前账号，无法插入');
      return;
    }
    const text = selected.title.trim()
      ? `${selected.title.trim()}\n\n${selected.body}`
      : selected.body;
    const ok = await window.museDesk.theaterSendText(activeAccountId, text, false);
    setFeedback(ok
      ? `已填入「${activeAccountName}」的输入框（未发送，可编辑后手动发送）`
      : '插入失败：当前账号页面未就绪或未找到输入框');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--wf-scrim)] backdrop-blur-[2px] p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) { flushDraft(); onClose(); } }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="笔记本" tabIndex={-1} className="w-full max-w-[820px] h-[80vh] flex flex-col rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden wf-modal-pop">
        <div className="px-6 py-5 border-b border-[var(--wf-hairline)] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-[17px] font-semibold leading-tight text-[var(--wf-ink)]">笔记本</h2>
            <p className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1">全局笔记，本地保存，可导出 Markdown 或填入当前账号输入框</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => void exportMd()} disabled={sorted.length === 0}
              className="wf-press h-10 px-4 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] inline-flex items-center gap-1.5 disabled:opacity-50">
              <Download className="w-3.5 h-3.5" /> 导出 .md
            </button>
            <button type="button" onClick={() => { flushDraft(); onClose(); }} aria-label="关闭"
              className="wf-press w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 min-h-0">
          <div className="w-[240px] shrink-0 border-r border-[var(--wf-hairline)] flex flex-col min-h-0 bg-[var(--wf-list)]">
            <button type="button" onClick={() => void createNote()}
              className="wf-press m-3 h-10 rounded-full bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4" /> 新建笔记
            </button>
            <div className="flex-1 min-h-0 overflow-y-auto">
              {sorted.map((note) => (
                <button key={note.id} type="button" aria-current={selected?.id === note.id || undefined} onClick={() => { flushDraft(); setDraft(null); setSelectedId(note.id); setTagsDraft(null); setFeedback(''); }}
                  className={`w-full min-h-[64px] text-left px-4 py-3 border-b border-[var(--wf-hairline)] ${
                    selected?.id === note.id ? 'bg-[var(--wf-list-selected)]' : 'hover:bg-[var(--wf-list-hover)]'
                  }`}>
                  <p className="flex items-center gap-1 text-[14px] font-medium text-[var(--wf-ink)] truncate">
                    {note.pinned && <Pin className="w-3 h-3 shrink-0 text-[var(--wf-accent)]" />}
                    <span className="truncate">{note.title.trim() || '未命名笔记'}</span>
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-[var(--wf-secondary)] truncate">
                    {note.body.trim() || '（空）'}
                  </p>
                  {note.tags.length > 0 && (
                    <p className="mt-1 text-[12px] text-[var(--wf-tertiary)] truncate">
                      {note.tags.map((t) => `#${t}`).join(' ')}
                    </p>
                  )}
                </button>
              ))}
              {sorted.length === 0 && (
                <p className="px-4 py-8 text-center text-[13px] text-[var(--wf-secondary)]">还没有笔记</p>
              )}
            </div>
          </div>

          <div className="flex-1 min-w-0 flex flex-col min-h-0 px-6 py-5">
            {selected ? (
              <>
                <input value={shownTitle} onChange={(e) => editDraft({ title: e.target.value })} onBlur={flushDraft}
                  placeholder="标题" aria-label="笔记标题"
                  className="h-11 px-3.5 rounded-xl bg-[var(--wf-well)] text-[16px] font-semibold text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] placeholder:font-normal outline-none select-text" />
                <input value={tagsDraft ?? selected.tags.join(', ')}
                  onChange={(e) => setTagsDraft(e.target.value)}
                  onBlur={(e) => {
                    patch({ tags: e.target.value.split(/[,，]/).map((t) => t.trim()).filter(Boolean) });
                    setTagsDraft(null);
                  }}
                  placeholder="标签，逗号分隔" aria-label="笔记标签"
                  className="mt-2.5 h-10 px-3.5 rounded-xl bg-[var(--wf-well)] text-[14px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text" />
                <textarea value={shownBody} onChange={(e) => editDraft({ body: e.target.value })} onBlur={flushDraft}
                  placeholder="写点什么…" aria-label="笔记正文"
                  className="mt-2.5 flex-1 min-h-0 px-3.5 py-3 rounded-xl bg-[var(--wf-well)] text-[14px] leading-relaxed text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text resize-none" />
                <div className="mt-4 flex items-center gap-2 shrink-0 flex-wrap">
                  <button type="button" onClick={() => patch({ pinned: !selected.pinned })}
                    className="wf-press h-10 px-4 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[13px] font-medium text-[var(--wf-ink)] inline-flex items-center gap-1.5">
                    <Pin className="w-3.5 h-3.5" /> {selected.pinned ? '取消置顶' : '置顶'}
                  </button>
                  <button type="button" onClick={() => void insertIntoComposer()}
                    className="wf-press h-10 px-4 rounded-full bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] text-white text-[13px] font-medium inline-flex items-center gap-1.5">
                    <SendHorizonal className="w-3.5 h-3.5" /> 填入当前账号输入框
                  </button>
                  <button type="button"
                    onClick={() => {
                      if (!window.confirm(`删除笔记「${selected.title.trim() || '未命名笔记'}」？`)) return;
                      void window.museDesk.deleteNote(selected.id);
                      setSelectedId(null);
                    }}
                    className="wf-press h-10 px-4 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] hover:text-[var(--wf-flag)] text-[13px] font-medium text-[var(--wf-secondary)] inline-flex items-center gap-1.5 ml-auto">
                    <Trash2 className="w-3.5 h-3.5" /> 删除
                  </button>
                </div>
                {feedback && <p role="status" className="mt-2.5 text-[12px] leading-relaxed text-[var(--wf-secondary)]">{feedback}</p>}
                <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--wf-tertiary)]">标题与正文自动保存到本机</p>
              </>
            ) : (
              <p className="flex-1 flex items-center justify-center text-[13px] text-[var(--wf-secondary)]">
                点击「新建笔记」开始记录
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
