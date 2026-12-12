import type { AccentColorKey } from '../types';

/** Surface tokens — mirror src/index.css --wf-* exactly (WeChat neutrals,
 *  blue accent). Kept for non-CSS consumers; CSS variables are the source
 *  of truth at runtime. (Was a stale Warm Folio palette until 1.7.2.) */
export const WARM_FOLIO_TOKENS = {
  light: {
    canvas: '#EDEDED', page: '#FFFFFF', well: '#E7E7E7', hairline: '#E5E5E5',
    ink: '#111111', secondary: '#666666', tertiary: '#767676',
    accent: '#1677FF', accentHover: '#0F66E0', accentSoft: '#E3EEFF',
    barMuted: '#767676', chip: '#EDEDED', flag: '#D93A3E',
    dangerSolid: '#D93A3E', warning: '#9A5B13',
  },
  dark: {
    canvas: '#111111', page: '#191919', well: '#2C2C2C', hairline: '#262626',
    ink: '#EDEDED', secondary: '#A6A6A6', tertiary: '#8A8A8A',
    accent: '#4D9FFF', accentHover: '#6DB0FF', accentSoft: '#17345C',
    barMuted: '#8A8A8A', chip: '#2C2C2C', flag: '#FA5151',
    dangerSolid: '#D93A3E', warning: '#E0A458',
  },
} as const;

export interface EditorialSwatch {
  key: AccentColorKey;
  label: string;
  hex: string;
  backdrop: string;
  softBg: string;
}

// Flat editorial ink & backdrop tones from Warm Folio (zero decorative gradients)
export const EDITORIAL_SWATCHES: Record<AccentColorKey, EditorialSwatch> = {
  sage: {
    key: 'sage',
    label: '青苔绿',
    hex: '#1677FF',
    backdrop: '#537165',
    softBg: 'rgba(47, 93, 70, 0.14)',
  },
  iris: {
    key: 'iris',
    label: '深海青',
    hex: '#3A4FA0',
    backdrop: '#27407E',
    softBg: 'rgba(58, 79, 160, 0.14)',
  },
  amber: {
    key: 'amber',
    label: '赭石棕',
    hex: '#C8641E',
    backdrop: '#DC7C29',
    softBg: 'rgba(200, 100, 30, 0.14)',
  },
  rose: {
    key: 'rose',
    label: '胭脂红',
    hex: '#A8424A',
    backdrop: '#8E3E44',
    softBg: 'rgba(168, 66, 74, 0.14)',
  },
  sky: {
    key: 'sky',
    label: '霁青蓝',
    hex: '#386C82',
    backdrop: '#4C7C90',
    softBg: 'rgba(56, 108, 130, 0.14)',
  },
  plum: {
    key: 'plum',
    label: '暮桑紫',
    hex: '#6B4E71',
    backdrop: '#624868',
    softBg: 'rgba(107, 78, 113, 0.14)',
  },
  coral: {
    key: 'coral',
    label: '赤陶橘',
    hex: '#B85A42',
    backdrop: '#A6523C',
    softBg: 'rgba(184, 90, 66, 0.14)',
  },
  slate: {
    key: 'slate',
    label: '松烟灰',
    hex: '#5B656E',
    backdrop: '#555E66',
    softBg: 'rgba(91, 101, 110, 0.14)',
  },
};

export const SWATCH_LIST = Object.values(EDITORIAL_SWATCHES);

/** Spacing / type / radius scale (4pt grid) + WeChat-blended Warm Folio tokens. */
export const DESIGN_TOKENS = {
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 },
  type: { xs: 12, sm: 13, base: 14, lg: 16, xl: 20 },
  radius: { sm: 6, md: 8, lg: 12, pill: 999 },
  layout: { railWidth: 64, railCollapsedWidth: 76, listWidth: 300, rowMinHeight: 68, pagePadding: 16 },
  wechat: { green: '#1677FF', primary: '#0F66E0', primaryHover: '#0B57C4', rail: '#E6E6E6' },
  platformBadge: {
    muse: { fg: 'var(--wf-coral)', bg: 'var(--wf-coral-soft)' },
    hark: { fg: 'var(--wf-teal)', bg: 'var(--wf-teal-soft)' },
    custom: { fg: 'var(--wf-neutral-badge)', bg: 'var(--wf-neutral-soft)' },
  },
} as const;
