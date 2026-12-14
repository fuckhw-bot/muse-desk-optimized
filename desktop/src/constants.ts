import type { UserAgentPreset } from './types';

export { EDITORIAL_SWATCHES as ACCENT_PALETTES, SWATCH_LIST as ACCENT_LIST } from './theme/tokens';

export const URL_PRESETS = [
  { label: 'Muse AI', url: 'https://muse.ai', hint: 'muse.ai', platform: 'muse' as const },
  { label: 'Hark', url: 'https://hark.com', hint: 'hark.com', platform: 'hark' as const },
  { label: 'MuseAI 国内版', url: 'https://www.museai.cc', hint: 'museai.cc', platform: 'muse' as const },
  { label: 'MuseDAM', url: 'https://www.musedam.cc', hint: 'musedam.cc', platform: 'muse' as const },
];

/** Social （社交） account presets. Each account still gets its own
 *  isolated partition; these are just the canonical web entry points
 *  (WhatsApp/Telegram are the web clients, not the marketing sites).
 *  Kept apart from URL_PRESETS so the URL chip row stays short —
 *  render as their own 社交 section in the add-account UI. */
export const SOCIAL_URL_PRESETS = [
  { label: 'TikTok', url: 'https://www.tiktok.com', hint: 'tiktok.com', platform: 'tiktok' as const },
  { label: 'WhatsApp', url: 'https://web.whatsapp.com', hint: 'web.whatsapp.com', platform: 'whatsapp' as const },
  { label: 'Telegram', url: 'https://web.telegram.org', hint: 'web.telegram.org', platform: 'telegram' as const },
  { label: 'Instagram', url: 'https://www.instagram.com', hint: 'instagram.com', platform: 'instagram' as const },
  { label: 'Facebook', url: 'https://www.facebook.com', hint: 'facebook.com', platform: 'facebook' as const },
  { label: 'X', url: 'https://x.com', hint: 'x.com', platform: 'x' as const },
];

/** Per-account fingerprint UA choices (see UserAgentPreset in types.ts).
 *  Desktop only, on purpose: mobile UAs break WhatsApp Web and split
 *  from userAgentData/touch on the desktop engine. */
export const USER_AGENT_PRESET_OPTIONS: {
  value: UserAgentPreset;
  label: string;
  hint: string;
}[] = [
  { value: 'auto', label: '自动（本机）', hint: '使用本机系统与真实 Chrome 版本' },
  { value: 'windows-chrome', label: 'Windows Chrome', hint: 'Windows NT 10.0 · Chrome 版本保持真实' },
  { value: 'macos-chrome', label: 'macOS Chrome', hint: 'Macintosh · Chrome 版本保持真实' },
  { value: 'linux-chrome', label: 'Linux Chrome', hint: 'X11 Linux x86_64 · Chrome 版本保持真实' },
];

/** Per-account fingerprint language choices; free text also allowed
 *  (validated by normalizeAccountLanguage). Suggest matching the
 *  account's timezone/proxy region — mismatches are a fingerprint. */
export const ACCOUNT_LANGUAGE_PRESETS = [
  { label: '简体中文', value: 'zh-CN,zh,en-US,en' },
  { label: '繁體中文', value: 'zh-TW,zh,en-US,en' },
  { label: 'English (US)', value: 'en-US,en' },
  { label: 'English (UK)', value: 'en-GB,en' },
  { label: '日本語', value: 'ja-JP,ja,en-US,en' },
  { label: '한국어', value: 'ko-KR,ko,en-US,en' },
  { label: 'Español', value: 'es-ES,es,en-US,en' },
  { label: 'Português (BR)', value: 'pt-BR,pt,en-US,en' },
  { label: 'Français', value: 'fr-FR,fr,en-US,en' },
  { label: 'Deutsch', value: 'de-DE,de,en-US,en' },
];
