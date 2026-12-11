import React, { useEffect, useState } from 'react';
import {
  Blocks,
  Check,
  Download,
  FileText,
  Pencil,
  Plug,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { accountPlatform } from '../types';
import type {
  Account,
  SharedExtension,
  SharedExtensionDraft,
} from '../types';

interface ExtensionsModalProps {
  open: boolean;
  accounts: Account[];
  activeAccountId: string | null;
  extensions: SharedExtension[];
  onClose: () => void;
  onSelectAccount: (accountId: string) => void;
}

type FilterKind = 'all' | 'mcp' | 'skill';

export const ExtensionsModal: React.FC<ExtensionsModalProps> = ({
  open,
  accounts,
  activeAccountId,
  extensions,
  onClose,
  onSelectAccount,
}) => {
  const museAccounts = accounts.filter((a) => accountPlatform(a) === 'muse');
  const [auditAccountId, setAuditAccountId] = useState<string>(
    museAccounts.find((a) => a.id === activeAccountId)?.id || museAccounts[0]?.id || ''
  );
  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [statusText, setStatusText] = useState('');
  const [busy, setBusy] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<'skill' | 'mcp'>('mcp');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpTransport, setMcpTransport] = useState<
    'streamable-http' | 'sse' | 'stdio'
  >('streamable-http');
  const [mcpAuth, setMcpAuth] = useState<'oauth' | 'api-key' | 'none'>('oauth');
  const [mcpCommand, setMcpCommand] = useState('');
  const [skillContent, setSkillContent] = useState('');
  const [installedIds, setInstalledIds] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setAuditAccountId((prev) =>
        prev && museAccounts.some((a) => a.id === prev)
          ? prev
          : museAccounts.find((a) => a.id === activeAccountId)?.id || museAccounts[0]?.id || ''
      );
      setStatusText('');
    }
  }, [open, activeAccountId, accounts]); // museAccounts derived from accounts

  if (!open) return null;

  const resetForm = () => {
    setEditingId(null);
    setKind('mcp');
    setName('');
    setDescription('');
    setMcpUrl('');
    setMcpTransport('streamable-http');
    setMcpAuth('oauth');
    setMcpCommand('');
    setSkillContent('');
    setInstalledIds(auditAccountId ? [auditAccountId] : []);
  };

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (ext: SharedExtension) => {
    setEditingId(ext.id);
    setKind(ext.kind);
    setName(ext.name);
    setDescription(ext.description);
    setMcpUrl(ext.mcpUrl ?? '');
    setMcpTransport(
      ext.mcpTransport ?? (ext.mcpUrl ? 'streamable-http' : 'stdio')
    );
    setMcpAuth(ext.mcpAuth ?? 'oauth');
    setMcpCommand(ext.mcpCommand ?? '');
    setSkillContent(ext.skillContent ?? '');
    setInstalledIds([...ext.installedAccountIds]);
    setFormOpen(true);
  };

  const handleAuditSend = async () => {
    if (!auditAccountId || busy) return;
    setBusy(true);
    try {
      const ok = await window.museDesk.auditAccountExtensions(auditAccountId);
      const acctName = accounts.find((a) => a.id === auditAccountId)?.name ?? '该账号';
      setStatusText(
        ok
          ? `已向「${acctName}」发送盘点指令，等它回复完整 JSON 后点右侧「② 读取回复并导入」`
          : `未能向「${acctName}」发送盘点指令，请先打开对话页面并确认输入框可用`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleImportReply = async () => {
    if (!auditAccountId || busy) return;
    setBusy(true);
    try {
      const res = await window.museDesk.importExtensionsFromReply(auditAccountId);
      if (res.ok) {
        setStatusText(`已从回复中解析并导入 ${res.imported} 项技能 / MCP 到共享库`);
      } else {
        setStatusText(res.error || '导入失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setStatusText('请填写 Skill 或 MCP 名称');
      return;
    }
    if (kind === 'mcp' && mcpTransport !== 'stdio' && !mcpUrl.trim()) {
      setStatusText('远程 MCP 请填写服务 URL（本地 VM 工具请切换为 stdio）');
      return;
    }

    const draft: SharedExtensionDraft = {
      kind,
      name: trimmedName,
      description: description.trim(),
      mcpUrl:
        kind === 'mcp' && mcpTransport !== 'stdio' && mcpUrl.trim()
          ? mcpUrl.trim()
          : undefined,
      mcpTransport: kind === 'mcp' ? mcpTransport : undefined,
      mcpAuth: kind === 'mcp' ? mcpAuth : undefined,
      mcpCommand:
        kind === 'mcp' && mcpCommand.trim() ? mcpCommand.trim() : undefined,
      skillContent: kind === 'skill' ? skillContent.trim() : undefined,
      installedAccountIds: installedIds,
      sourceAccountId: auditAccountId || installedIds[0],
    };

    if (editingId) {
      await window.museDesk.updateExtension(editingId, draft);
      setStatusText(`已更新「${trimmedName}」`);
    } else {
      await window.museDesk.addExtension(draft);
      setStatusText(`已收录「${trimmedName}」到共享库`);
    }
    setFormOpen(false);
    resetForm();
  };

  const handleSyncToAccount = async (ext: SharedExtension, acct: Account) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await window.museDesk.syncExtensionToAccount(ext.id, acct.id);
      if (res.ok) {
        setStatusText(
          ext.kind === 'mcp'
            ? `已向「${acct.name}」发送 MCP 连接指令，切过去确认/授权即可使用`
            : `已向「${acct.name}」发送 Skill 安装规则，等待它确认保存即可`
        );
      } else {
        setStatusText(res.error || '同步发送失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSyncAllToAccount = async (acct: Account) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await window.museDesk.syncAllExtensionsToAccount(
        acct.id,
        filterKind
      );
      if (res.ok) {
        setStatusText(
          `已将 ${res.count} 项 Skill / MCP 一键发送给「${acct.name}」，切过去确认/授权即可`
        );
      } else {
        setStatusText(res.error || '一键批量同步失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSkillFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text) {
        setSkillContent(text);
        if (!name.trim()) {
          setName(file.name.replace(/\.(md|txt)$/i, ''));
        }
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const filtered = extensions.filter(
    (item) => filterKind === 'all' || item.kind === filterKind
  );
  const mcpCount = extensions.filter((e) => e.kind === 'mcp').length;
  const skillCount = extensions.filter((e) => e.kind === 'skill').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[680px] max-h-[86vh] flex flex-col rounded-[22px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--wf-hairline)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[var(--wf-accent-soft)] flex items-center justify-center">
              <Blocks className="w-4 h-4 text-[var(--wf-accent)]" />
            </div>
            <div>
              <h2 className="font-editorial text-[19px] text-[var(--wf-ink)]">
                技能 &amp; MCP <em className="italic text-[var(--wf-accent)]">共享中心</em>
              </h2>
              <p className="text-[11.5px] text-[var(--wf-secondary)]">
                集中查看与备份自定义 Skill / MCP Connector（已收录 {mcpCount} 个 MCP · {skillCount} 个 Skill），一键同步到其他 Muse 账号
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="wf-press w-8 h-8 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Audit & Action Bar */}
        <div className="px-5 py-3 bg-[var(--wf-well)]/55 border-b border-[var(--wf-hairline)] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <select
                value={auditAccountId}
                onChange={(e) => setAuditAccountId(e.target.value)}
                className="h-7.5 px-2.5 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
              >
                {museAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={busy || !auditAccountId}
                onClick={() => void handleAuditSend()}
                className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)] inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Send className="w-3 h-3" />
                ① 让该 Muse 盘点已装列表
              </button>

              <button
                type="button"
                disabled={busy || !auditAccountId}
                onClick={() => void handleImportReply()}
                className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Download className="w-3 h-3 text-[var(--wf-accent)]" />
                ② 读取回复并导入
              </button>
            </div>

            <button
              type="button"
              onClick={() => (formOpen ? setFormOpen(false) : openCreateForm())}
              className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:bg-[var(--wf-well)] text-[var(--wf-ink)] inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
              {formOpen ? '收起表单' : '手动添加'}
            </button>
          </div>

          {museAccounts.length === 0 && (
            <div className="text-[11.5px] text-[var(--wf-flag)] font-medium">
              技能/MCP 共享仅支持 Muse 账号；当前没有 Muse 账号，Hark/自定义账号不会被同步。
            </div>
          )}
          {statusText && (
            <div className="text-[11.5px] text-[var(--wf-accent)] font-medium">
              {statusText}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {formOpen && (
            <form
              onSubmit={(e) => void handleSaveForm(e)}
              className="p-4 rounded-2xl bg-[var(--wf-well)]/75 border border-[var(--wf-hairline)] space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 rounded-full bg-[var(--wf-page)] p-0.5 border border-[var(--wf-hairline)]">
                  <button
                    type="button"
                    onClick={() => setKind('mcp')}
                    className={`px-3 py-1 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 ${
                      kind === 'mcp'
                        ? 'bg-[var(--wf-accent)] text-[var(--wf-page)]'
                        : 'text-[var(--wf-secondary)]'
                    }`}
                  >
                    <Plug className="w-3 h-3" />
                    MCP / Connector
                  </button>
                  <button
                    type="button"
                    onClick={() => setKind('skill')}
                    className={`px-3 py-1 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 ${
                      kind === 'skill'
                        ? 'bg-[var(--wf-accent)] text-[var(--wf-page)]'
                        : 'text-[var(--wf-secondary)]'
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    Skill (SKILL.md)
                  </button>
                </div>

                <span className="text-[11px] text-[var(--wf-tertiary)]">
                  {editingId ? '编辑收录项' : '新增共享项'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={kind === 'mcp' ? 'MCP 名称（如 Notion MCP）' : 'Skill 名称（如 日报生成器）'}
                  className="h-8.5 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
                />
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="一句话用途说明（可选）"
                  className="h-8.5 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
                />
              </div>

              {kind === 'mcp' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {mcpTransport === 'stdio' ? (
                    <input
                      type="text"
                      value={mcpCommand}
                      onChange={(e) => setMcpCommand(e.target.value)}
                      placeholder="安装/启动命令（如 npx -y ...，可选）"
                      className="sm:col-span-1 h-8.5 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text"
                    />
                  ) : (
                    <input
                      type="text"
                      value={mcpUrl}
                      onChange={(e) => setMcpUrl(e.target.value)}
                      placeholder="远程 MCP URL (https://.../mcp)"
                      className="sm:col-span-1 h-8.5 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text"
                    />
                  )}
                  <select
                    value={mcpTransport}
                    onChange={(e) =>
                      setMcpTransport(
                        e.target.value as 'streamable-http' | 'sse' | 'stdio'
                      )
                    }
                    className="h-8.5 px-2.5 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
                  >
                    <option value="streamable-http">Streamable HTTP</option>
                    <option value="sse">SSE</option>
                    <option value="stdio">本地 / stdio (VM 内安装)</option>
                  </select>
                  <select
                    value={mcpAuth}
                    onChange={(e) =>
                      setMcpAuth(e.target.value as 'oauth' | 'api-key' | 'none')
                    }
                    className="h-8.5 px-2.5 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
                  >
                    <option value="oauth">OAuth 授权</option>
                    <option value="api-key">API Key</option>
                    <option value="none">无需认证</option>
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[var(--wf-secondary)]">
                      SKILL.md 内容 / 技能规则
                    </span>
                    <label className="wf-press cursor-pointer px-2.5 py-1 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[11px] text-[var(--wf-ink)] inline-flex items-center gap-1">
                      <Upload className="w-3 h-3 text-[var(--wf-accent)]" />
                      导入本地 .md 文件
                      <input
                        type="file"
                        accept=".md,.txt"
                        onChange={handleSkillFilePick}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <textarea
                    rows={4}
                    value={skillContent}
                    onChange={(e) => setSkillContent(e.target.value)}
                    placeholder="粘贴 SKILL.md 完整规则或提示词步骤…"
                    className="w-full p-2.5 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text resize-y"
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] text-[var(--wf-secondary)]">标记已装账号：</span>
                  {museAccounts.map((a) => {
                    const checked = installedIds.includes(a.id);
                    return (
                      <label
                        key={a.id}
                        className="inline-flex items-center gap-1 text-[11.5px] text-[var(--wf-ink)] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setInstalledIds((prev) =>
                              e.target.checked
                                ? [...prev, a.id]
                                : prev.filter((id) => id !== a.id)
                            )
                          }
                          className="w-3.5 h-3.5 accent-[var(--wf-accent)]"
                        />
                        {a.name}
                      </label>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      resetForm();
                    }}
                    className="h-7.5 px-3 rounded-full text-[11.5px] text-[var(--wf-secondary)] hover:bg-[var(--wf-page)]"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="wf-press h-7.5 px-4 rounded-full text-[11.5px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)]"
                  >
                    保存
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Filter pills */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 rounded-full bg-[var(--wf-well)] p-0.5">
              {(
                [
                  { id: 'all', label: `全部 (${extensions.length})` },
                  { id: 'mcp', label: `MCP (${mcpCount})` },
                  { id: 'skill', label: `Skill (${skillCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterKind(tab.id)}
                  className={`px-3 py-1 rounded-full text-[11.5px] transition-colors ${
                    filterKind === tab.id
                      ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-2xs'
                      : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filtered.length > 0 && museAccounts.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-[var(--wf-secondary)]">一键全量导入：</span>
                {museAccounts.map((acct) => {
                  const pendingCount = filtered.filter(
                    (e) => !e.installedAccountIds.includes(acct.id)
                  ).length;
                  return pendingCount > 0 ? (
                    <button
                      key={acct.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSyncAllToAccount(acct)}
                      className="wf-press h-7 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)] inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Send className="w-3 h-3" />
                      一键同步 ({pendingCount}项) → {acct.name}
                    </button>
                  ) : (
                    <span
                      key={acct.id}
                      className="h-7 px-2.5 rounded-full text-[11px] text-[var(--wf-tertiary)] bg-[var(--wf-well)] inline-flex items-center gap-1"
                    >
                      <Check className="w-3 h-3 text-[var(--wf-accent)]" />
                      {acct.name} 已同步
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="py-10 text-center space-y-2.5">
              <Sparkles className="w-8 h-8 mx-auto text-[var(--wf-tertiary)] opacity-60" />
              <p className="font-editorial text-[16px] text-[var(--wf-ink)]">
                暂无已收录的 Skill 或 MCP
              </p>
              <p className="text-[12px] text-[var(--wf-secondary)] max-w-md mx-auto leading-relaxed">
                在上方选好主账号，点击「① 让该 Muse 盘点已装列表」，等 Muse 输出清单后点「② 读取回复并导入」，或点右上角「手动添加」导入本地 `SKILL.md` / 远程 MCP。
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((ext) => (
                <div
                  key={ext.id}
                  className="p-3.5 rounded-2xl bg-[var(--wf-well)]/65 border border-[var(--wf-hairline)] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
                            ext.kind === 'mcp'
                              ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]'
                              : 'bg-[var(--wf-chip)] text-[var(--wf-ink)]'
                          }`}
                        >
                          {ext.kind === 'mcp' ? 'MCP' : 'Skill'}
                        </span>
                        <span className="font-editorial text-[15px] text-[var(--wf-ink)] truncate">
                          {ext.name}
                        </span>
                      </div>
                      {ext.description && (
                        <p className="text-[12px] text-[var(--wf-secondary)] leading-snug">
                          {ext.description}
                        </p>
                      )}
                      {ext.kind === 'mcp' && ext.mcpUrl && (
                        <p className="text-[11px] font-mono text-[var(--wf-tertiary)] truncate">
                          {ext.mcpUrl}
                        </p>
                      )}
                      {ext.kind === 'mcp' && !ext.mcpUrl && (
                        <p className="text-[11px] font-mono text-[var(--wf-tertiary)] truncate">
                          {ext.mcpCommand
                            ? `stdio · ${ext.mcpCommand}`
                            : '本地 / VM 内安装 MCP（按名称与说明同步安装）'}
                        </p>
                      )}
                      {ext.kind === 'skill' && ext.skillContent && (
                        <p className="text-[11px] text-[var(--wf-tertiary)] line-clamp-2">
                          {ext.skillContent}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForm(ext)}
                        title="编辑"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-page)]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void window.museDesk.deleteExtension(ext.id)}
                        title="删除记录"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-flag)] hover:bg-[var(--wf-page)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Per-account sync pills */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-[var(--wf-hairline)]/70">
                    {museAccounts.map((acct) => {
                      const hasInstalled = ext.installedAccountIds.includes(acct.id);
                      return hasInstalled ? (
                        <button
                          key={acct.id}
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectAccount(acct.id);
                          }}
                          title={`「${acct.name}」已配置，点击切到该账号`}
                          className="h-6.5 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-accent-soft)] text-[var(--wf-accent)] inline-flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" />
                          {acct.name}
                        </button>
                      ) : (
                        <button
                          key={acct.id}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSyncToAccount(ext, acct)}
                          title={`一键同步到「${acct.name}」`}
                          className="wf-press h-6.5 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
                        >
                          <Send className="w-2.5 h-2.5 text-[var(--wf-accent)]" />
                          同步到 {acct.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
