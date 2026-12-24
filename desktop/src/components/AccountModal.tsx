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
import { ACCOUNT_LANGUAGE_PRESETS, ACCENT_LIST, URL_PRESETS, USER_AGENT_PRESET_OPTIONS } from '../constants';
import { EDITORIAL_SWATCHES } from '../theme/tokens';
import {
  accountPlatform, isSocialPlatform, normalizeAccountLanguage,
  normalizeCustomUserAgent, PLATFORM_HOME_URL, PLATFORM_LABEL,
  PLATFORM_REGISTRY,
} from '../types';
import type { AccentColorKey, Account, AccountDraft, AccountPlatform, ProxyTestResult, UserAgentPreset } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';
import { PlatformIcon } from './PlatformIcon';
import { useModalA11y } from '../lib/useModalA11y';
import { isHeicMimeOrName } from '../lib/attachmentFiles';
import { steppedDownscaleSizes } from '../lib/avatarCutout';
import { COMMON_TIMEZONES, parseAccountTimezone } from '../lib/timezone';
import { normalizeProxyRules } from '../lib/proxyRules';

const PLACEHOLDER_NAME_RE = new RegExp(
  `^(${[...Object.values(PLATFORM_LABEL), '自定义']
    .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})\\s+\\d+$`,
  'i'
);

interface AccountModalProps {
  open: boolean;
  editingAccount: Account | null;
  defaultUrl: string;
  nextIndex: number;
  onClose: () => void;
  onSave: (draft: AccountDraft, editingId?: string) => Promise<Account | undefined>;
  /** Opened from the Google-block banner: scroll to + focus the
   *  Cookie import field so the guided import is one paste away. */
  focusCookie?: boolean;
}

const AVATAR_MAX_BYTES = 20 * 1024 * 1024;

function resizeImageFileToDataUrl(file: File): Promise<string> {
  // HEIC/HEIF (iPhone photos, upstream v0.9.5): accepted and decoded
  // by the browser where the platform supports it (macOS), then
  // re-encoded JPEG; unsupported platforms get a clear error instead
  // of a silent failure. Stepped halving downscale keeps it sharp.
  if (file.size > AVATAR_MAX_BYTES) {
    return Promise.reject(new Error('图片超过 20MB'));
  }
  const heic = isHeicMimeOrName(file.name, file.type);
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(heic
        ? '此设备无法解码 HEIC 图片，请先转成 JPG/PNG 再上传'
        : '无法解析图片'));
    };
    img.onload = () => {
      URL.revokeObjectURL(url);
      try {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        if (!side) throw new Error('无法解析图片');
        let src: CanvasImageSource = img;
        let sx = (img.naturalWidth - side) / 2;
        let sy = (img.naturalHeight - side) / 2;
        let srcSide = side;
        let canvas: HTMLCanvasElement | null = null;
        for (const stepSize of steppedDownscaleSizes(side, 96)) {
          canvas = document.createElement('canvas');
          canvas.width = stepSize;
          canvas.height = stepSize;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas 不可用');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(src, sx, sy, srcSide, srcSide, 0, 0, stepSize, stepSize);
          src = canvas; sx = 0; sy = 0; srcSide = stepSize;
        }
        if (!canvas) throw new Error('Canvas 不可用');
        const webp = canvas.toDataURL('image/webp', 0.92);
        resolve(webp.startsWith('data:image/webp')
          ? webp : canvas.toDataURL('image/jpeg', 0.9));
      } catch (err) {
        reject(err instanceof Error ? err : new Error('无法解析图片'));
      }
    };
    img.src = url;
  });
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  editingAccount,
  defaultUrl,
  nextIndex,
  onClose,
  onSave,
  focusCookie = false,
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
  const [proxyRelayUrl, setProxyRelayUrl] = useState('');
  const [proxySkipSystem, setProxySkipSystem] = useState(false);
  const [timezone, setTimezone] = useState('');
  const [uaPreset, setUaPreset] = useState<UserAgentPreset>('auto');
  const [customUa, setCustomUa] = useState('');
  const [language, setLanguage] = useState('');
  const [pinned, setPinned] = useState(false);
  const [syncLoginState, setSyncLoginState] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingProxy, setTestingProxy] = useState(false);
  const [proxyResult, setProxyResult] = useState<ProxyTestResult | null>(null);
  const [formError, setFormError] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const cookieInputRef = useRef<HTMLTextAreaElement>(null);
  // After a partial-success save (account created, cookie import
  // failed), re-submit must update that account, not create a twin.
  const savedIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!open || !focusCookie) return;
    const t = setTimeout(() => {
      cookieInputRef.current?.scrollIntoView({ block: 'center' });
      cookieInputRef.current?.focus();
    }, 60);
    return () => clearTimeout(t);
  }, [open, focusCookie]);

  useEffect(() => {
    if (!open) return;
    setProxyResult(null);
    setPlatformQuery('');
    setFormError('');
    setCookieHeader('');
    setCookieFeedback('');
    savedIdRef.current = undefined;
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
      setProxyRelayUrl(editingAccount.proxyRelayUrl ?? '');
      setProxySkipSystem(Boolean(editingAccount.proxySkipSystemProxy));
      setTimezone(editingAccount.timezone ?? '');
      setUaPreset(editingAccount.userAgentPreset ?? 'auto');
      setCustomUa(editingAccount.customUserAgent ?? '');
      setLanguage(editingAccount.language ?? '');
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
      setProxyRelayUrl('');
      setProxySkipSystem(false);
      setTimezone('');
      setUaPreset('auto');
      setCustomUa('');
      setLanguage('');
      setPinned(false);
      setSyncLoginState(false);
    }
  }, [open, editingAccount, defaultUrl, nextIndex]);

  const requestClose = () => { if (!saving) onClose(); };
  const dialogRef = useModalA11y<HTMLDivElement>(open, requestClose);

  if (!open) return null;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > AVATAR_MAX_BYTES
      || (!file.type.startsWith('image/')
        && !isHeicMimeOrName(file.name, file.type))) {
      setFormError('头像图片需为 20MB 以内的图片文件');
      return;
    }
    try {
      const dataUrl = await resizeImageFileToDataUrl(file);
      setAvatarUrl(dataUrl);
      setCustomAvatar(true);
    } catch (err) {
      setFormError(err instanceof Error
        ? err.message : '头像图片读取失败，请换一张 PNG/JPG 图片');
    }
  };

  const choosePlatform = (next: AccountPlatform) => {
    setPlatform(next);
    setUrl(next === 'custom' ? '' : PLATFORM_HOME_URL[next]);
    if (!editingAccount && PLACEHOLDER_NAME_RE.test(name.trim())) {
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
    if (proxyUrl.trim() && !normalizeProxyRules(proxyUrl)) {
      setFormError('代理地址格式不支持，请使用 http://host:port 或 socks5://host:port（可带 user:pass@）');
      return;
    }
    if (proxyRelayUrl.trim() && !proxyUrl.trim()) {
      setFormError('前置代理需配合独立代理（落地）使用，请先填独立代理');
      return;
    }
    if (proxyRelayUrl.trim() && !normalizeProxyRules(proxyRelayUrl)) {
      setFormError('前置代理格式不支持，请使用 http://host:port 或 socks5://host:port（vless/vmess/ss 等节点需先用本地客户端转成本地 socks/http）');
      return;
    }
    const parsedTimezone = timezone.trim()
      ? parseAccountTimezone(timezone) : null;
    if (timezone.trim() && !parsedTimezone) {
      setFormError('时区格式无效，请使用 IANA 时区名称（例如 America/New_York、Asia/Tokyo）');
      return;
    }
    const parsedLanguage = language.trim()
      ? normalizeAccountLanguage(language) : undefined;
    if (language.trim() && !parsedLanguage) {
      setFormError('语言格式无效，请使用语言标签列表（例如 en-US,en / ja-JP,ja）');
      return;
    }
    const parsedCustomUa = customUa.trim()
      ? normalizeCustomUserAgent(customUa) : undefined;
    if (customUa.trim() && !parsedCustomUa) {
      setFormError('自定义 UA 无效：需为 Mozilla/5.0 开头的完整桌面 UA，且不能含 Electron/AIPro 等内嵌标识');
      return;
    }
    const isAutoPlaceholder = PLACEHOLDER_NAME_RE.test(finalName);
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
          proxyRelayUrl: proxyRelayUrl.trim() || undefined,
          proxySkipSystemProxy: proxySkipSystem
            && !proxyRelayUrl.trim() ? true : undefined,
          timezone: parsedTimezone ?? undefined,
          userAgentPreset: uaPreset === 'auto' ? undefined : uaPreset,
          customUserAgent: parsedCustomUa,
          language: parsedLanguage,
          pinned,
          zoomFactor: editingAccount?.zoomFactor ?? 1,
          muted: editingAccount?.muted ?? false,
          cooldownUntil: editingAccount?.cooldownUntil ?? null,
          cooldownLabel: editingAccount?.cooldownLabel ?? '',
          syncLoginState,
          sessionLastSyncedAt: editingAccount?.sessionLastSyncedAt,
        },
        editingAccount?.id ?? savedIdRef.current
      );
      if (saved?.id) savedIdRef.current = saved.id;
      if (cookieHeader.trim()) {
        const targetId = editingAccount?.id ?? savedIdRef.current ?? saved?.id;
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
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={editingAccount ? '编辑朋友' : '添加朋友'} tabIndex={-1} className="w-full max-w-[560px] max-h-[92vh] flex flex-col rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden wf-modal-pop">
        <div className="px-7 pt-6 pb-5 border-b border-[var(--wf-hairline)] flex items-center justify-between">
          <div>
            <h2 className="wf-dialog-title">
              {editingAccount ? `编辑朋友「${editingAccount.note?.trim() || editingAccount.name}」` : '添加朋友'}
            </h2>
            <p className="wf-dialog-subtitle max-w-[440px]">
              选择平台后登录（国际/国内 AI + 社交）；每位朋友独立分区，Cookie 完全隔离、不串号
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose} disabled={saving} aria-label="关闭"
            className="wf-press w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="px-7 py-6 space-y-5 flex-1 min-h-0 overflow-y-auto wf-scroll">
          <div>
            <label className="wf-label" htmlFor="acct-platform-search">平台</label>
            <input id="acct-platform-search" type="text" value={platformQuery} onChange={(e) => setPlatformQuery(e.target.value)}
              placeholder="搜索平台（ChatGPT / 豆包 / Kimi…）" aria-label="搜索平台"
              className="wf-field mb-3" style={{height:36,fontSize:13}} />
            <div className="max-h-[220px] overflow-y-auto pr-1 space-y-2">
              {([
                { key: 'intl', label: '国际 AI', match: (d: typeof PLATFORM_REGISTRY[number]) => d.region === 'intl' && d.category === 'ai' },
                { key: 'cn', label: '国内 AI', match: (d: typeof PLATFORM_REGISTRY[number]) => d.region === 'cn' && d.category === 'ai' },
                { key: 'social', label: '社交', match: (d: typeof PLATFORM_REGISTRY[number]) => d.category === 'social' },
                { key: 'custom', label: '其他', match: (d: typeof PLATFORM_REGISTRY[number]) => d.category === 'custom' },
              ] as const).map((group) => {
                const defs = PLATFORM_REGISTRY.filter((d) => group.match(d)
                  && (d.label.toLowerCase().includes(platformQuery.toLowerCase())
                    || d.id.includes(platformQuery.toLowerCase())));
                if (defs.length === 0) return null;
                return (
                  <div key={group.key}>
                    <p className="text-[12px] font-medium text-[var(--wf-tertiary)] mb-1.5">
                      {group.label}
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {defs.map((def) => (
                        <button key={def.id} type="button" onClick={() => choosePlatform(def.id)}
                          aria-pressed={platform === def.id}
                          className={`wf-press h-14 rounded-[12px] flex flex-col items-center justify-center gap-1.5 border transition-colors ${
                            platform === def.id
                              ? 'border-[var(--wf-primary)] bg-[var(--wf-well)]'
                              : 'border-[var(--wf-hairline)] hover:bg-[var(--wf-well)]/60'}`}>
                          <span className="w-6 h-6 rounded-[7px] text-white flex items-center justify-center"
                            style={{ backgroundColor: def.color }}>
                            <PlatformIcon platform={def.id} className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-[12px] text-[var(--wf-ink)] leading-none">{def.label}</span>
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
            {platform === 'hark' ? (
              <p className="wf-helper mt-2.5">
                Hark 推荐两种登录：① 邮箱/密码（将优先打开 hark.com/login）；
                ② 从真实浏览器导入 Cookie——在 Chrome 打开 app.hark.com 登录后，
                用 Cookie 导出扩展（或开发者工具→网络→任一请求）复制 Cookie，
                粘贴到下方「Cookie 登录」。Google 登录在内嵌窗口中会被 Google
                拦截（「此浏览器或应用可能不安全」），不要反复尝试。
              </p>
            ) : isSocialPlatform(platform) ? (
              <p className="wf-helper mt-2.5">
                社交账号与 AI 账号一样独立分区隔离。WhatsApp / Telegram 为网页版（扫码配对登录）；
                TikTok / Instagram / Facebook / X 可先游客浏览，登录后使用完整功能。
                部分平台可能对内嵌窗口做验证拦截，邮箱/手机号登录更可靠，也可粘贴 Cookie 登录。
                社交账号不显示额度，名称/头像为手动设置。建议在下方指纹里把语言、时区与代理出口地区对齐。
              </p>
            ) : platform !== 'muse' && (
              <p className="wf-helper mt-2.5">
                部分平台的 Google/Apple/微信扫码登录在内嵌窗口中可能被拦截，邮箱/手机号登录更可靠；也可粘贴 Cookie 登录。剧场、技能/MCP 同步仅支持 Muse，其他平台自动跳过。
              </p>
            )}
          </div>
          {/* Avatar preview + Name */}
          <div className="flex items-start gap-4">
            <div className="relative shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name}
                  className="w-14 h-14 mt-[26px] rounded-[14px] object-cover border border-[var(--wf-hairline)] bg-[var(--wf-well)]"
                onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              ) : (
                <div className="mt-[26px]"><DefaultMuseAvatar color={color} size={56} className="rounded-[14px]" /></div>
              )}
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                title="自定义上传形象图片" aria-label="自定义上传形象图片"
                className="wf-press absolute bottom-[-4px] -right-1 w-6 h-6 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-xs flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]"
              >
                <ImagePlus className="w-3 h-3" />
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif,.heic,.heif"
                onChange={(e) => void handleAvatarUpload(e)}
                className="hidden"
              />
            </div>

            <div className="flex-1 min-w-0">
              <div className="wf-field-label-row">
                <label htmlFor="acct-name" title="留默认则登录后自动同步，可自定义">
                  {platform === 'muse' ? 'Muse 名称' : '账号名称'}
                  <span className="ml-2 text-[12px] font-normal text-[var(--wf-tertiary)]">{platform === 'muse' ? '留默认则登录后自动同步，可自定义' : '手动设置，可随时修改'}</span>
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
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--wf-accent)] hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    刷新头像与名称
                  </button>
                )}
                {editingAccount && (customName || customAvatar) && (
                  <button
                    type="button"
                    onClick={() => void handleResetAutoSync()}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--wf-accent)] hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    恢复自动同步
                  </button>
                )}
              </div>
              <input
                id="acct-name" type="text" aria-label="账号名称"
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setCustomName(true);
                }}
                placeholder={`${PLATFORM_LABEL[platform]} ${nextIndex}`}
                className="wf-field"
              />
            </div>
          </div>

          {/* URL & Presets */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 min-h-[24px] mb-1.5">
              <label htmlFor="acct-url" className="text-[13px] font-medium leading-5 text-[var(--wf-ink)] whitespace-nowrap">访问网址</label>
              <div className="flex items-center gap-1">
                {URL_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => { setPlatform(preset.platform); setUrl(preset.url); }}
                    className={`wf-press h-6 px-2.5 rounded-full text-[12px] font-medium transition-colors ${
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
              id="acct-url" type="text" aria-label="访问网址"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={platform === 'custom' ? 'https://你的站点地址' : PLATFORM_HOME_URL[platform]}
              className="wf-field"
            />
          </div>

          {/* Flat Editorial Swatch Palette */}
          <div>
            <label className="wf-label">底色徽标 <span className="ml-1 text-[12px] font-normal text-[var(--wf-tertiary)]">未同步形象时使用</span></label>
            <div className="flex flex-wrap items-center gap-2.5">
              {ACCENT_LIST.map((item) => {
                const selected = item.key === color;
                const swatch = EDITORIAL_SWATCHES[item.key];
                return (
                  <button
                    key={item.key}
                    type="button" aria-label={`底色 ${item.label}`} aria-pressed={selected}
                    title={item.label}
                    onClick={() => setColor(item.key)}
                    className={`wf-press w-8 h-8 rounded-full flex items-center justify-center transition-transform ${
                      selected
                        ? 'ring-2 ring-offset-2 ring-offset-[var(--wf-page)] ring-[var(--wf-accent)]'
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

          {/* Note & Optional Proxy: fixed-height single-line label rows on
              both sides, so the two inputs share one baseline in any theme
              or dialog width (hints truncate instead of wrapping). */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5 items-start">
            <div className="min-w-0">
              <label className="wf-label" htmlFor="acct-note" title="可选，填了优先显示；留空登录后自动填邮箱">备注名 <span className="ml-1 text-[12px] font-normal text-[var(--wf-tertiary)]">可选，留空自动填邮箱</span></label>
              <input
                id="acct-note" type="text" aria-label="备注"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="留空则登录后自动填邮箱"
                className="wf-field"
              />
            </div>

            <div className="min-w-0">
              <div className="wf-field-label-row">
                <label htmlFor="acct-proxy">独立代理 <span className="ml-1 text-[12px] font-normal text-[var(--wf-tertiary)]">可选</span></label>
                <button
                  type="button"
                  disabled={testingProxy}
                  onClick={async () => {
                    setTestingProxy(true);
                    try {
                      const res = await window.museDesk.testProxy(proxyUrl, proxyRelayUrl, proxySkipSystem);
                      setProxyResult(res);
                    } finally {
                      setTestingProxy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--wf-accent)] hover:underline disabled:opacity-50"
                >
                  <Activity className="w-3 h-3" />
                  {testingProxy ? '测速中…' : '测速'}
                </button>
              </div>
              <input
                id="acct-proxy" type="text" aria-label="独立代理"
                value={proxyUrl}
                onChange={(e) => {
                  setProxyUrl(e.target.value);
                  setProxyResult(null);
                }}
                placeholder="http://127.0.0.1:7890"
                className="wf-field"
              />
              {proxyResult && (
                <p
                  className={`text-[12px] leading-[18px] mt-1.5 ${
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5 items-start">
            <div className="min-w-0">
              <label className="wf-label" htmlFor="acct-proxy-relay">前置代理 <span className="ml-1 text-[12px] font-normal text-[var(--wf-tertiary)]">可选，先经它再连独立代理</span></label>
              <input
                id="acct-proxy-relay" type="text" aria-label="前置代理"
                value={proxyRelayUrl}
                onChange={(e) => {
                  setProxyRelayUrl(e.target.value);
                  if (e.target.value.trim()) setProxySkipSystem(false);
                  setProxyResult(null);
                }}
                placeholder="socks5://127.0.0.1:7890"
                className="wf-field"
              />
              <p className="wf-helper mt-1.5">链路：前置代理 → 独立代理（落地）→ 目标。仅 http/socks5；vless 等节点请先用本地客户端转成本地端口。前置不通会直接报错，不会直连。</p>
            </div>
            <div className="min-w-0">
              <label className="wf-label" htmlFor="acct-proxy-skip">直连落地代理</label>
              <label className="flex items-center gap-2 text-[13px] mt-2 cursor-pointer">
                <input
                  id="acct-proxy-skip" type="checkbox"
                  checked={proxySkipSystem}
                  disabled={Boolean(proxyRelayUrl.trim())}
                  onChange={(e) => {
                    setProxySkipSystem(e.target.checked);
                    setProxyResult(null);
                  }}
                />
                不经系统代理，直接连接独立代理
              </label>
              <p className="wf-helper mt-1.5">默认 socks5 落地会先经系统代理（如 Clash）转发；勾选后直连落地。与前置代理二选一。</p>
            </div>
          </div>

          <div className="min-w-0">
            <label className="wf-label" htmlFor="acct-timezone">账号时区 <span className="ml-1 text-[12px] font-normal text-[var(--wf-tertiary)]">可选，留空用系统时区；建议与代理出口地区一致</span></label>
            <input
              id="acct-timezone" type="text" aria-label="账号时区"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder="例如 America/New_York / Asia/Tokyo"
              list="acct-timezone-list"
              autoComplete="off" spellCheck={false}
              className="wf-field"
            />
            <datalist id="acct-timezone-list">
              {COMMON_TIMEZONES.map((tz) => <option key={tz} value={tz} />)}
            </datalist>
          </div>

          {/* Fingerprint: UA preset + language (+ custom UA override).
              Desktop presets only; Chrome version stays real. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5 items-start">
            <div className="min-w-0">
              <label className="wf-label" htmlFor="acct-ua-preset">浏览器指纹 UA <span className="ml-1 text-[12px] font-normal text-[var(--wf-tertiary)]">可选</span></label>
              <select
                id="acct-ua-preset" aria-label="浏览器指纹 UA"
                value={uaPreset}
                onChange={(e) => setUaPreset(e.target.value as UserAgentPreset)}
                className="wf-field"
              >
                {USER_AGENT_PRESET_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              <p className="wf-helper mt-1.5">
                {USER_AGENT_PRESET_OPTIONS.find((o) => o.value === uaPreset)?.hint}
                ；仅换系统段，Chrome 版本保持真实，避免与引擎不一致被风控识别。
              </p>
            </div>
            <div className="min-w-0">
              <label className="wf-label" htmlFor="acct-language">账号语言 <span className="ml-1 text-[12px] font-normal text-[var(--wf-tertiary)]">可选，留空简体中文</span></label>
              <input
                id="acct-language" type="text" aria-label="账号语言"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="例如 en-US,en"
                list="acct-language-list"
                autoComplete="off" spellCheck={false}
                className="wf-field"
              />
              <datalist id="acct-language-list">
                {ACCOUNT_LANGUAGE_PRESETS.map((l) => (
                  <option key={l.value} value={l.value} label={l.label} />
                ))}
              </datalist>
              <p className="wf-helper mt-1.5">建议与账号时区、代理出口地区一致，不一致本身就是指纹。</p>
            </div>
          </div>
          <div className="min-w-0">
            <label className="wf-label" htmlFor="acct-custom-ua">自定义 UA <span className="ml-1 text-[12px] font-normal text-[var(--wf-tertiary)]">可选，填了覆盖上方预设</span></label>
            <input
              id="acct-custom-ua" type="text" aria-label="自定义 UA"
              value={customUa}
              onChange={(e) => setCustomUa(e.target.value)}
              placeholder="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 …"
              autoComplete="off" spellCheck={false}
              className="wf-field font-mono" style={{fontSize:12.5}}
            />
          </div>

          <div>
            <label className="wf-label" htmlFor="acct-cookie">Cookie 登录 <span className="ml-1 text-[12px] font-normal text-[var(--wf-tertiary)]">可选 · 请求头 / cookies.txt / JSON</span></label>
            <p className="wf-helper mb-2">
              叠号同款全量导入（额度最准）：① 在 Chrome / Edge 登录该账号
              {platform === 'hark' ? '（app.hark.com）' : platform === 'muse' ? '（muse.ai）' : ''}；
              ② 装 Cookie-Editor 或 EditThisCookie 扩展，在该站点点扩展 →
              Export → JSON（全量含 HttpOnly、域名、路径、SameSite，不要只复制请求头）；
              ③ 粘贴到下方或选导出的 .json / cookies.txt 文件，保存即导入。
              仅写入该账号隔离分区，不保存到配置、不导出、不上传。
            </p>
            <label className="wf-press inline-flex items-center gap-1.5 h-8 px-3 mb-2 rounded-full border border-[var(--wf-hairline)] text-[12.5px] text-[var(--wf-ink)] cursor-pointer hover:bg-[var(--wf-well)]">
              选择 Cookie 文件（.json / .txt）
              <input type="file" accept=".json,.txt,application/json,text/plain" className="hidden"
                aria-label="选择 Cookie 文件"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  void f.text().then((t) => {
                    setCookieHeader(t);
                    setCookieFeedback(`已读取文件 ${f.name}，点保存导入`);
                  }).catch(() => setCookieFeedback('文件读取失败，请直接粘贴'));
                  e.target.value = '';
                }} />
            </label>
            <textarea id="acct-cookie" ref={cookieInputRef} aria-label="Cookie 登录"
              value={cookieHeader}
              onChange={(e) => setCookieHeader(e.target.value)}
              rows={2}
              autoComplete="off"
              spellCheck={false}
              placeholder="粘贴 Cookie 请求头 / Netscape cookies.txt / JSON 数组（自动按平台域名过滤）"
              className="wf-field font-mono" style={{fontSize:12.5,lineHeight:'19px'}}
            />
            <p className="text-[12px] leading-[18px] text-[var(--wf-flag)] mt-1.5">
              Cookie 等同登录凭证：只从你自己的浏览器复制，不要分享给任何人。
            </p>
            {cookieFeedback && <p role="status" className={`text-[12px] leading-[18px] mt-1.5 ${cookieFeedback.startsWith('已导入') ? 'text-[var(--wf-secondary)]' : 'text-[var(--wf-flag)]'}`}>{cookieFeedback}</p>}
          </div>

          {/* Pin toggle */}
          <label className="flex items-center justify-between gap-4 py-3.5 border-t border-[var(--wf-hairline)] cursor-pointer">
            <div className="flex items-center gap-2">
              <Pin className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />
              <div>
                <div className="text-[14px] font-medium text-[var(--wf-ink)]">
                  置顶防休眠
                </div>
                <div className="wf-helper mt-0.5">
                  开启后不参与自动或一键后台休眠，保持随时在线
                </div>
              </div>
            </div>
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="sr-only peer" aria-label="置顶防休眠" />
            <span className="wf-switch" data-on={pinned} aria-hidden="true" />
          </label>

          {/* Login-state sync opt-in */}
          <label className="flex items-center justify-between gap-4 py-3.5 border-t border-[var(--wf-hairline)] cursor-pointer">
            <div className="pr-4">
              <div className="text-[14px] font-medium text-[var(--wf-ink)]">
                同步登录状态
              </div>
              <div className="wf-helper mt-0.5">
                开启后，该账号的 Cookie 随加密 NAS 同步到其他设备，免重新登录。
                Cookie 等同密码：同步文件已加密，但同步密码勿泄露、NAS 勿映射公网。
                {editingAccount?.sessionLastSyncedAt
                  ? `上次同步：${new Date(editingAccount.sessionLastSyncedAt).toLocaleString('zh-CN')}。`
                  : ''}
              </div>
            </div>
            <input type="checkbox" checked={syncLoginState} onChange={(e) => setSyncLoginState(e.target.checked)} className="sr-only peer" aria-label="同步登录状态" />
            <span className="wf-switch" data-on={syncLoginState} aria-hidden="true" />
          </label>

          {formError && <p role="alert" className="text-[12px] text-[var(--wf-flag)]">{formError}</p>}
          <div className="sticky -bottom-6 -mx-7 px-7 py-4 bg-[var(--wf-page)] border-t border-[var(--wf-hairline)] flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--wf-tertiary)]">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
              独立沙盒分区，绝不串号
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={requestClose}
                disabled={saving}
                className="wf-press wf-btn-secondary disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="wf-press wf-btn-primary disabled:opacity-60"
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
