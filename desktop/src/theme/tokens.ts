import type { AccentColorKey } from '../types';

export const WARM_FOLIO_TOKENS = {
  light: {
    canvas: '#F5EFE1',
    page: '#FBF6EC',
    well: '#EDE5D3',
    hairline: '#E5DDC5',
    ink: '#23251D',
    secondary: '#5E5A52',
    tertiary: '#9A9488',
    accent: '#2F5D46',
    accentHover: '#264C39',
    accentSoft: '#D7E3D2',
    barMuted: '#AFC0A9',
    chip: '#EEE7D6',
    flag: '#E5484D',
  },
  dark: {
    canvas: '#150E07',
    page: '#2B2316',
    well: '#362C1D',
    hairline: '#3C3322',
    ink: '#F2EDE8',
    secondary: '#C5BCB0',
    tertiary: '#8A7F70',
    accent: '#8FBF9F',
    accentHover: '#7CB08E',
    accentSoft: '#2C3D31',
    barMuted: '#4F5E4E',
    chip: '#3A3021',
    flag: '#F06A6E',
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
    hex: '#2F5D46',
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
