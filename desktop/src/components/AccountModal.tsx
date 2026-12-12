import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  ImagePlus,
  Pin,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ACCENT_LIST, URL_PRESETS } from '../constants';
import { EDITORIAL_SWATCHES } from '../theme/tokens';
import { accountPlatform, PLATFORM_HOME_URL, PLATFORM_LABEL, PLATFORM_REGISTRY } from '../types';
import type { AccentColorKey, Account, AccountDraft, AccountPlatform, ProxyTestResult } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';
import { PlatformIcon } from './PlatformIcon';
import { useModalA11y } from '../lib/useModalA11y';

interface AccountModalProps {
  open: boolean;
  editingAccount: Account | null;
  defaultUrl: string;
  nextIndex: number;
  onClose: () => void;
  onSave: (draft: AccountDraft, editingId?: string) => Promise<Account | undefined>;
}

function resizeImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('无法解析图片'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 96;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 不可用'));
          return;
        }
        const scale = Math.max(96 / img.width, 96 / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (96 - w) / 2, (96 - h) / 2, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  editingAccount,
  defaultUrl,
  nextIndex,
  onClose,
  onSave,
}) => {
  const [platform, setPlatform] = useState<AccountPlatform>('muse');
  const [platformQuery, setPlatformQuery] = useState('');
  const [cookieHeader, setCookieHeader] = useState('');
  const [cookieFeedback, setCookieFeedback] = useState('');
  const [name, setName] = useState('');
  const [url, setUrl] = useState(defaultUrl);
  const [color, setColor] = useState<AccentColorKey>('sage');
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(undefined);
  const [customName, setCustomName] = useState(false);
  const [customAvatar, setCustomAvatar] = useState(false);
  const [note, setNote] = useState('');
  const [proxyUrl, setProxyUrl] = useState('');
  const [pinned, setPinned] = useState(false);
  const [syncLoginState, setSyncLoginState] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingProxy, setTestingProxy] = useState(false);
  const [proxyResult, setProxyResult] = useState<ProxyTestResult | null>(null);
  const [formError, setFormError] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setProxyResult(null);
    setPlatformQuery('');
    setFormError('');
    setCookieHeader('');
    setCookieFeedback('');
    if (editingAccount) {
      setPlatform(accountPlatform(editingAccount));
      setName(editingAccount.name);
      setUrl(editingAccount.url);
      setColor(editingAccount.color);
      setAvatarUrl(editingAccount.avatarUrl);
      setCustomName(Boolean(editingAccount.customName));
      setCustomAvatar(Boolean(editingAccount.customAvatar));
      setNote(editingAccount.note);
      setProxyUrl(editingAccount.proxyUrl);
      setPinned(editingAccount.pinned);
      setSyncLoginState(Boolean(editingAccount.syncLoginState));
    } else {
      setPlatform('muse');
      const idx = Math.max(1, nextIndex);
      setName(`Muse ${idx}`);
      setUrl(defaultUrl || 'https://muse.ai');
      setColor(ACCENT_LIST[(idx - 1) % ACCENT_LIST.length]?.key ?? 'sage');
      setAvatarUrl(undefined);
      setCustomName(false);
      setCustomAvatar(false);
      setNote('');
      setProxyUrl('');
      setPinned(false);
      setSyncLoginState(false);
    }
  }, [open, editingAccount, defaultUrl, nextIndex]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file);
      setAvatarUrl(dataUrl);
      setCustomAvatar(true);
    } catch {
      setFormError('头像图片读取失败，请换一张 PNG/JPG 图片');
    }
  };

  const choosePlatform = (next: AccountPlatform) => {
    setPlatform(next);
    setUrl(next === 'custom' ? '' : PLATFORM_HOME_URL[next]);
    if (!editingAccount && /^(Muse|Hark|自定义)\s+\d+$/i.test(name.trim())) {
      setName(`${PLATFORM_LABEL[next]} ${Math.max(1, nextIndex)}`);
      setCustomName(false);
    }
  };

  const handleResetAutoSync = async () => {
    setCustomName(false);
    setCustomAvatar(false);
    setAvatarUrl(undefined);
    if (editingAccount) {
      const synced = await window.museDesk.syncAccountProfile(editingAccount.id, true);
      if (synced?.name) setName(synced.name);
      if (synced?.avatarUrl) setAvatarUrl(synced.avatarUrl);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim() || `${PLATFORM_LABEL[platform]} ${nextIndex}`;
    if (platform === 'custom' && !url.trim()) {
      setFormError('自定义站点请填写访问网址');
      return;
    }
    const isAutoPlaceholder = /^(Muse|Hark|自定义)\s+\d+$/i.test(finalName);
    setSaving(true);
    try {
      const saved = await onSave(
        {
          platform,
          name: finalName,
          url: url.trim() || PLATFORM_HOME_URL[platform],
          avatarText: finalName.slice(0, 1).toUpperCase(),
          avatarUrl,
          customName: editingAccount
            ? customName || finalName !== editingAccount.name
            : !isAutoPlaceholder,
          customAvatar,
          color,
          note: note.trim(),
          proxyUrl: proxyUrl.trim(),
          pinned,
          zoomFactor: editingAccount?.zoomFactor ?? 1,
          muted: editingAccount?.muted ?? false,
          cooldownUntil: editingAccount?.cooldownUntil ?? null,
          cooldownLabel: editingAccount?.cooldownLabel ?? '',
          syncLoginState,
          sessionLastSyncedAt: editingAccount?.sessionLastSyncedAt,
        },
        editingAccount?.id
      );
      if (cookieHeader.trim()) {
        const targetId = editingAccount?.id ?? saved?.id;
        if (!targetId) {
          setCookieFeedback('账号已保存，但未拿到账号 ID，Cookie 未导入');
          return;
        }
        const res = await window.museDesk.importAccountCookies(targetId, cookieHeader.trim());
        setCookieHeader('');
        if (!res.ok) {
          setCookieFeedback(res.error || 'Cookie 导入失败');
          return;
        }
        if (res.skipped && res.skipped > 0) {
          setCookieFeedback(
            `已导入 ${res.count ?? 0} 条 Cookie；另有 ${res.skipped} 条域名不属于该平台，已跳过。确认无误后关闭即可。`
          );
          return;
        }
      }
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? `保存失败：${err.message}` : '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--wf-scrim)] backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={editingAccount ? '编辑朋友' : '添加朋友'} tabIndex={-1} className="w-full max-w-[520px] rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden wf-modal-pop">
        <div className="px-7 py-5 border-b border-[var(--wf-hairline)] flex items-center justify-between">
          <div>
            <h2 className="text-[20px] text-[var(--wf-ink)]">
              {editingAccount ? `编辑朋友「${editingAccount.note?.trim() || editingAccount.name}」` : '添加朋友'}
            </h2>
            <p className="text-[13px] text-[var(--wf-secondary)] mt-1">
              选择 AI 平台后登录（国际/国内 20+）；每位朋友独立分区，Cookie 完全隔离、不串号
            </p>
          </div>
          <button
            type="button"
            onClick={onClose} aria-label="关闭"
            className="wf-press w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="px-7 py-6 space-y-4 max-h-[76vh] overflow-y-auto">
          <div>
            <label className="block text-[13px] font-medium text-[var(--wf-secondary)] mb-2">平台</label>
            <input type="text" value={platformQuery} onChange={(e) => setPlatformQuery(e.target.value)}
              placeholder="搜索平台（ChatGPT / 豆包 / Kimi…）" aria-label="搜索平台"
              className="w-full h-9 px-3 mb-2 rounded-[8px] bg-[var(--wf-well)] text-[13px] text-[var(--wf-ink)] outline-none select-text" />
            <div className="max-h-[220px] overflow-y-auto pr-1 space-y-2">
              {(['intl', 'cn', 'custom'] as const).map((region) => {
                const defs = PLATFORM_REGISTRY.filter((d) => d.region === region
                  && (d.label.toLowerCase().includes(platformQuery.toLowerCase())
                    || d.id.includes(platformQuery.toLowerCase())));
                if (defs.length === 0) return null;
                return (
                  <div key={region}>
                    <p className="text-[11px] text-[var(--wf-tertiary)] mb-1">
                      {region === 'intl' ? '国际 AI' : region === 'cn' ? '国内 AI' : '其他'}
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {defs.map((def) => (
                        <button key={def.id} type="button" onClick={() => choosePlatform(def.id)}
                          aria-pressed={platform === def.id}
                          className={`h-14 rounded-[12px] flex flex-col items-center justify-center gap-1 border transition-colors ${
                            platform === def.id
                              ? 'border-[var(--wf-primary)] bg-[var(--wf-well)]'
                              : 'border-[var(--wf-hairline)] hover:bg-[var(--wf-well)]/60'}`}>
                          <span className="w-6 h-6 rounded-[7px] text-white flex items-center justify-center"
                            style={{ backgroundColor: def.color }}>
                            <PlatformIcon platform={def.id} className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-[11px] text-[var(--wf-ink)] leading-none">{def.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            {PLATFORM_REGISTRY.every((d) => !d.label.toLowerCase().includes(platformQuery.toLowerCase()) && !d.id.includes(platformQuery.toLowerCase())) && (
              <p className="text-[13px] text-[var(--wf-secondary)] py-3 text-center">没有匹配的平台，换个关键词或选「自定义站点」。</p>
            )}
            {platform !== 'muse' && (
              <p className="text-[12px] text-[var(--wf-secondary)] mt-2 leading-relaxed">
                部分平台的 Google/Apple/微信扫码登录在内嵌窗口中可能被拦截，邮箱/手机号登录更可靠；也可粘贴 Cookie 登录。剧场、技能/MCP 同步仅支持 Muse，其他平台自动跳过。
              </p>
            )}
          </div>
          {/* Avatar preview + Name */}
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name}
                  className="w-14 h-14 rounded-[14px] object-cover border border-[var(--wf-hairline)] bg-[var(--wf-well)]"
                />
              ) : (
                <DefaultMuseAvatar color={color} size={56} className="rounded-[14px]" />
              )}
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                title="自定义上传形象图片" aria-label="自定义上传形象图片"
                className="wf-press absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-xs flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]"
              >
                <ImagePlus className="w-3 h-3" />
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => void handleAvatarUpload(e)}
                className="hidden"
              />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[13px] font-medium text-[var(--wf-secondary)]">
                  {platform === 'muse' ? 'Muse 名称（留默认则登录后自动同步）' : '账号名称'}
                </label>
                {editingAccount && platform !== 'custom' && !(customName || customAvatar) && (
                  <button
                    type="button"
                    title="登录后自动获取一次；点此手动刷新（自定义名称/头像不会被覆盖）"
                    onClick={async () => {
                      const synced = await window.museDesk.syncAccountProfile(editingAccount.id);
                      if (synced?.name) setName(synced.name);
                      if (synced?.avatarUrl) setAvatarUrl(synced.avatarUrl);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--wf-accent)] hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    刷新头像与名称
                  </button>
                )}
                {editingAccount && (customName || customAvatar) && (
                  <button
                    type="button"
                    onClick={() => void handleResetAutoSync()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--wf-accent)] hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    恢复自动同步
                  </button>
                )}
              </div>
              <input
                type="text" aria-label="账号名称"
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setCustomName(true);
                }}
                placeholder={`${PLATFORM_LABEL[platform]} ${nextIndex}`}
                className="w-full h-10 px-3.5 rounded-[12px] bg-[var(--wf-well)] border border-transparent focus:border-[var(--wf-accent)] focus:bg-[var(--wf-page)] text-[14px] text-[var(--wf-ink)] outline-none select-text transition-colors duration-150 ease-out"
              />
            </div>
          </div>

          {/* URL & Presets */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[13px] font-medium text-[var(--wf-secondary)]">
                访问网址
              </label>
              <div className="flex items-center gap-1">
                {URL_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => { setPlatform(preset.platform); setUrl(preset.url); }}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
                      url === preset.url
                        ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]'
                        : 'bg-[var(--wf-chip)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text" aria-label="访问网址"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={platform === 'custom' ? 'https://你的站点地址' : PLATFORM_HOME_URL[platform]}
              className="w-full h-10 px-3.5 rounded-[12px] bg-[var(--wf-well)] border border-transparent focus:border-[var(--wf-accent)] focus:bg-[var(--wf-page)] text-[14px] text-[var(--wf-ink)] outline-none select-text transition-colors duration-150 ease-out"
            />
          </div>

          {/* Flat Editorial Swatch Palette */}
          <div>
            <label className="block text-[13px] font-medium text-[var(--wf-secondary)] mb-2">
              底色徽标（未同步形象时使用）
            </label>
            <div className="flex items-center gap-2">
              {ACCENT_LIST.map((item) => {
                const selected = item.key === color;
                const swatch = EDITORIAL_SWATCHES[item.key];
                return (
                  <button
                    key={item.key}
                    type="button" aria-label={`底色 ${item.label}`} aria-pressed={selected}
                    title={item.label}
                    onClick={() => setColor(item.key)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform ${
                      selected
                        ? 'scale-110 ring-2 ring-offset-2 ring-[var(--wf-ink)]/35'
                        : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch.backdrop }}
                  >
                    {selected && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note & Optional Proxy */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-[var(--wf-secondary)] mb-2">
                备注名（可选，填了就显示这个名字）
              </label>
              <input
                type="text" aria-label="备注"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例如：工作号 / 个人号"
                className="w-full h-10 px-3.5 rounded-[12px] bg-[var(--wf-well)] border border-transparent focus:border-[var(--wf-accent)] focus:bg-[var(--wf-page)] text-[14px] text-[var(--wf-ink)] outline-none select-text transition-colors duration-150 ease-out"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[13px] font-medium text-[var(--wf-secondary)]">
                  独立代理（可选）
                </label>
                <button
                  type="button"
                  disabled={testingProxy}
                  onClick={async () => {
                    setTestingProxy(true);
                    try {
                      const res = await window.museDesk.testProxy(proxyUrl);
                      setProxyResult(res);
                    } finally {
                      setTestingProxy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--wf-accent)] hover:underline disabled:opacity-50"
                >
                  <Activity className="w-3 h-3" />
                  {testingProxy ? '测速中…' : '测速'}
                </button>
              </div>
              <input
                type="text" aria-label="独立代理"
                value={proxyUrl}
                onChange={(e) => {
                  setProxyUrl(e.target.value);
                  setProxyResult(null);
                }}
                placeholder="http://127.0.0.1:7890"
                className="w-full h-10 px-3.5 rounded-[12px] bg-[var(--wf-well)] border border-transparent focus:border-[var(--wf-accent)] focus:bg-[var(--wf-page)] text-[14px] text-[var(--wf-ink)] outline-none select-text transition-colors duration-150 ease-out"
              />
              {proxyResult && (
                <p
                  className={`text-[11px] mt-1 ${
                    proxyResult.ok ? 'text-[var(--wf-accent)]' : 'text-[var(--wf-flag)]'
                  }`}
                >
                  {proxyResult.ok
                    ? `可用 ${proxyResult.latencyMs}ms${proxyResult.region ? ` · ${proxyResult.region}` : ''}${proxyResult.ip ? ` (${proxyResult.ip})` : ''}`
                    : `不可用：${proxyResult.error || '连接失败'}`}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-[var(--wf-secondary)] mb-2">
              Cookie 登录（可选，支持请求头 / cookies.txt / JSON，绕过内嵌登录拦截）
            </label>
            <textarea aria-label="Cookie 登录"
              value={cookieHeader}
              onChange={(e) => setCookieHeader(e.target.value)}
              rows={2}
              autoComplete="off"
              spellCheck={false}
              placeholder="粘贴 Cookie 请求头 / Netscape cookies.txt / JSON 数组（自动按平台域名过滤；仅写入该账号隔离分区，不保存到配置、不导出）"
              className="w-full px-3.5 py-2.5 rounded-[12px] bg-[var(--wf-well)] border border-transparent focus:border-[var(--wf-accent)] text-[13px] text-[var(--wf-ink)] outline-none select-text resize-y"
            />
            <p className="text-[11px] text-[var(--wf-flag)] mt-1">
              Cookie 等同登录凭证：只从你自己的浏览器复制，不要分享给任何人。
            </p>
            {cookieFeedback && <p role="status" className={`text-[11px] mt-1 ${cookieFeedback.startsWith('已导入') ? 'text-[var(--wf-secondary)]' : 'text-[var(--wf-flag)]'}`}>{cookieFeedback}</p>}
          </div>

          {/* Pin toggle */}
          <label className="flex items-center justify-between py-3 border-t border-[var(--wf-hairline)] cursor-pointer">
            <div className="flex items-center gap-2">
              <Pin className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />
              <div>
                <div className="text-[14px] font-medium text-[var(--wf-ink)]">
                  置顶防休眠
                </div>
                <div className="text-[12px] text-[var(--wf-tertiary)]">
                  开启后不参与自动或一键后台休眠，保持随时在线
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="w-4 h-4 accent-[var(--wf-accent)]"
            />
          </label>

          {/* Login-state sync opt-in */}
          <label className="flex items-center justify-between py-3 border-t border-[var(--wf-hairline)] cursor-pointer">
            <div className="pr-4">
              <div className="text-[14px] font-medium text-[var(--wf-ink)]">
                同步登录状态
              </div>
              <div className="text-[12px] text-[var(--wf-tertiary)] leading-relaxed">
                开启后，该账号的 Cookie 随加密 NAS 同步到其他设备，免重新登录。
                Cookie 等同密码：同步文件已加密，但同步密码勿泄露、NAS 勿映射公网。
                {editingAccount?.sessionLastSyncedAt
                  ? `上次同步：${new Date(editingAccount.sessionLastSyncedAt).toLocaleString('zh-CN')}。`
                  : ''}
              </div>
            </div>
            <input
              type="checkbox"
              checked={syncLoginState}
              onChange={(e) => setSyncLoginState(e.target.checked)}
              className="w-4 h-4 shrink-0 accent-[var(--wf-accent)]"
            />
          </label>

          {formError && <p role="alert" className="text-[12px] text-[var(--wf-flag)]">{formError}</p>}
          <div className="pt-4 border-t border-[var(--wf-hairline)] flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--wf-tertiary)]">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
              独立沙盒分区，绝不串号
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="wf-press h-10 px-5 rounded-full text-[13px] font-medium text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="wf-press h-10 px-5 rounded-full text-[13px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] disabled:opacity-60"
              >
                {saving ? '保存中…' : editingAccount ? '保存修改' : '添加并登录'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
