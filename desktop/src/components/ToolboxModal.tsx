import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen, Camera, Check, Copy, Download, FileText, HardDrive, Heart,
  Keyboard, MessageSquareQuote, Network, Pin, Plus, Search, Share2,
  Sparkles, Trash2, Users, Wrench, X,
} from 'lucide-react';
import {
  collectTags, conversationToMarkdown, conversationToText, diagnosticsText,
  explainPrompt, extractVariables, feedbackIssueUrl, fillTemplate,
  formatBytes, markdownToHtml, parseTags, rankBySearch, safeFileName,
  sortFavorites, summarizePrompt, toggleSelection, wordCount, SHORTCUTS,
  type FavoriteItem, type PageExtract, type PromptTemplate,
} from '../lib/features';
import {
  loadFavorites, loadPhrases, loadPrompts, loadShellPrefs, newPromptId,
  saveFavorites, savePhrases, savePrompts, saveShellPrefs,
} from '../lib/prefs';
import { accountPlatform, PLATFORM_LABEL } from '../types';
import { useModalA11y } from '../lib/useModalA11y';
import type { Account, AppSettings } from '../types';

export type ToolboxTab = 'prompts' | 'favorites' | 'export' | 'accounts' | 'system';

interface Props {
  open: boolean;
  initialTab: ToolboxTab;
  accounts: Account[];
  focusedAccountId: string | null;
  settings: AppSettings;
  appVersion: string;
  totalMemoryMB: number;
  activeCount: number;
  onClose: () => void;
  onSelectAccount: (id: string) => void;
  onOpenOnboarding: () => void;
}

const inputCls =
  'w-full h-9 px-3 rounded-md bg-[var(--wf-well)]/70 text-[13px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none focus:ring-2 focus:ring-[var(--wf-primary)]/40 select-text';
const btnCls =
  'wf-press inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md text-[13px] bg-[var(--wf-well)] text-[var(--wf-ink)] hover:bg-[var(--wf-well-hover)] disabled:opacity-50';
const primaryCls =
  'wf-press inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md text-[13px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] disabled:opacity-50';
const sectionTitle = 'text-[15px] font-medium text-[var(--wf-ink)]';
const hintCls = 'text-[12px] leading-relaxed text-[var(--wf-secondary)]';

export const ToolboxModal: React.FC<Props> = ({
  open, initialTab, accounts, focusedAccountId, settings, appVersion,
  totalMemoryMB, activeCount, onClose, onSelectAccount, onOpenOnboarding,
}) => {
  const [tab, setTab] = useState<ToolboxTab>(initialTab);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState(loadShellPrefs);
  const focused = accounts.find((a) => a.id === focusedAccountId) ?? accounts[0] ?? null;

  useEffect(() => { if (open) { setTab(initialTab); setFeedback(''); setPrefs(loadShellPrefs()); } }, [open, initialTab]);
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  const say = (msg: string) => setFeedback(msg);
  const copyText = useCallback((text: string, label = '已复制') => {
    window.museDesk.clipboardWrite(text);
    say(label);
  }, []);
  const insertText = useCallback(async (text: string) => {
    if (!focused) { say('没有当前账号，无法插入'); return false; }
    const ok = await window.museDesk.theaterSendText(focused.id, text, false);
    say(ok ? `已填入「${focused.note?.trim() || focused.name}」输入框（未发送）` : '插入失败：页面未就绪或未找到输入框');
    return ok;
  }, [focused]);
  const patchPrefs = (patch: Parameters<typeof saveShellPrefs>[0]) => setPrefs(saveShellPrefs(patch));

  if (!open) return null;

  const tabs: { id: ToolboxTab; label: string; Icon: typeof Wrench }[] = [
    { id: 'prompts', label: '提示词库', Icon: MessageSquareQuote },
    { id: 'favorites', label: '收藏夹', Icon: Heart },
    { id: 'export', label: '对话导出', Icon: Share2 },
    { id: 'accounts', label: '账号工具', Icon: Users },
    { id: 'system', label: '系统工具', Icon: Wrench },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--wf-scrim)] backdrop-blur-[2px] p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="工具箱" tabIndex={-1} className="w-full max-w-[980px] h-[86vh] flex rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden wf-modal-pop">
        <nav className="w-[176px] shrink-0 bg-[var(--wf-list)] border-r border-[var(--wf-hairline)] px-2 py-4 flex flex-col" aria-label="工具箱">
          <p className="px-3 pb-3 text-[17px] font-medium text-[var(--wf-ink)]">工具箱</p>
          {tabs.map(({ id, label, Icon }) => (
            <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={`flex items-center gap-2.5 h-11 px-3 rounded-[8px] text-left text-[14px] transition-colors ${
                tab === id ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-ink)] font-medium' : 'text-[var(--wf-secondary)] hover:bg-[var(--wf-list-hover)]'
              }`}>
              <Icon className="w-5 h-5 shrink-0" style={{ color: tab === id ? 'var(--wf-accent)' : undefined }} />
              {label}
            </button>
          ))}
          <p className="mt-auto px-3 text-[11px] text-[var(--wf-tertiary)]">AI Pro {appVersion}</p>
        </nav>

        <div className="flex-1 min-w-0 flex flex-col">
          <div className="px-6 py-3.5 border-b border-[var(--wf-hairline)] flex items-center gap-3 shrink-0">
            <div className="flex-1 min-w-0">
              <p className="text-[17px] font-medium leading-tight text-[var(--wf-ink)] truncate">
                {tabs.find((x) => x.id === tab)?.label}
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--wf-tertiary)] truncate">
                {focused ? `当前账号：${focused.note?.trim() || focused.name} · ${PLATFORM_LABEL[accountPlatform(focused)]}` : '暂无账号'}
              </p>
            </div>
            {feedback && <span title={feedback} className="shrink-0 max-w-[420px] truncate rounded-full bg-[var(--wf-accent-soft)] px-3 py-1 text-[12px] text-[var(--wf-ink)]" role="status">{feedback}</span>}
            <button type="button" onClick={onClose} aria-label="关闭"
              className="wf-press w-9 h-9 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="wf-scroll flex-1 min-h-0 overflow-y-auto px-6 py-5">
            {tab === 'prompts' && (
              <PromptsTab say={say} copyText={copyText} insertText={insertText} />
            )}
            {tab === 'favorites' && (
              <FavoritesTab accounts={accounts} focused={focused} say={say} copyText={copyText}
                onSelectAccount={onSelectAccount} />
            )}
            {tab === 'export' && (
              <ExportTab focused={focused} say={say} copyText={copyText} insertText={insertText}
                busy={busy} setBusy={setBusy} />
            )}
            {tab === 'accounts' && (
              <AccountsTab accounts={accounts} focused={focused}
                say={say} onSelectAccount={onSelectAccount} onClose={onClose} />
            )}
            {tab === 'system' && (
              <SystemTab accounts={accounts} settings={settings} appVersion={appVersion}
                activeCount={activeCount}
                totalMemoryMB={totalMemoryMB} prefs={prefs} patchPrefs={patchPrefs}
                say={say} copyText={copyText} onOpenOnboarding={onOpenOnboarding} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================ 提示词页签
const PromptsTab: React.FC<{
  say: (m: string) => void;
  copyText: (t: string, l?: string) => void;
  insertText: (t: string) => Promise<boolean>;
}> = ({ say, copyText, insertText }) => {
  const [prompts, setPrompts] = useState<PromptTemplate[]>(loadPrompts);
  const [phrases, setPhrases] = useState(loadPhrases);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('全部');
  const [editing, setEditing] = useState<PromptTemplate | null>(null);
  const [varValues, setVarValues] = useState<Record<string, string>>({});
  const [newPhrase, setNewPhrase] = useState('');
  const [importText, setImportText] = useState('');

  const persist = (list: PromptTemplate[]) => { setPrompts(list); savePrompts(list); };
  const categories = useMemo(() => ['全部', ...new Set(prompts.map((p) => p.category || '未分类'))], [prompts]);
  const visible = useMemo(() => {
    const byCat = category === '全部' ? prompts : prompts.filter((p) => (p.category || '未分类') === category);
    return rankBySearch(byCat, query, (p) => [p.title, p.body, p.category])
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.useCount - a.useCount);
  }, [prompts, query, category]);

  const usePrompt = async (p: PromptTemplate, mode: 'insert' | 'copy') => {
    const own: Record<string, string> = {};
    for (const v of extractVariables(p.body)) own[v] = varValues[`${p.id}:${v}`] ?? '';
    const text = fillTemplate(p.body, own);
    persist(prompts.map((x) => (x.id === p.id ? { ...x, useCount: x.useCount + 1 } : x)));
    if (mode === 'copy') copyText(text, `已复制提示词「${p.title}」`);
    else await insertText(text);
  };

  return (
    <div className="space-y-6">
      <section>
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className={sectionTitle}>我的模板</h3>
          <span className={hintCls}>模板支持 {'{{变量}}'}，填好变量后一键填入当前账号输入框</span>
          <span className="flex-1" />
          <button type="button" className={btnCls} onClick={async () => {
            const res = await window.museDesk.saveTextFile('ai-pro-prompts.json', JSON.stringify(prompts, null, 2));
            if (res.ok) say('提示词库已导出');
          }}><Download className="w-3.5 h-3.5" />导出</button>
          <button type="button" className={primaryCls} onClick={() => setEditing({
            id: newPromptId(), title: '', body: '', category: '效率', pinned: false, useCount: 0, updatedAt: Date.now(),
          })}><Plus className="w-3.5 h-3.5" />新建模板</button>
        </div>
        <div className="mt-3 flex gap-2">
          <label className="flex-1 flex items-center gap-2 h-9 px-3 rounded-md bg-[var(--wf-well)]/70">
            <Search className="w-4 h-4 text-[var(--wf-tertiary)]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索模板标题 / 内容 / 分类"
              className="flex-1 bg-transparent text-[13px] outline-none select-text" aria-label="搜索提示词" />
          </label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${inputCls} !w-[120px]`} aria-label="分类">
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        {editing && (
          <div className="mt-3 rounded-xl border border-[var(--wf-hairline)] p-3 space-y-2 bg-[var(--wf-list)]">
            <div className="flex gap-2">
              <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                placeholder="模板标题" className={inputCls} aria-label="模板标题" />
              <input value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                placeholder="分类" className={`${inputCls} !w-[120px]`} aria-label="模板分类" />
            </div>
            <textarea value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })}
              placeholder={'模板内容，用 {{变量名}} 占位'} rows={4}
              className={`${inputCls} !h-auto py-2 leading-relaxed`} aria-label="模板内容" />
            <div className="flex gap-2">
              <button type="button" className={primaryCls} disabled={!editing.title.trim() || !editing.body.trim()}
                onClick={() => {
                  const item = { ...editing, updatedAt: Date.now() };
                  persist(prompts.some((p) => p.id === item.id)
                    ? prompts.map((p) => (p.id === item.id ? item : p))
                    : [item, ...prompts]);
                  setEditing(null); say('模板已保存');
                }}><Check className="w-3.5 h-3.5" />保存</button>
              <button type="button" className={btnCls} onClick={() => setEditing(null)}>取消</button>
            </div>
          </div>
        )}

        <div className="mt-3 space-y-2">
          {visible.length === 0 && <p className={hintCls}>没有匹配的模板。</p>}
          {visible.map((p) => {
            const vars = extractVariables(p.body);
            return (
              <div key={p.id} className="rounded-xl border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3.5 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-medium text-[var(--wf-ink)]">{p.title}</span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]">{p.category}</span>
                  {p.useCount > 0 && <span className="text-[11px] text-[var(--wf-tertiary)]">用过 {p.useCount} 次</span>}
                  <span className="flex-1" />
                  <button type="button" className={btnCls} title={p.pinned ? '取消置顶' : '置顶'}
                    aria-label={`${p.pinned ? '取消置顶' : '置顶'}模板 ${p.title}`} aria-pressed={p.pinned}
                    onClick={() => persist(prompts.map((x) => x.id === p.id ? { ...x, pinned: !x.pinned } : x))}>
                    <Pin className="w-3.5 h-3.5" style={{ color: p.pinned ? 'var(--wf-accent)' : undefined }} />
                  </button>
                  <button type="button" className={btnCls} onClick={() => setEditing(p)}>编辑</button>
                  <button type="button" className={btnCls} aria-label={`删除 ${p.title}`}
                    onClick={() => { if (window.confirm(`删除模板「${p.title}」？`)) persist(prompts.filter((x) => x.id !== p.id)); }}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--wf-secondary)] whitespace-pre-wrap line-clamp-3">{p.body}</p>
                {vars.length > 0 && (
                  <div className="mt-2 flex gap-2 flex-wrap">
                    {vars.map((v) => (
                      <input key={v} value={varValues[`${p.id}:${v}`] ?? ''} placeholder={v} aria-label={`变量 ${v}`}
                        onChange={(e) => setVarValues((s) => ({ ...s, [`${p.id}:${v}`]: e.target.value }))}
                        className={`${inputCls} !w-[160px] !h-8`} />
                    ))}
                  </div>
                )}
                <div className="mt-2.5 flex gap-2">
                  <button type="button" className={primaryCls} onClick={() => void usePrompt(p, 'insert')}>填入输入框</button>
                  <button type="button" className={btnCls} onClick={() => void usePrompt(p, 'copy')}>
                    <Copy className="w-3.5 h-3.5" />复制
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <details className="mt-3">
          <summary className="text-[13px] text-[var(--wf-accent)] cursor-pointer">导入提示词库（粘贴 JSON）</summary>
          <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={3}
            placeholder="粘贴导出的 ai-pro-prompts.json 内容" className={`${inputCls} !h-auto py-2 mt-2`} aria-label="导入 JSON" />
          <button type="button" className={`${btnCls} mt-2`} onClick={() => {
            try {
              const parsed = JSON.parse(importText) as PromptTemplate[];
              if (!Array.isArray(parsed)) throw new Error('bad');
              const valid = parsed.filter((p) => p && typeof p.title === 'string' && typeof p.body === 'string')
                .map((p) => ({ ...p, id: newPromptId(), category: p.category || '导入', pinned: Boolean(p.pinned), useCount: 0, updatedAt: Date.now() }));
              if (!valid.length) { say('导入失败：没有有效模板'); return; }
              persist([...valid, ...prompts]); setImportText(''); say(`已导入 ${valid.length} 个模板`);
            } catch { say('导入失败：JSON 格式不正确'); }
          }}>导入</button>
        </details>
      </section>

      <section>
        <h3 className={sectionTitle}>快捷短语</h3>
        <p className={hintCls}>点一下就填入当前账号输入框。</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {phrases.map((ph) => (
            <span key={ph.id} className="inline-flex items-center rounded-full border border-[var(--wf-hairline)] bg-[var(--wf-list)] overflow-hidden">
              <button type="button" className="h-8 px-3 text-[13px] text-[var(--wf-ink)] hover:bg-[var(--wf-list-hover)]"
                onClick={async () => {
                  const next = phrases.map((x) => x.id === ph.id ? { ...x, useCount: x.useCount + 1 } : x);
                  setPhrases(next); savePhrases(next);
                  await insertText(ph.text);
                }}>{ph.text}</button>
              <button type="button" aria-label={`删除短语 ${ph.text}`}
                className="h-8 px-1.5 text-[var(--wf-tertiary)] hover:text-[var(--wf-ink)]"
                onClick={() => { const next = phrases.filter((x) => x.id !== ph.id); setPhrases(next); savePhrases(next); }}>
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="mt-2.5 flex gap-2">
          <input value={newPhrase} onChange={(e) => setNewPhrase(e.target.value)} placeholder="新短语"
            className={inputCls} aria-label="新短语"
            onKeyDown={(e) => { if (e.key === 'Enter' && newPhrase.trim()) {
              const next = [...phrases, { id: newPromptId(), text: newPhrase.trim(), useCount: 0 }];
              setPhrases(next); savePhrases(next); setNewPhrase('');
            } }} />
          <button type="button" className={btnCls} disabled={!newPhrase.trim()} onClick={() => {
            const next = [...phrases, { id: newPromptId(), text: newPhrase.trim(), useCount: 0 }];
            setPhrases(next); savePhrases(next); setNewPhrase('');
          }}><Plus className="w-3.5 h-3.5" />添加</button>
        </div>
      </section>

    </div>
  );
};

// ============================================================ 收藏夹页签
const FavoritesTab: React.FC<{
  accounts: Account[];
  focused: Account | null;
  say: (m: string) => void;
  copyText: (t: string, l?: string) => void;
  onSelectAccount: (id: string) => void;
}> = ({ accounts, focused, say, copyText, onSelectAccount }) => {
  const [favorites, setFavorites] = useState<FavoriteItem[]>(() => sortFavorites(loadFavorites()));
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [onlyPinned, setOnlyPinned] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualUrl, setManualUrl] = useState('');

  const persist = (list: FavoriteItem[]) => { const sorted = sortFavorites(list); setFavorites(sorted); saveFavorites(sorted); };
  const tags = useMemo(() => collectTags(favorites), [favorites]);
  const visible = useMemo(() => {
    let list = favorites;
    if (onlyPinned) list = list.filter((f) => f.pinned);
    if (tagFilter) list = list.filter((f) => f.tags.includes(tagFilter));
    return rankBySearch(list, query, (f) => [f.title, f.url, f.excerpt, f.accountName, ...(f.tags ?? [])]);
  }, [favorites, query, tagFilter, onlyPinned]);

  const addCurrentPage = async () => {
    if (!focused) { say('没有当前账号'); return; }
    const page = await window.museDesk.extractPage(focused.id);
    if (!page) { say('收藏失败：页面未就绪'); return; }
    persist([{
      id: newPromptId(), title: page.title || page.url, url: page.url,
      excerpt: (page.selection || page.text).trim().slice(0, 300),
      accountId: focused.id, accountName: focused.note?.trim() || focused.name,
      tags: [], pinned: false, createdAt: Date.now(),
    }, ...favorites]);
    say('已收藏当前页面');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className={sectionTitle}>已收藏</h3>
        <span className={hintCls}>收藏对话页面，置顶的收藏排在最前</span>
        <span className="flex-1" />
        <button type="button" className={btnCls} onClick={async () => {
          const md = ['# AI Pro 收藏夹', '', ...favorites.map((f) =>
            `- [${f.title}](${f.url})${f.pinned ? '（置顶）' : ''}${f.tags.length ? ` (${f.tags.map((t) => `#${t}`).join(' ')})` : ''}`)].join('\n');
          const res = await window.museDesk.saveTextFile('ai-pro-favorites.md', md);
          if (res.ok) say('收藏夹已导出');
        }}><Download className="w-3.5 h-3.5" />导出</button>
        <button type="button" className={primaryCls} onClick={() => void addCurrentPage()}>
          <Heart className="w-3.5 h-3.5" />收藏当前页面
        </button>
      </div>
      <div className="flex gap-2">
        <input value={manualTitle} onChange={(e) => setManualTitle(e.target.value)} placeholder="手动收藏：标题" className={inputCls} aria-label="收藏标题" />
        <input value={manualUrl} onChange={(e) => setManualUrl(e.target.value)} placeholder="https://…" className={inputCls} aria-label="收藏链接" />
        <button type="button" className={btnCls} disabled={!/^https?:\/\//i.test(manualUrl.trim())} onClick={() => {
          persist([{
            id: newPromptId(), title: manualTitle.trim() || manualUrl.trim(), url: manualUrl.trim(),
            excerpt: '', accountId: focused?.id ?? '', accountName: focused?.name ?? '',
            tags: [], pinned: false, createdAt: Date.now(),
          }, ...favorites]);
          setManualTitle(''); setManualUrl(''); say('已添加收藏');
        }}><Plus className="w-3.5 h-3.5" />添加</button>
      </div>
      <div className="flex gap-2 flex-wrap items-center">
        <label className="flex-1 min-w-[200px] flex items-center gap-2 h-9 px-3 rounded-md bg-[var(--wf-well)]/70">
          <Search className="w-4 h-4 text-[var(--wf-tertiary)]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索收藏"
            className="flex-1 bg-transparent text-[13px] outline-none select-text" aria-label="搜索收藏" />
        </label>
        <button type="button" aria-pressed={onlyPinned} className={onlyPinned ? primaryCls : btnCls} onClick={() => setOnlyPinned((v) => !v)}>
          <Pin className="w-3.5 h-3.5" />只看置顶
        </button>
        {tags.map((t) => (
          <button key={t} type="button" aria-pressed={tagFilter === t} className={tagFilter === t ? primaryCls : btnCls}
            onClick={() => setTagFilter(tagFilter === t ? '' : t)}>#{t}</button>
        ))}
      </div>
      <div className="space-y-2">
        {visible.length === 0 && <p className={hintCls}>暂无收藏。打开任意对话页，点「收藏当前页面」。</p>}
        {visible.map((f) => (
          <div key={f.id} className="rounded-xl border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3.5 py-3">
            <div className="flex items-center gap-2">
              {f.pinned && <Pin className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--wf-accent)' }} />}
              <span className="flex-1 min-w-0 text-[14px] font-medium text-[var(--wf-ink)] truncate">{f.title}</span>
              <span className="text-[11px] text-[var(--wf-tertiary)]">{f.accountName}</span>
            </div>
            <p className="mt-1 text-[12px] text-[var(--wf-tertiary)] truncate">{f.url}</p>
            {f.excerpt && <p className="mt-1 text-[12px] leading-relaxed text-[var(--wf-secondary)] line-clamp-2">{f.excerpt}</p>}
            <div className="mt-2 flex gap-2 flex-wrap items-center">
              <button type="button" className={primaryCls} onClick={async () => {
                const target = accounts.find((a) => a.id === f.accountId) ?? focused;
                if (target) { onSelectAccount(target.id); await window.museDesk.createTab(target.id, f.url); say('已在新标签页打开'); }
                else window.museDesk.openExternal(f.url);
              }}>打开</button>
              <button type="button" className={btnCls} onClick={() => window.museDesk.openExternal(f.url)}>系统浏览器</button>
              <button type="button" className={btnCls} onClick={() => copyText(f.url, '链接已复制')}>
                <Copy className="w-3.5 h-3.5" />复制链接
              </button>
              <button type="button" className={btnCls}
                onClick={() => persist(favorites.map((x) => x.id === f.id ? { ...x, pinned: !x.pinned } : x))}>
                {f.pinned ? '取消置顶' : '置顶'}
              </button>
              <input defaultValue={f.tags.join(' ')} placeholder="标签（空格分隔）" aria-label="收藏标签"
                className={`${inputCls} !w-[150px] !h-8`}
                onBlur={(e) => persist(favorites.map((x) => x.id === f.id ? { ...x, tags: parseTags(e.target.value) } : x))} />
              <button type="button" className={btnCls} aria-label="删除收藏"
                onClick={() => { if (window.confirm(`删除收藏「${f.title}」？`)) persist(favorites.filter((x) => x.id !== f.id)); }}>
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ============================================================ 对话导出
const ExportTab: React.FC<{
  focused: Account | null;
  say: (m: string) => void;
  copyText: (t: string, l?: string) => void;
  insertText: (t: string) => Promise<boolean>;
  busy: boolean;
  setBusy: (b: boolean) => void;
}> = ({ focused, say, copyText, insertText, busy, setBusy }) => {
  const [page, setPage] = useState<PageExtract | null>(null);

  const extract = async (): Promise<PageExtract | null> => {
    if (!focused) { say('没有当前账号'); return null; }
    setBusy(true);
    const result = await window.museDesk.extractPage(focused.id);
    setBusy(false);
    if (!result) { say('提取失败：页面未就绪，请先打开账号页面'); return null; }
    setPage(result);
    return result;
  };

  const exportAs = async (format: 'md' | 'txt') => {
    const p = page ?? (await extract());
    if (!p || !focused) return;
    const name = `${safeFileName(p.title || focused.name)}.${format}`;
    const content = format === 'md'
      ? conversationToMarkdown(p, focused.note?.trim() || focused.name)
      : conversationToText(p, focused.note?.trim() || focused.name);
    const res = await window.museDesk.saveTextFile(name, content);
    if (res.ok) say(`已导出 ${name}（${wordCount(p.text)} 字）`);
    else if (res.error !== '已取消') say(`导出失败：${res.error ?? ''}`);
  };

  return (
    <div className="space-y-6">
      <section>
        <h3 className={sectionTitle}>对话导出</h3>
        <p className={hintCls}>提取当前账号页面可见文本，导出为 Markdown 或纯文本文件；也可以把总结 / 解释提示词填回当前账号输入框。</p>
        <div className="mt-3 flex gap-2 flex-wrap">
          <button type="button" className={btnCls} disabled={busy} onClick={() => void extract()}>
            <FileText className="w-3.5 h-3.5" />提取当前页面
          </button>
          <button type="button" className={primaryCls} disabled={busy} onClick={() => void exportAs('md')}>
            <Download className="w-3.5 h-3.5" />导出 Markdown
          </button>
          <button type="button" className={btnCls} disabled={busy} onClick={() => void exportAs('txt')}>
            <Download className="w-3.5 h-3.5" />导出 TXT
          </button>
          <button type="button" className={btnCls} disabled={busy} onClick={async () => {
            if (!focused) return;
            const res = await window.museDesk.captureAccountPng(focused.id);
            if (res.ok) say('截图已保存为 PNG');
            else if (res.error !== '已取消') say(res.error ?? '截图失败');
          }}><Camera className="w-3.5 h-3.5" />聊天截图 PNG</button>
          <button type="button" className={btnCls} disabled={busy} onClick={async () => {
            const p = page ?? (await extract());
            if (!p?.text.trim()) { say('总结失败：页面未就绪'); return; }
            await insertText(summarizePrompt(p));
          }}><Sparkles className="w-3.5 h-3.5" />总结当前页面（填入输入框）</button>
          <button type="button" className={btnCls} disabled={busy} onClick={async () => {
            const p = await extract();
            const text = p?.selection?.trim();
            if (!text) { say('请先在页面中选中要解释的文字'); return; }
            await insertText(explainPrompt(text));
          }}>解释选中文字</button>
          {page && (
            <button type="button" className={btnCls} onClick={() => copyText(page.selection || page.text, '页面文本已复制')}>
              <Copy className="w-3.5 h-3.5" />复制页面文本
            </button>
          )}
        </div>
        {page && (
          <div className="mt-3 rounded-xl border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3.5 py-3">
            <p className="text-[14px] font-medium text-[var(--wf-ink)] truncate">{page.title || '（无标题）'}</p>
            <p className="text-[12px] text-[var(--wf-tertiary)] truncate">{page.url} · {wordCount(page.text)} 字{page.selection ? ` · 已选中 ${page.selection.length} 字` : ''}</p>
            <p className="mt-2 text-[12px] leading-relaxed text-[var(--wf-secondary)] whitespace-pre-wrap line-clamp-6">
              {(page.selection || page.text).trim().slice(0, 1200)}
            </p>
          </div>
        )}
      </section>
    </div>
  );
};

// ============================================================ 账号工具
const AccountsTab: React.FC<{
  accounts: Account[];
  focused: Account | null;
  say: (m: string) => void;
  onSelectAccount: (id: string) => void;
  onClose: () => void;
}> = ({ accounts, focused, say, onSelectAccount, onClose }) => {
  const [tagFilter, setTagFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [editId, setEditId] = useState(focused?.id ?? '');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [memoPreview, setMemoPreview] = useState(false);
  const [memoDraft, setMemoDraft] = useState<string | null>(null);

  const editAccount = accounts.find((a) => a.id === editId) ?? focused;
  const allTags = useMemo(() => collectTags(accounts), [accounts]);
  const allGroups = useMemo(
    () => [...new Set(accounts.map((a) => a.group?.trim()).filter(Boolean))] as string[],
    [accounts]
  );
  const filtered = useMemo(() => {
    let list = accounts;
    if (tagFilter) list = list.filter((a) => (a.tags ?? []).includes(tagFilter));
    if (groupFilter) list = list.filter((a) => (a.group ?? '') === groupFilter);
    return list;
  }, [accounts, tagFilter, groupFilter]);

  const batch = async (action: 'pin' | 'unpin' | 'mute' | 'unmute' | 'delete' | 'export') => {
    const ids = [...selected];
    if (!ids.length) { say('请先勾选账号'); return; }
    if (action === 'export') {
      const data = accounts.filter((a) => selected.has(a.id)).map((a) => ({
        name: a.note?.trim() || a.name, url: a.url, platform: accountPlatform(a),
        tags: a.tags ?? [], group: a.group ?? '', note: a.note,
      }));
      const res = await window.museDesk.saveTextFile('ai-pro-accounts-export.json', JSON.stringify(data, null, 2));
      if (res.ok) say(`已导出 ${ids.length} 个账号配置（不含登录态）`);
      return;
    }
    if (action === 'delete') {
      if (!confirmDelete) { setConfirmDelete(true); say(`再点一次确认删除 ${ids.length} 个账号（登录态一并清除）`); return; }
      for (const id of ids) await window.museDesk.deleteAccount(id);
      setSelected(new Set()); setConfirmDelete(false); say(`已删除 ${ids.length} 个账号`);
      return;
    }
    const patch = action === 'pin' ? { pinned: true }
      : action === 'unpin' ? { pinned: false }
      : action === 'mute' ? { muted: true } : { muted: false };
    for (const id of ids) await window.museDesk.updateAccount(id, patch);
    say(`已对 ${ids.length} 个账号执行操作`);
  };

  return (
    <div className="space-y-6">
      <section>
        <h3 className={sectionTitle}>标签 · 分组 · 备忘录</h3>
        <div className="mt-2.5 flex gap-2 flex-wrap items-center">
          <select value={editAccount?.id ?? ''} onChange={(e) => setEditId(e.target.value)}
            className={`${inputCls} !w-[200px]`} aria-label="选择账号">
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.note?.trim() || a.name}</option>)}
          </select>
          {allTags.map((t) => (
            <button key={t} type="button" aria-pressed={tagFilter === t} className={tagFilter === t ? primaryCls : btnCls}
              onClick={() => setTagFilter(tagFilter === t ? '' : t)}>#{t}</button>
          ))}
          {allGroups.map((g) => (
            <button key={g} type="button" aria-pressed={groupFilter === g} className={groupFilter === g ? primaryCls : btnCls}
              onClick={() => setGroupFilter(groupFilter === g ? '' : g)}>{g}</button>
          ))}
          {(tagFilter || groupFilter) && (
            <span className={hintCls}>筛选出 {filtered.length} 个账号</span>
          )}
        </div>
        {editAccount && (
          <div className="mt-3 rounded-xl border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3.5 py-3 space-y-2.5">
            <div className="flex gap-2">
              <input key={`tags-${editAccount.id}`} defaultValue={(editAccount.tags ?? []).join(' ')}
                placeholder="标签（空格分隔，如：工作 常用）" className={inputCls} aria-label="账号标签"
                onBlur={(e) => { void window.museDesk.updateAccount(editAccount.id, { tags: parseTags(e.target.value) }); say('标签已保存'); }} />
              <input key={`group-${editAccount.id}`} defaultValue={editAccount.group ?? ''}
                placeholder="分组名（如：工作组）" className={`${inputCls} !w-[180px]`} aria-label="账号分组"
                onBlur={(e) => { void window.museDesk.updateAccount(editAccount.id, { group: e.target.value.trim() }); say('分组已保存'); }} />
            </div>
            <textarea key={`memo-${editAccount.id}`} defaultValue={editAccount.memo ?? ''} rows={4}
              onChange={(e) => setMemoDraft(e.target.value)}
              placeholder={'账号备忘录（支持 Markdown：# 标题、**粗体**、- 列表、[链接](https://…)）'}
              className={`${inputCls} !h-auto py-2 leading-relaxed`} aria-label="账号备忘录"
              onBlur={(e) => { void window.museDesk.updateAccount(editAccount.id, { memo: e.target.value }); say('备忘录已保存'); }} />
            <div className="flex items-center gap-2">
              <button type="button" className={btnCls} onClick={() => setMemoPreview((v) => !v)}>
                <BookOpen className="w-3.5 h-3.5" />{memoPreview ? '收起预览' : 'Markdown 预览'}
              </button>
              <span className={hintCls}>{wordCount(memoDraft ?? editAccount.memo ?? '')} 字 · 失焦自动保存</span>
            </div>
            {memoPreview && (
              <div className="rounded-md bg-[var(--wf-well)]/50 px-3.5 py-2.5 text-[13px] leading-relaxed text-[var(--wf-ink)] [&_h3]:text-[16px] [&_h3]:font-semibold [&_h4]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_a]:text-[var(--wf-accent)] [&_code]:bg-[var(--wf-well)] [&_code]:px-1 [&_code]:rounded"
                dangerouslySetInnerHTML={{ __html: markdownToHtml(memoDraft ?? editAccount.memo ?? '') || '<p>（空）</p>' }} />
            )}
          </div>
        )}
        {(tagFilter || groupFilter) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {filtered.map((a) => (
              <button key={a.id} type="button" className={btnCls}
                onClick={() => { onSelectAccount(a.id); onClose(); }}>
                {a.note?.trim() || a.name}
              </button>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className={sectionTitle}>批量操作</h3>
          <span className={hintCls}>已选 {selected.size} 个</span>
          <span className="flex-1" />
          <button type="button" className={btnCls}
            onClick={() => { setSelected(new Set(filtered.map((a) => a.id))); setConfirmDelete(false); }}>全选当前列表</button>
          <button type="button" className={btnCls} onClick={() => { setSelected(new Set()); setConfirmDelete(false); }}>清空选择</button>
          <button type="button" className={btnCls} onClick={async () => {
            const res = await window.museDesk.checkAllLoginStatus();
            say(`登录检查完成：${res.checked} 个在线视图，${res.needsLogin} 个待登录，${res.sleeping} 个待机`);
          }}>检查全部登录状态</button>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          {filtered.map((a) => (
            <label key={a.id} className="flex items-center gap-2 rounded-md border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3 py-2 cursor-pointer">
              <input type="checkbox" checked={selected.has(a.id)}
                onChange={() => { setSelected(toggleSelection(selected, a.id)); setConfirmDelete(false); }}
                className="accent-[var(--wf-accent)] w-4 h-4" />
              <span className="flex-1 min-w-0 text-[13px] text-[var(--wf-ink)] truncate">{a.note?.trim() || a.name}</span>
              <span className="text-[11px] text-[var(--wf-tertiary)]">{PLATFORM_LABEL[accountPlatform(a)]}</span>
              {a.pinned && <Pin className="w-3 h-3" style={{ color: 'var(--wf-accent)' }} />}
            </label>
          ))}
        </div>
        <div className="mt-2.5 flex gap-2 flex-wrap">
          <button type="button" className={btnCls} disabled={selected.size === 0} onClick={() => void batch('pin')}>批量置顶</button>
          <button type="button" className={btnCls} disabled={selected.size === 0} onClick={() => void batch('unpin')}>取消置顶</button>
          <button type="button" className={btnCls} disabled={selected.size === 0} onClick={() => void batch('mute')}>批量免打扰</button>
          <button type="button" className={btnCls} disabled={selected.size === 0} onClick={() => void batch('unmute')}>取消免打扰</button>
          <button type="button" className={btnCls} disabled={selected.size === 0} onClick={() => void batch('export')}>
            <Download className="w-3.5 h-3.5" />导出所选配置
          </button>
          <button type="button" className={confirmDelete ? primaryCls : btnCls} disabled={selected.size === 0} onClick={() => void batch('delete')}>
            <Trash2 className="w-3.5 h-3.5" />{confirmDelete ? '确认删除所选' : '批量删除'}
          </button>
        </div>
      </section>

    </div>
  );
};

// ============================================================ 系统工具
const SystemTab: React.FC<{
  accounts: Account[];
  settings: AppSettings;
  appVersion: string;
  totalMemoryMB: number;
  activeCount: number;
  prefs: ReturnType<typeof loadShellPrefs>;
  patchPrefs: (p: Partial<ReturnType<typeof loadShellPrefs>>) => void;
  say: (m: string) => void;
  copyText: (t: string, l?: string) => void;
  onOpenOnboarding: () => void;
}> = ({ accounts, settings, appVersion, totalMemoryMB, activeCount, prefs, patchPrefs, say, copyText, onOpenOnboarding }) => {
  const [pingResults, setPingResults] = useState<{ host: string; ok: boolean; latencyMs?: number; status?: number; error?: string }[]>([]);
  const [pinging, setPinging] = useState(false);
  const [storage, setStorage] = useState<{ accountId: string; cacheBytes: number; cookieCount: number }[]>([]);
  const [storageLoaded, setStorageLoaded] = useState(false);
  const [autoStart, setAutoStart] = useState<boolean | null>(null);
  const [backups, setBackups] = useState<{ name: string; path: string; at: number; size: number }[]>([]);

  const refreshBackups = useCallback(async () => {
    setBackups(await window.museDesk.listAutoBackups());
  }, []);
  useEffect(() => {
    void window.museDesk.getAutoStart().then(setAutoStart);
    void refreshBackups();
  }, [refreshBackups]);

  const runPing = async () => {
    setPinging(true);
    const hosts = new Set<string>();
    for (const a of accounts) {
      try { hosts.add(new URL(a.url).hostname); } catch { /* skip */ }
    }
    const results = await window.museDesk.pingHosts([...hosts]);
    setPingResults(results.sort((a, b) => Number(b.ok) - Number(a.ok) || (a.latencyMs ?? 0) - (b.latencyMs ?? 0)));
    setPinging(false);
    say(hosts.size ? `网络诊断完成：${results.filter((r) => r.ok).length}/${results.length} 个账号主机可达` : '还没有账号，无可诊断的主机');
  };

  const diag = diagnosticsText({
    version: appVersion,
    platform: navigator.platform || 'desktop',
    accountCount: accounts.length,
    activeCount,
    totalMemoryMB,
    theme: settings.theme,
  });

  return (
    <div className="space-y-6">
      <section>
        <div className="flex items-center gap-2">
          <h3 className={sectionTitle}><Network className="inline w-4 h-4 mr-1" style={{ color: 'var(--wf-accent)' }} />网络诊断</h3>
          <span className={hintCls}>探测你的账号所在主机的 HTTPS 可达性与延迟（不探测无关平台）</span>
          <span className="flex-1" />
          <button type="button" className={primaryCls} disabled={pinging} onClick={() => void runPing()}>
            {pinging ? '诊断中…' : '开始诊断'}
          </button>
        </div>
        {pingResults.length > 0 && (
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            {pingResults.map((r) => (
              <div key={r.host} className="flex items-center gap-2 rounded-md border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3 py-2 text-[12px]">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: r.ok ? 'var(--wf-accent)' : '#D93A3E' }} />
                <span className="flex-1 min-w-0 truncate text-[var(--wf-ink)]">{r.host}</span>
                <span className="tabular-nums text-[var(--wf-secondary)]">
                  {r.ok ? `${r.latencyMs} ms · HTTP ${r.status}` : '不可达'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center gap-2">
          <h3 className={sectionTitle}><HardDrive className="inline w-4 h-4 mr-1" style={{ color: 'var(--wf-accent)' }} />存储分析 · 逐账号缓存</h3>
          <span className="flex-1" />
          <button type="button" className={btnCls} onClick={async () => {
            setStorage(await window.museDesk.accountStorage());
            setStorageLoaded(true);
            say('存储分析已刷新');
          }}>刷新分析</button>
        </div>
        <div className="mt-2.5 space-y-1.5">
          {storage.length === 0 && <p className={hintCls}>{storageLoaded ? '暂无账号缓存数据。' : '点「刷新分析」查看每个账号的缓存占用与 Cookie 数；清理缓存不影响登录态。'}</p>}
          {[...storage].sort((a, b) => b.cacheBytes - a.cacheBytes).map((row) => {
            const acct = accounts.find((a) => a.id === row.accountId);
            if (!acct) return null;
            const max = Math.max(1, ...storage.map((s) => s.cacheBytes));
            return (
              <div key={row.accountId} className="flex items-center gap-3 text-[12px]">
                <span className="w-[140px] truncate text-[var(--wf-ink)]">{acct.note?.trim() || acct.name}</span>
                <span className="flex-1 h-2.5 rounded-full bg-[var(--wf-well)] overflow-hidden">
                  <span className="block h-full rounded-full" style={{ width: `${Math.round((row.cacheBytes / max) * 100)}%`, backgroundColor: 'var(--wf-accent)' }} />
                </span>
                <span className="w-[170px] text-right tabular-nums text-[var(--wf-secondary)]">
                  缓存 {formatBytes(row.cacheBytes)} · {row.cookieCount} Cookie
                </span>
                <button type="button" className={btnCls} onClick={async () => {
                  const res = await window.museDesk.clearAccountCache(row.accountId);
                  say(res.ok ? `已清理 ${formatBytes(res.freedBytes ?? 0)} 缓存（登录态保留）` : `清理失败：${res.error ?? ''}`);
                  setStorage(await window.museDesk.accountStorage());
                }}>清理缓存</button>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className={sectionTitle}>启动与备份</h3>
        <div className="mt-3 space-y-3.5">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-[130px] text-[13px] text-[var(--wf-ink)]">开机自动启动</span>
            <button type="button" className={autoStart ? primaryCls : btnCls} disabled={autoStart === null}
              onClick={async () => {
                const next = await window.museDesk.setAutoStart(!autoStart);
                setAutoStart(next);
                say(next ? '已开启开机自启' : '已关闭开机自启');
              }}>{autoStart === null ? '读取中…' : autoStart ? '已开启' : '已关闭'}</button>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-[130px] text-[13px] text-[var(--wf-ink)]">自动备份配置</span>
            {([0, 1, 7] as const).map((days) => (
              <button key={days} type="button" aria-pressed={prefs.autoBackupDays === days} className={prefs.autoBackupDays === days ? primaryCls : btnCls}
                onClick={() => patchPrefs({ autoBackupDays: days })}>
                {days === 0 ? '关闭' : days === 1 ? '每天' : '每周'}
              </button>
            ))}
            <button type="button" className={btnCls} onClick={async () => {
              const res = await window.museDesk.autoBackupNow();
              if (res.ok) { patchPrefs({ lastAutoBackupAt: Date.now() }); await refreshBackups(); say('已备份到本机自动备份目录（保留最近 7 份）'); }
              else say(`备份失败：${res.error ?? ''}`);
            }}>立即备份</button>
            {prefs.lastAutoBackupAt > 0 && (
              <span className={hintCls}>上次：{new Date(prefs.lastAutoBackupAt).toLocaleString('zh-CN')}</span>
            )}
          </div>
          {backups.length > 0 && (
            <div className="space-y-1.5">
              {backups.map((b) => (
                <div key={b.path} className="flex items-center gap-2.5 rounded-md border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3 py-2 text-[12px]">
                  <span className="flex-1 min-w-0 truncate text-[var(--wf-ink)]">{b.name}</span>
                  <span className="tabular-nums text-[var(--wf-tertiary)]">
                    {new Date(b.at).toLocaleString('zh-CN')} · {formatBytes(b.size)}
                  </span>
                  <button type="button" className={btnCls} onClick={async () => {
                    if (!window.confirm(`用备份 ${b.name} 覆盖当前账号配置？`)) return;
                    const res = await window.museDesk.restoreAutoBackup(b.path);
                    say(res.ok ? `已恢复备份（${res.count ?? 0} 个账号）` : `恢复失败：${res.error ?? ''}`);
                  }}>恢复</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section>
        <h3 className={sectionTitle}>反馈与帮助</h3>
        <div className="mt-2.5 flex gap-2 flex-wrap">
          <button type="button" className={btnCls} onClick={() => copyText(diag, '诊断信息已复制')}>
            <Copy className="w-3.5 h-3.5" />复制诊断信息
          </button>
          <button type="button" className={btnCls}
            onClick={() => window.museDesk.openExternal(feedbackIssueUrl(diag))}>
            在 GitHub 提交反馈（附诊断）
          </button>
          <button type="button" className={btnCls} onClick={onOpenOnboarding}>
            <BookOpen className="w-3.5 h-3.5" />重看新手引导
          </button>
        </div>
        <pre className="mt-2.5 rounded-md bg-[var(--wf-well)]/50 px-3.5 py-2.5 text-[12px] leading-relaxed text-[var(--wf-secondary)] whitespace-pre-wrap">{diag}</pre>
      </section>

      <section>
        <h3 className={sectionTitle}><Keyboard className="inline w-4 h-4 mr-1" style={{ color: 'var(--wf-accent)' }} />键盘快捷键</h3>
        <div className="mt-2 space-y-1">
          {SHORTCUTS.map((s) => (
              <div key={s.keys} className="flex items-center gap-3 rounded-md px-3 py-1.5 hover:bg-[var(--wf-list-hover)]">
                <kbd className="min-w-[170px] text-[12px] font-medium text-[var(--wf-ink)]">{s.keys}</kbd>
                <span className="text-[12px] text-[var(--wf-secondary)]">{s.action}</span>
              </div>
            ))}
        </div>
      </section>
    </div>
  );
};

// ============================================================ 新手引导
export const OnboardingModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const [step, setStep] = useState(0);
  useEffect(() => { if (open) setStep(0); }, [open]);
  const dialogRef = useModalA11y<HTMLDivElement>(open, () => { saveShellPrefs({ onboarded: true }); onClose(); });
  if (!open) return null;
  const steps = [
    { title: '账号就是好友', body: '左侧「消息」是账号列表，「通讯录」按平台分组。点「添加朋友」可加入 Muse、Hark、ChatGPT、DeepSeek 等 20+ 平台账号，每个账号登录态完全隔离。' },
    { title: '发现页工具箱', body: '「发现」里有提示词库、收藏夹、对话导出、账号标签/批量操作、网络诊断等工具；群聊编排可让多个账号并行或接力回答同一问题。' },
    { title: '快捷键提速', body: 'Ctrl/Cmd+K 打开命令面板搜一切，Ctrl+1…9 切账号，Ctrl+\\ 双账号分屏，Alt+Shift+M 全局显示/隐藏窗口。' },
    { title: '数据都在本机', body: '账号、笔记与收藏只存本机；可在设置里加密导出配置，或开启系统工具里的自动备份。祝使用愉快！' },
  ];
  const current = steps[step];
  const finish = () => { saveShellPrefs({ onboarded: true }); onClose(); };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[var(--wf-scrim)] backdrop-blur-[2px] p-4">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="新手引导" tabIndex={-1} className="w-full max-w-[440px] rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] p-6 wf-modal-pop">
        <p className="text-[12px] text-[var(--wf-tertiary)]">新手引导 {step + 1} / {steps.length}</p>
        <h2 className="mt-1.5 text-[20px] font-medium text-[var(--wf-ink)]">{current.title}</h2>
        <p className="mt-2.5 text-[14px] leading-relaxed text-[var(--wf-secondary)]">{current.body}</p>
        <div className="mt-4 flex gap-1.5">
          {steps.map((_, i) => (
            <span key={i} className="h-1.5 flex-1 rounded-full"
              style={{ backgroundColor: i <= step ? 'var(--wf-accent)' : 'var(--wf-well)' }} />
          ))}
        </div>
        <div className="mt-5 flex gap-2">
          {step > 0 && (
            <button type="button" className={btnCls} onClick={() => setStep(step - 1)}>上一步</button>
          )}
          <span className="flex-1" />
          <button type="button" className={btnCls} onClick={finish}>跳过</button>
          {step < steps.length - 1 ? (
            <button type="button" className={primaryCls} onClick={() => setStep(step + 1)}>下一步</button>
          ) : (
            <button type="button" className={primaryCls} onClick={finish}>开始使用</button>
          )}
        </div>
      </div>
    </div>
  );
};
