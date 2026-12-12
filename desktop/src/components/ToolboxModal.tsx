import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock, BarChart3, Bell, BookOpen, Camera, Check, ClipboardList, Copy, Download,
  FileText, Globe, HardDrive, Heart, Image as ImageIcon, Keyboard, Languages, Link2,
  MessageSquareQuote, Network, Pin, Plus, QrCode, Search, Share2, Sparkles,
  Trash2, Users, Wrench, X, Zap,
} from 'lucide-react';
import {
  AVATAR_FRAMES, CHANGELOG_180, SHORTCUTS, SOUND_THEMES,
  buildDeepLink, clampFontScale, clampZoom, collectTags, conversationToMarkdown,
  conversationToText, decodeShareConfig, diagnosticsText, encodeQrMatrix,
  encodeShareConfig, explainPrompt, extractVariables, feedbackIssueUrl, fillTemplate,
  formatBytes, formatDuration, healthScore, markdownToHtml, parseTags, rankBySearch,
  readingModeFilter, safeFileName, sortFavorites, summarizePrompt, t, toggleSelection,
  translateUrl, usageToCsv, wordCount,
  type AvatarFrame, type FavoriteItem, type PageExtract, type PromptTemplate,
  type ReadingMode, type ReminderItem, type SoundTheme,
} from '../lib/features';
import {
  loadClipboard, loadFavorites, loadPhrases, loadPrompts, loadRecentFiles,
  loadReminders, loadShellPrefs, loadUsage, newPromptId, rememberClipboard,
  rememberRecentFile, saveClipboard, saveFavorites, savePhrases, savePrompts,
  saveReminders, saveShellPrefs, saveUsage,
} from '../lib/prefs';
import { accountPlatform, PLATFORM_LABEL, PLATFORM_REGISTRY } from '../types';
import { useModalA11y } from '../lib/useModalA11y';
import type { Account, AccountPlatform, AccountRuntimeState, AppSettings, NoteItem } from '../types';

export type ToolboxTab = 'prompts' | 'favorites' | 'export' | 'accounts' | 'efficiency' | 'system';

interface Props {
  open: boolean;
  initialTab: ToolboxTab;
  accounts: Account[];
  runtime: Record<string, AccountRuntimeState>;
  focusedAccountId: string | null;
  settings: AppSettings;
  appVersion: string;
  totalMemoryMB: number;
  notes: NoteItem[];
  onClose: () => void;
  onSelectAccount: (id: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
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

function playSoundTheme(theme: SoundTheme) {
  const notes = SOUND_THEMES[theme].notes;
  if (!notes.length) return;
  try {
    const Ctx = window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    for (const [freq, delay] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      const start = ctx.currentTime + delay;
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.4);
    }
    setTimeout(() => void ctx.close(), 1200);
  } catch { /* audio unavailable */ }
}

export const ToolboxModal: React.FC<Props> = ({
  open, initialTab, accounts, runtime, focusedAccountId, settings, appVersion,
  totalMemoryMB, notes, onClose, onSelectAccount, onUpdateSettings, onOpenOnboarding,
}) => {
  const [tab, setTab] = useState<ToolboxTab>(initialTab);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState(loadShellPrefs);
  const lang = prefs.lang;
  const focused = accounts.find((a) => a.id === focusedAccountId) ?? accounts[0] ?? null;

  useEffect(() => { if (open) { setTab(initialTab); setFeedback(''); setPrefs(loadShellPrefs()); } }, [open, initialTab]);
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  const say = (msg: string) => setFeedback(msg);
  const copyText = useCallback((text: string, label = '已复制') => {
    window.museDesk.clipboardWrite(text);
    rememberClipboard(text);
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

  const tabs: { id: ToolboxTab; label: string; Icon: typeof Zap }[] = [
    { id: 'prompts', label: t(lang, 'prompts'), Icon: MessageSquareQuote },
    { id: 'favorites', label: t(lang, 'favorites'), Icon: Heart },
    { id: 'export', label: t(lang, 'exportShare'), Icon: Share2 },
    { id: 'accounts', label: t(lang, 'accountTools'), Icon: Users },
    { id: 'efficiency', label: t(lang, 'efficiency'), Icon: Zap },
    { id: 'system', label: t(lang, 'systemTools'), Icon: Wrench },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--wf-scrim)] backdrop-blur-[2px] p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="工具箱" tabIndex={-1} className="w-full max-w-[980px] h-[86vh] flex rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden wf-modal-pop">
        <nav className="w-[176px] shrink-0 bg-[var(--wf-list)] border-r border-[var(--wf-hairline)] px-2 py-4 flex flex-col" aria-label="工具箱">
          <p className="px-3 pb-3 text-[17px] font-medium text-[var(--wf-ink)]">{t(lang, 'toolbox')}</p>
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
              <ExportTab accounts={accounts} focused={focused} say={say} copyText={copyText}
                busy={busy} setBusy={setBusy} onSelectAccount={onSelectAccount} />
            )}
            {tab === 'accounts' && (
              <AccountsTab accounts={accounts} runtime={runtime} focused={focused} notes={notes}
                say={say} copyText={copyText} onSelectAccount={onSelectAccount} onClose={onClose} />
            )}
            {tab === 'efficiency' && (
              <EfficiencyTab accounts={accounts} focused={focused} settings={settings} prefs={prefs}
                patchPrefs={patchPrefs} say={say} insertText={insertText}
                onUpdateSettings={onUpdateSettings} />
            )}
            {tab === 'system' && (
              <SystemTab accounts={accounts} settings={settings} appVersion={appVersion}
                activeCount={Object.values(runtime).filter((r) => r.status === 'active' || r.status === 'loading').length}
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
  const [clipboard, setClipboard] = useState(loadClipboard);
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
            if (res.ok && res.path) { rememberRecentFile({ path: res.path, name: 'ai-pro-prompts.json', at: Date.now(), kind: '提示词' }); say('提示词库已导出'); }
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

      <section>
        <div className="flex items-center gap-2">
          <h3 className={sectionTitle}>剪贴板历史</h3>
          <span className={hintCls}>在本应用内复制的内容会自动记录；也可读取系统剪贴板</span>
          <span className="flex-1" />
          <button type="button" className={btnCls} onClick={async () => {
            const text = await window.museDesk.clipboardRead();
            if (text.trim()) { setClipboard(rememberClipboard(text)); say('已读取系统剪贴板'); }
            else say('系统剪贴板为空');
          }}><ClipboardList className="w-3.5 h-3.5" />读取剪贴板</button>
          <button type="button" className={btnCls} onClick={() => {
            const next = clipboard.filter((c) => c.pinned);
            setClipboard(next); saveClipboard(next); say('已清空未置顶记录');
          }}>清空</button>
        </div>
        <div className="mt-2.5 space-y-1.5">
          {clipboard.length === 0 && <p className={hintCls}>暂无记录。</p>}
          {clipboard.map((c) => (
            <div key={c.id} className="flex items-center gap-2 rounded-md border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3 py-2">
              <span className="flex-1 min-w-0 text-[12px] text-[var(--wf-secondary)] truncate">{c.text}</span>
              <button type="button" className={btnCls} title={c.pinned ? '取消置顶' : '置顶'}
                aria-label={c.pinned ? '取消置顶记录' : '置顶记录'} aria-pressed={c.pinned}
                onClick={() => { const next = clipboard.map((x) => x.id === c.id ? { ...x, pinned: !x.pinned } : x); setClipboard(next); saveClipboard(next); }}>
                <Pin className="w-3.5 h-3.5" style={{ color: c.pinned ? 'var(--wf-accent)' : undefined }} />
              </button>
              <button type="button" className={btnCls} onClick={() => void insertText(c.text)}>填入</button>
              <button type="button" className={btnCls} onClick={() => copyText(c.text)}>复制</button>
              <button type="button" className={btnCls} aria-label="删除记录"
                onClick={() => { const next = clipboard.filter((x) => x.id !== c.id); setClipboard(next); saveClipboard(next); }}>
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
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
          if (res.ok && res.path) { rememberRecentFile({ path: res.path, name: 'ai-pro-favorites.md', at: Date.now(), kind: '收藏' }); say('收藏夹已导出'); }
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

// ============================================================ 导出与分享
const ExportTab: React.FC<{
  accounts: Account[];
  focused: Account | null;
  say: (m: string) => void;
  copyText: (t: string, l?: string) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onSelectAccount: (id: string) => void;
}> = ({ accounts, focused, say, copyText, busy, setBusy, onSelectAccount }) => {
  const [page, setPage] = useState<PageExtract | null>(null);
  const [shareAccountId, setShareAccountId] = useState(focused?.id ?? '');
  const [qrMode, setQrMode] = useState<'link' | 'code'>('link');
  const [importCode, setImportCode] = useState('');
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const shareAccount = accounts.find((a) => a.id === shareAccountId) ?? focused;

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
    if (res.ok && res.path) {
      rememberRecentFile({ path: res.path, name, at: Date.now(), kind: '对话导出' });
      say(`已导出 ${name}（${wordCount(p.text)} 字）`);
    } else if (res.error !== '已取消') say(`导出失败：${res.error ?? ''}`);
  };

  const shareCard = async () => {
    const p = page ?? (await extract());
    if (!p || !focused) return;
    const canvas = document.createElement('canvas');
    canvas.width = 900; canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) { say('生成分享卡失败'); return; }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 900, 540);
    ctx.fillStyle = '#1677FF'; ctx.fillRect(0, 0, 900, 96);
    ctx.fillStyle = '#ffffff'; ctx.font = '600 34px sans-serif';
    ctx.fillText('AI Pro', 48, 62);
    ctx.font = '24px sans-serif';
    ctx.fillText(PLATFORM_LABEL[accountPlatform(focused)], 220, 62);
    const wrap = (text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines: number) => {
      let line = ''; let lines = 0;
      for (const ch of text.replace(/\s+/g, ' ')) {
        if (ctx.measureText(line + ch).width > maxWidth) {
          ctx.fillText(line, x, y + lines * lineHeight); lines += 1; line = ch;
          if (lines >= maxLines) return;
        } else line += ch;
      }
      if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
    };
    ctx.fillStyle = '#111111'; ctx.font = '600 36px sans-serif';
    wrap(p.title || focused.name, 48, 168, 804, 48, 2);
    ctx.fillStyle = '#555555'; ctx.font = '25px sans-serif';
    wrap((p.selection || p.text).trim().slice(0, 600), 48, 290, 804, 38, 4);
    ctx.fillStyle = '#999999'; ctx.font = '22px sans-serif';
    ctx.fillText(`${focused.note?.trim() || focused.name} · ${new Date().toLocaleDateString('zh-CN')} · ${p.url.slice(0, 48)}`, 48, 492);
    const res = await window.museDesk.savePngDataUrl('ai-pro-share-card.png', canvas.toDataURL('image/png'));
    if (res.ok && res.path) {
      rememberRecentFile({ path: res.path, name: 'ai-pro-share-card.png', at: Date.now(), kind: '分享卡片' });
      say('分享卡片已保存');
    }
  };

  const shareCode = shareAccount ? encodeShareConfig({
    v: 1, name: shareAccount.note?.trim() || shareAccount.name, url: shareAccount.url,
    platform: accountPlatform(shareAccount), tags: shareAccount.tags ?? [], group: shareAccount.group ?? '',
  }) : '';
  const deepLink = shareAccount ? buildDeepLink(shareAccount.id) : '';
  const qrText = qrMode === 'link' ? deepLink : shareCode;

  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !qrText) return;
    const matrix = encodeQrMatrix(qrText);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!matrix) {
      ctx.fillStyle = '#999999'; ctx.font = '14px sans-serif';
      ctx.fillText('内容太长，无法生成二维码', 16, canvas.height / 2);
      return;
    }
    const quiet = 2;
    const cell = canvas.width / (matrix.length + quiet * 2);
    ctx.fillStyle = '#111111';
    matrix.forEach((row, y) => row.forEach((dark, x) => {
      if (dark) ctx.fillRect((x + quiet) * cell, (y + quiet) * cell, Math.ceil(cell), Math.ceil(cell));
    }));
  }, [qrText]);

  return (
    <div className="space-y-6">
      <section>
        <h3 className={sectionTitle}>对话导出</h3>
        <p className={hintCls}>提取当前账号页面可见文本，导出为 Markdown 或纯文本文件。</p>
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
            if (res.ok && res.path) {
              rememberRecentFile({ path: res.path, name: res.path.split(/[\\/]/).pop() ?? 'screenshot.png', at: Date.now(), kind: '截图' });
              say('截图已保存为 PNG');
            } else if (res.error !== '已取消') say(res.error ?? '截图失败');
          }}><Camera className="w-3.5 h-3.5" />聊天截图 PNG</button>
          <button type="button" className={btnCls} disabled={busy} onClick={() => void shareCard()}>
            <ImageIcon className="w-3.5 h-3.5" />生成分享卡片图
          </button>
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

      <section>
        <h3 className={sectionTitle}>分享账号配置</h3>
        <p className={hintCls}>分享码只含名称/网址/平台/标签/分组，不含登录态与密码。深链 aipro:// 可直接打开本机对应账号。</p>
        {accounts.length === 0 && <p className={`${hintCls} mt-2`}>还没有账号，先添加朋友后才能分享配置。</p>}
        <div className="mt-3 flex gap-2 flex-wrap items-center">
          <select value={shareAccount?.id ?? ''} disabled={accounts.length === 0} onChange={(e) => setShareAccountId(e.target.value)}
            className={`${inputCls} !w-[200px]`} aria-label="选择要分享的账号">
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.note?.trim() || a.name}</option>)}
          </select>
          <button type="button" className={btnCls} disabled={!shareAccount} onClick={() => copyText(shareCode, '分享码已复制')}>
            <Copy className="w-3.5 h-3.5" />复制分享码
          </button>
          <button type="button" className={btnCls} disabled={!shareAccount} onClick={() => copyText(deepLink, '深链已复制')}>
            <Link2 className="w-3.5 h-3.5" />复制深链
          </button>
          <button type="button" aria-pressed={qrMode === 'link'} className={qrMode === 'link' ? primaryCls : btnCls} onClick={() => setQrMode('link')}>
            <QrCode className="w-3.5 h-3.5" />深链二维码
          </button>
          <button type="button" aria-pressed={qrMode === 'code'} className={qrMode === 'code' ? primaryCls : btnCls} onClick={() => setQrMode('code')}>
            <QrCode className="w-3.5 h-3.5" />分享码二维码
          </button>
        </div>
        <div className="mt-3 flex gap-4 items-start">
          <canvas ref={qrCanvasRef} width={196} height={196}
            className="rounded-xl border border-[var(--wf-hairline)] bg-white" aria-label="分享二维码" />
          <div className="flex-1 min-w-0">
            <p className="text-[12px] text-[var(--wf-tertiary)] break-all">{qrText}</p>
            <button type="button" className={`${btnCls} mt-2`} disabled={!shareAccount} onClick={async () => {
              const canvas = qrCanvasRef.current;
              if (!canvas) return;
              const res = await window.museDesk.savePngDataUrl('ai-pro-qr.png', canvas.toDataURL('image/png'));
              if (res.ok && res.path) {
                rememberRecentFile({ path: res.path, name: 'ai-pro-qr.png', at: Date.now(), kind: '二维码' });
                say('二维码图片已保存');
              }
            }}><Download className="w-3.5 h-3.5" />保存二维码图片</button>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <input value={importCode} onChange={(e) => setImportCode(e.target.value)}
            placeholder="粘贴别人分享的 AIPRO1. 分享码，导入为新账号" className={inputCls} aria-label="导入分享码" />
          <button type="button" className={primaryCls} disabled={!importCode.trim()} onClick={async () => {
            const cfg = decodeShareConfig(importCode);
            if (!cfg) { say('分享码无效'); return; }
            const platform = (PLATFORM_REGISTRY.some((d) => d.id === cfg.platform)
              ? cfg.platform : 'custom') as AccountPlatform;
            const created = await window.museDesk.createAccount({
              platform, name: cfg.name, url: cfg.url, color: 'sky',
              avatarText: cfg.name.slice(0, 1) || 'A', note: '', pinned: false,
              proxyUrl: '', zoomFactor: 1, muted: false,
              tags: cfg.tags ?? [], group: cfg.group ?? '',
            });
            setImportCode('');
            onSelectAccount(created.id);
            say(`已导入账号「${cfg.name}」，请在页面内登录`);
          }}>导入</button>
        </div>
      </section>
    </div>
  );
};

// ============================================================ 账号工具
const AccountsTab: React.FC<{
  accounts: Account[];
  runtime: Record<string, AccountRuntimeState>;
  focused: Account | null;
  notes: NoteItem[];
  say: (m: string) => void;
  copyText: (t: string, l?: string) => void;
  onSelectAccount: (id: string) => void;
  onClose: () => void;
}> = ({ accounts, runtime, focused, notes, say, copyText, onSelectAccount, onClose }) => {
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [editId, setEditId] = useState(focused?.id ?? '');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [usage, setUsage] = useState(loadUsage);
  const [reminders, setReminders] = useState<ReminderItem[]>(loadReminders);
  const [remText, setRemText] = useState('');
  const [remAccount, setRemAccount] = useState(focused?.id ?? '');
  const [remWhen, setRemWhen] = useState('');
  const [remRepeat, setRemRepeat] = useState<ReminderItem['repeat']>('none');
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

  const searchResults = useMemo(() => {
    if (!query.trim()) return null;
    const acct = rankBySearch(accounts, query, (a) => [
      a.name, a.note, a.url, a.group, a.memo, PLATFORM_LABEL[accountPlatform(a)], ...(a.tags ?? []),
    ]).map((a) => ({ kind: '账号' as const, id: a.id, title: a.note?.trim() || a.name, sub: `${PLATFORM_LABEL[accountPlatform(a)]} · ${a.url}` }));
    const noteHits = rankBySearch(notes, query, (n) => [n.title, n.body, ...(n.tags ?? [])])
      .map((n) => ({ kind: '笔记' as const, id: n.id, title: n.title, sub: n.body.slice(0, 60), content: `${n.title}\n\n${n.body}` }));
    const promptHits = rankBySearch(loadPrompts(), query, (p) => [p.title, p.body, p.category])
      .map((p) => ({ kind: '提示词' as const, id: p.id, title: p.title, sub: p.category, content: p.body }));
    const favHits = rankBySearch(loadFavorites(), query, (f) => [f.title, f.url, f.excerpt])
      .map((f) => ({ kind: '收藏' as const, id: f.id, title: f.title, sub: f.url, content: f.url }));
    return [...acct, ...noteHits, ...promptHits, ...favHits];
  }, [query, accounts, notes]);

  const health = useMemo(
    () => accounts
      .map((a) => ({ account: a, ...healthScore(runtime[a.id], a.cooldownUntil) }))
      .sort((x, y) => x.score - y.score),
    [accounts, runtime]
  );
  const usageRows = useMemo(
    () => accounts
      .map((a) => ({ account: a, ...(usage[a.id] ?? { opens: 0, seconds: 0, lastAt: 0 }) }))
      .sort((x, y) => y.seconds - x.seconds),
    [accounts, usage]
  );
  const maxSeconds = Math.max(1, ...usageRows.map((r) => r.seconds));

  const batch = async (action: 'pin' | 'unpin' | 'mute' | 'unmute' | 'delete' | 'export') => {
    const ids = [...selected];
    if (!ids.length) { say('请先勾选账号'); return; }
    if (action === 'export') {
      const data = accounts.filter((a) => selected.has(a.id)).map((a) => ({
        name: a.note?.trim() || a.name, url: a.url, platform: accountPlatform(a),
        tags: a.tags ?? [], group: a.group ?? '', note: a.note,
      }));
      const res = await window.museDesk.saveTextFile('ai-pro-accounts-export.json', JSON.stringify(data, null, 2));
      if (res.ok && res.path) {
        rememberRecentFile({ path: res.path, name: 'ai-pro-accounts-export.json', at: Date.now(), kind: '账号导出' });
        say(`已导出 ${ids.length} 个账号配置（不含登录态）`);
      }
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
        <h3 className={sectionTitle}>全局搜索</h3>
        <p className={hintCls}>跨账号（名称/备注/标签/分组/备忘录）、笔记本、提示词库与收藏夹搜索。点账号直达；点笔记/提示词/收藏复制其内容。</p>
        <label className="mt-2.5 flex items-center gap-2 h-9 px-3 rounded-md bg-[var(--wf-well)]/70">
          <Search className="w-4 h-4 text-[var(--wf-tertiary)]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="输入关键词…"
            className="flex-1 bg-transparent text-[13px] outline-none select-text" aria-label="全局搜索" />
        </label>
        {searchResults && (
          <div className="mt-2 space-y-1">
            {searchResults.length === 0 && <p className={hintCls}>没有匹配结果。</p>}
            {searchResults.slice(0, 30).map((r) => (
              <button key={`${r.kind}-${r.id}`} type="button"
                className="w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-left hover:bg-[var(--wf-list-hover)]"
                onClick={() => {
                  if (r.kind === '账号') { onSelectAccount(r.id); onClose(); }
                  else copyText(r.content ?? r.title, `已复制${r.kind}内容`);
                }}>
                <span className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--wf-accent-soft)] text-[var(--wf-accent)] shrink-0">{r.kind}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] text-[var(--wf-ink)] truncate">{r.title}</span>
                  <span className="block text-[11px] text-[var(--wf-tertiary)] truncate">{r.sub}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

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

      <section>
        <div className="flex items-center gap-2">
          <h3 className={sectionTitle}>账号健康看板</h3>
          <span className={hintCls}>按登录态 / 状态 / 内存 / 冷却综合评分，低分在前</span>
          <span className="flex-1" />
          <button type="button" className={btnCls} onClick={async () => {
            const res = await window.museDesk.checkAllLoginStatus();
            say(`登录检查完成：${res.checked} 个在线视图，${res.needsLogin} 个待登录，${res.sleeping} 个待机`);
          }}>检查全部登录状态</button>
        </div>
        <div className="mt-2.5 space-y-1.5">
          {health.map(({ account: a, score, label }) => {
            const rt = runtime[a.id];
            return (
              <div key={a.id} className="flex items-center gap-3 rounded-md border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3 py-2">
                <span className="w-10 text-center text-[15px] font-semibold tabular-nums"
                  style={{ color: score >= 85 ? 'var(--wf-accent)' : score >= 60 ? '#B7791F' : '#D93A3E' }}>{score}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] text-[var(--wf-ink)] truncate">{a.note?.trim() || a.name}
                    <span className="ml-2 text-[11px] text-[var(--wf-tertiary)]">{label} · {PLATFORM_LABEL[accountPlatform(a)]}</span>
                  </span>
                  <span className="block text-[11px] text-[var(--wf-tertiary)] truncate">
                    {rt?.status === 'active' ? '在线' : rt?.status === 'loading' ? '加载中' : rt?.status === 'error' ? '异常' : '待机'}
                    {rt?.needsLogin || rt?.profileSyncState === 'not_logged_in' ? ' · 未登录' : ''}
                    {rt?.authExpired ? ' · 登录过期' : ''}
                    {rt?.memoryMB ? ` · ${rt.memoryMB} MB` : ''}
                  </span>
                </span>
                <button type="button" className={btnCls} onClick={() => { onSelectAccount(a.id); onClose(); }}>打开</button>
                <button type="button" className={btnCls} onClick={() => { window.museDesk.reload(a.id, false); say('已刷新该账号'); }}>刷新</button>
                <button type="button" className={btnCls} onClick={() => { void window.museDesk.hibernateAccount(a.id); say('已休眠该账号'); }}>休眠</button>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <div className="flex items-center gap-2">
          <h3 className={sectionTitle}><BarChart3 className="inline w-4 h-4 mr-1" style={{ color: 'var(--wf-accent)' }} />使用统计（本地）</h3>
          <span className="flex-1" />
          <button type="button" className={btnCls} onClick={async () => {
            const csv = usageToCsv(usageRows.map((r) => ({
              name: r.account.note?.trim() || r.account.name, opens: r.opens, seconds: r.seconds,
            })));
            const res = await window.museDesk.saveTextFile('ai-pro-usage.csv', csv);
            if (res.ok && res.path) {
              rememberRecentFile({ path: res.path, name: 'ai-pro-usage.csv', at: Date.now(), kind: '使用统计' });
              say('使用统计已导出 CSV');
            }
          }}><Download className="w-3.5 h-3.5" />导出 CSV</button>
          <button type="button" className={btnCls} onClick={() => { if (window.confirm('重置全部使用统计？')) { saveUsage({}); setUsage({}); say('统计已重置'); } }}>重置</button>
        </div>
        <div className="mt-2.5 space-y-1.5">
          {usageRows.map((r) => (
            <div key={r.account.id} className="flex items-center gap-3 text-[12px]">
              <span className="w-[140px] truncate text-[var(--wf-ink)]">{r.account.note?.trim() || r.account.name}</span>
              <span className="flex-1 h-2.5 rounded-full bg-[var(--wf-well)] overflow-hidden">
                <span className="block h-full rounded-full" style={{ width: `${Math.round((r.seconds / maxSeconds) * 100)}%`, backgroundColor: 'var(--wf-accent)' }} />
              </span>
              <span className="w-[150px] text-right tabular-nums text-[var(--wf-secondary)]">
                打开 {r.opens} 次 · {formatDuration(r.seconds)}
              </span>
            </div>
          ))}
          {usageRows.every((r) => r.opens === 0) && <p className={hintCls}>切换账号后开始统计打开次数与停留时长（仅存本机）。</p>}
        </div>
      </section>

      <section>
        <h3 className={sectionTitle}><AlarmClock className="inline w-4 h-4 mr-1" style={{ color: 'var(--wf-accent)' }} />账号定时提醒</h3>
        <div className="mt-2.5 flex gap-2 flex-wrap">
          <select value={remAccount || focused?.id || ''} onChange={(e) => setRemAccount(e.target.value)}
            className={`${inputCls} !w-[170px]`} aria-label="提醒账号">
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.note?.trim() || a.name}</option>)}
          </select>
          <input value={remText} onChange={(e) => setRemText(e.target.value)} placeholder="提醒内容，如：额度恢复后继续"
            className={`${inputCls} !w-[220px]`} aria-label="提醒内容" />
          <input type="datetime-local" value={remWhen} onChange={(e) => setRemWhen(e.target.value)}
            className={`${inputCls} !w-[200px]`} aria-label="提醒时间" />
          <select value={remRepeat} onChange={(e) => setRemRepeat(e.target.value as ReminderItem['repeat'])}
            className={`${inputCls} !w-[110px]`} aria-label="重复">
            <option value="none">不重复</option>
            <option value="daily">每天</option>
            <option value="weekly">每周</option>
          </select>
          <button type="button" className={primaryCls} disabled={!remText.trim() || !remWhen} onClick={() => {
            if (remRepeat === 'none' && new Date(remWhen).getTime() <= Date.now()) { say('提醒时间已过去，请选未来时间'); return; }
            const acct = accounts.find((a) => a.id === (remAccount || focused?.id));
            if (!acct) return;
            const next = [...reminders, {
              id: newPromptId(), accountId: acct.id, accountName: acct.note?.trim() || acct.name,
              text: remText.trim(), dueAt: new Date(remWhen).getTime(), repeat: remRepeat, done: false,
            }].sort((a, b) => a.dueAt - b.dueAt);
            setReminders(next); saveReminders(next); setRemText(''); say('提醒已设置，到时弹系统通知');
          }}><Bell className="w-3.5 h-3.5" />添加提醒</button>
        </div>
        <div className="mt-2.5 space-y-1.5">
          {reminders.length === 0 && <p className={hintCls}>暂无提醒。</p>}
          {reminders.map((r) => (
            <div key={r.id} className="flex items-center gap-2.5 rounded-md border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3 py-2">
              <span className={`flex-1 min-w-0 text-[13px] truncate ${r.done ? 'line-through text-[var(--wf-tertiary)]' : 'text-[var(--wf-ink)]'}`}>
                {r.accountName}：{r.text}
              </span>
              <span className="text-[11px] tabular-nums text-[var(--wf-tertiary)]">
                {new Date(r.dueAt).toLocaleString('zh-CN')}{r.repeat === 'daily' ? ' · 每天' : r.repeat === 'weekly' ? ' · 每周' : ''}
              </span>
              <button type="button" className={btnCls} onClick={() => {
                const next = reminders.map((x) => x.id === r.id ? { ...x, done: !x.done } : x);
                setReminders(next); saveReminders(next);
              }}>{r.done ? '恢复' : '完成'}</button>
              <button type="button" className={btnCls} aria-label="删除提醒" onClick={() => {
                if (!window.confirm(`删除提醒「${r.text}」？`)) return;
                const next = reminders.filter((x) => x.id !== r.id);
                setReminders(next); saveReminders(next);
              }}><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

// ============================================================ 效率工具
const EfficiencyTab: React.FC<{
  accounts: Account[];
  focused: Account | null;
  settings: AppSettings;
  prefs: ReturnType<typeof loadShellPrefs>;
  patchPrefs: (p: Partial<ReturnType<typeof loadShellPrefs>>) => void;
  say: (m: string) => void;
  insertText: (t: string) => Promise<boolean>;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}> = ({ accounts, focused, settings, prefs, patchPrefs, say, insertText, onUpdateSettings }) => {
  const [zoomAccountId, setZoomAccountId] = useState(focused?.id ?? '');
  const [translateText, setTranslateText] = useState('');
  const zoomAccount = accounts.find((a) => a.id === zoomAccountId) ?? focused;

  const applyReading = async (mode: ReadingMode) => {
    patchPrefs({ readingMode: mode });
    if (!focused) { say('没有当前账号'); return; }
    const ok = await window.museDesk.setReadingMode(focused.id, readingModeFilter(mode));
    say(ok ? (mode === 'off' ? '阅读模式已关闭' : '阅读模式已应用到当前页面') : '应用失败：页面未就绪');
  };

  return (
    <div className="space-y-6">
      <section>
        <h3 className={sectionTitle}>阅读模式</h3>
        <p className={hintCls}>对当前账号页面应用对比度/护眼滤镜，切换页面后需重新应用。</p>
        <div className="mt-2.5 flex gap-2 flex-wrap">
          {([['off', '关闭'], ['contrast', '高对比'], ['sepia', '护眼纸感'], ['night', '夜间柔和']] as [ReadingMode, string][]).map(([mode, label]) => (
            <button key={mode} type="button" aria-pressed={prefs.readingMode === mode} className={prefs.readingMode === mode ? primaryCls : btnCls}
              onClick={() => void applyReading(mode)}>{label}</button>
          ))}
        </div>
      </section>

      <section>
        <h3 className={sectionTitle}>逐账号页面缩放</h3>
        <div className="mt-2.5 flex items-center gap-3 flex-wrap">
          <select value={zoomAccount?.id ?? ''} onChange={(e) => setZoomAccountId(e.target.value)}
            className={`${inputCls} !w-[200px]`} aria-label="缩放账号">
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.note?.trim() || a.name}</option>)}
          </select>
          <input type="range" min={0.5} max={2} step={0.05} value={zoomAccount?.zoomFactor ?? 1}
            aria-label="缩放比例" className="flex-1 min-w-[160px] accent-[var(--wf-accent)]"
            onChange={(e) => {
              if (zoomAccount) void window.museDesk.updateAccount(zoomAccount.id, { zoomFactor: clampZoom(Number(e.target.value)) });
            }} />
          <span className="w-14 text-right text-[13px] tabular-nums text-[var(--wf-ink)]">
            {Math.round((zoomAccount?.zoomFactor ?? 1) * 100)}%
          </span>
          <button type="button" className={btnCls} onClick={() => {
            if (zoomAccount) void window.museDesk.updateAccount(zoomAccount.id, { zoomFactor: 1 });
          }}>还原 100%</button>
        </div>
        <p className={hintCls}>缩放按账号持久保存，下次打开自动恢复（也可 Ctrl + + / − / 0）。</p>
      </section>

      <section>
        <h3 className={sectionTitle}><Languages className="inline w-4 h-4 mr-1" style={{ color: 'var(--wf-accent)' }} />翻译 · 总结 · 解释</h3>
        <div className="mt-2.5 flex gap-2 flex-wrap">
          <button type="button" className={btnCls} onClick={async () => {
            if (!focused) { say('没有当前账号'); return; }
            const page = await window.museDesk.extractPage(focused.id);
            const text = page?.selection?.trim();
            if (!text) { say('请先在页面中选中要翻译的文字'); return; }
            window.museDesk.openExternal(translateUrl(text, 'zh-CN'));
            say('已在系统浏览器打开翻译');
          }}>翻译页面选中文字</button>
          <button type="button" className={btnCls} onClick={async () => {
            if (!focused) { say('没有当前账号'); return; }
            const page = await window.museDesk.extractPage(focused.id);
            if (!page?.text.trim()) { say('提取失败：页面未就绪'); return; }
            await insertText(summarizePrompt(page));
          }}><Sparkles className="w-3.5 h-3.5" />总结当前页面（填入输入框）</button>
          <button type="button" className={btnCls} onClick={async () => {
            if (!focused) { say('没有当前账号'); return; }
            const page = await window.museDesk.extractPage(focused.id);
            const text = page?.selection?.trim();
            if (!text) { say('请先在页面中选中要解释的文字'); return; }
            await insertText(explainPrompt(text));
          }}>解释选中文字</button>
        </div>
        <div className="mt-2.5 flex gap-2">
          <input value={translateText} onChange={(e) => setTranslateText(e.target.value)}
            placeholder="或输入任意文字翻译" className={inputCls} aria-label="翻译文本" />
          <button type="button" className={btnCls} disabled={!translateText.trim()}
            onClick={() => window.museDesk.openExternal(translateUrl(translateText, 'zh-CN'))}>译成中文</button>
          <button type="button" className={btnCls} disabled={!translateText.trim()}
            onClick={() => window.museDesk.openExternal(translateUrl(translateText, 'en'))}>To English</button>
        </div>
      </section>

      <section>
        <h3 className={sectionTitle}>外观与外壳</h3>
        <div className="mt-3 space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-[130px] text-[13px] text-[var(--wf-ink)]">界面语言</span>
            <button type="button" aria-pressed={prefs.lang === 'zh'} className={prefs.lang === 'zh' ? primaryCls : btnCls}
              onClick={() => patchPrefs({ lang: 'zh' })}>中文</button>
            <button type="button" aria-pressed={prefs.lang === 'en'} className={prefs.lang === 'en' ? primaryCls : btnCls}
              onClick={() => patchPrefs({ lang: 'en' })}>English</button>
            <span className={hintCls}>作用于导航与工具箱外壳文案</span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-[130px] text-[13px] text-[var(--wf-ink)]">按时段自动深浅色</span>
            <button type="button" aria-pressed={prefs.themeByTime} className={prefs.themeByTime ? primaryCls : btnCls}
              onClick={() => patchPrefs({ themeByTime: !prefs.themeByTime })}>
              {prefs.themeByTime ? '已开启' : '已关闭'}
            </button>
            <label className="text-[12px] text-[var(--wf-secondary)]">深色从
              <input type="number" min={0} max={23} value={prefs.darkStart} aria-label="深色开始小时"
                disabled={!prefs.themeByTime}
                className={`${inputCls} !w-[64px] !h-8 mx-1.5 inline-block disabled:opacity-40`}
                onChange={(e) => patchPrefs({ darkStart: Math.min(23, Math.max(0, Number(e.target.value) || 0)) })} />点
            </label>
            <label className="text-[12px] text-[var(--wf-secondary)]">到
              <input type="number" min={0} max={23} value={prefs.darkEnd} aria-label="深色结束小时"
                disabled={!prefs.themeByTime}
                className={`${inputCls} !w-[64px] !h-8 mx-1.5 inline-block disabled:opacity-40`}
                onChange={(e) => patchPrefs({ darkEnd: Math.min(23, Math.max(0, Number(e.target.value) || 0)) })} />点
            </label>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-[130px] text-[13px] text-[var(--wf-ink)]">界面字号（精细）</span>
            <input type="range" min={0.85} max={1.3} step={0.05} value={settings.uiFontScale ?? 1}
              aria-label="界面字号" className="w-[220px] accent-[var(--wf-accent)]"
              onChange={(e) => onUpdateSettings({ uiFontScale: clampFontScale(Number(e.target.value)) })} />
            <span className="text-[13px] tabular-nums text-[var(--wf-ink)]">
              {Math.round((settings.uiFontScale ?? 1) * 100)}%
            </span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-[130px] text-[13px] text-[var(--wf-ink)]">新消息提示音</span>
            {(Object.keys(SOUND_THEMES) as SoundTheme[]).map((key) => (
              <button key={key} type="button" aria-pressed={prefs.soundTheme === key} className={prefs.soundTheme === key ? primaryCls : btnCls}
                onClick={() => { patchPrefs({ soundTheme: key }); playSoundTheme(key); }}>
                {SOUND_THEMES[key].label}
              </button>
            ))}
            <span className={hintCls}>需在设置中开启新消息提示音后生效，点选即试听</span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-[130px] text-[13px] text-[var(--wf-ink)]">头像框</span>
            {(Object.keys(AVATAR_FRAMES) as AvatarFrame[]).map((key) => (
              <button key={key} type="button" aria-pressed={prefs.avatarFrame === key} className={prefs.avatarFrame === key ? primaryCls : btnCls}
                onClick={() => patchPrefs({ avatarFrame: key })}>
                {AVATAR_FRAMES[key].label}
              </button>
            ))}
          </div>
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
  const [recentFiles, setRecentFiles] = useState(loadRecentFiles);
  const [shortcutQuery, setShortcutQuery] = useState('');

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
    for (const d of PLATFORM_REGISTRY) {
      if (d.id === 'custom') continue;
      try { hosts.add(new URL(d.homeUrl).hostname); } catch { /* skip */ }
    }
    const results = await window.museDesk.pingHosts([...hosts]);
    setPingResults(results.sort((a, b) => Number(b.ok) - Number(a.ok) || (a.latencyMs ?? 0) - (b.latencyMs ?? 0)));
    setPinging(false);
    say(`网络诊断完成：${results.filter((r) => r.ok).length}/${results.length} 个平台可达`);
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
          <span className={hintCls}>逐个探测账号与各 AI 平台主机的 HTTPS 可达性与延迟</span>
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
        <div className="flex items-center gap-2">
          <h3 className={sectionTitle}>最近文件</h3>
          <span className={hintCls}>本应用导出的对话 / 截图 / 卡片 / 统计等</span>
          <span className="flex-1" />
          {recentFiles.length > 0 && (
            <button type="button" className={btnCls} onClick={() => {
              localStorage.removeItem('aipro18:recentFiles');
              setRecentFiles([]);
            }}>清空记录</button>
          )}
        </div>
        <div className="mt-2.5 space-y-1.5">
          {recentFiles.length === 0 && <p className={hintCls}>暂无导出文件。</p>}
          {recentFiles.map((f) => (
            <div key={f.path} className="flex items-center gap-2.5 rounded-md border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3 py-2 text-[12px]">
              <FileText className="w-4 h-4 shrink-0 text-[var(--wf-tertiary)]" />
              <span className="flex-1 min-w-0">
                <span className="block truncate text-[var(--wf-ink)]">{f.name}</span>
                <span className="block truncate text-[11px] text-[var(--wf-tertiary)]">{f.kind} · {new Date(f.at).toLocaleString('zh-CN')}</span>
              </span>
              <button type="button" className={btnCls} onClick={() => window.museDesk.openDownloadFile(f.path)}>打开</button>
              <button type="button" className={btnCls} onClick={() => window.museDesk.showDownloadInFolder(f.path)}>所在文件夹</button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className={sectionTitle}><Globe className="inline w-4 h-4 mr-1" style={{ color: 'var(--wf-accent)' }} />更新日志</h3>
        <div className="mt-2.5 space-y-3">
          {CHANGELOG_180.map((entry) => (
            <div key={entry.version} className="rounded-xl border border-[var(--wf-hairline)] bg-[var(--wf-list)] px-3.5 py-3">
              <p className="text-[14px] font-medium text-[var(--wf-ink)]">
                v{entry.version}{entry.version === appVersion ? <span className="ml-2 text-[11px] text-[var(--wf-accent)]">当前版本</span> : null}
              </p>
              <ul className="mt-1.5 list-disc pl-5 space-y-1">
                {entry.items.map((item) => (
                  <li key={item} className="text-[12px] leading-relaxed text-[var(--wf-secondary)]">{item}</li>
                ))}
              </ul>
            </div>
          ))}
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
        <label className="mt-2.5 flex items-center gap-2 h-9 px-3 rounded-md bg-[var(--wf-well)]/70">
          <Search className="w-4 h-4 text-[var(--wf-tertiary)]" />
          <input value={shortcutQuery} onChange={(e) => setShortcutQuery(e.target.value)} placeholder="搜索快捷键"
            className="flex-1 bg-transparent text-[13px] outline-none select-text" aria-label="搜索快捷键" />
        </label>
        <div className="mt-2 space-y-1">
          {SHORTCUTS.filter((s) => !shortcutQuery.trim() ||
            s.keys.toLowerCase().includes(shortcutQuery.toLowerCase()) || s.action.includes(shortcutQuery))
            .map((s) => (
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
    { title: '发现页工具箱', body: '「发现」里有提示词库、收藏夹、对话导出、账号标签/批量操作、健康看板、网络诊断等工具；群聊编排可让多个账号并行或接力回答同一问题。' },
    { title: '快捷键提速', body: 'Ctrl/Cmd+K 打开命令面板搜一切，Ctrl+1…9 切账号，Ctrl+\\ 双账号分屏，Alt+Shift+M 全局显示/隐藏窗口。' },
    { title: '数据都在本机', body: '账号、笔记、收藏与统计只存本机；可在设置里加密导出配置，或开启工具箱里的自动备份。祝使用愉快！' },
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
