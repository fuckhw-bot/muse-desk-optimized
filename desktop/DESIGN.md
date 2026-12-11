---
version: alpha
name: Warm Folio
description: "A light, publication-grade iOS style for documents worth keeping: warm paper canvas, cream page cards floating on a flat backdrop tone pulled from each document's cover, and a serif voice with one italic accent word per headline. Signature anchors are the stacked cover page with ribbon bookmark and drop cap, and accent-ink bold phrases inside running prose. One ink accent per document, drawn from its backdrop; the rest is paper and warm grey."
colors:
  primary: "#23251D"
  accent: "#2F5D46"
  light:
    canvas: "#F5EFE1"
    page: "#FBF6EC"
    mist: "#F0F3FB"
    well: "#EDE5D3"
    hairline: "#E5DDC5"
    ink: "#23251D"
    secondary: "#5E5A52"
    tertiary: "#9A9488"
    accent: "#2F5D46"
    accent-soft: "#D7E3D2"
    bar-muted: "#AFC0A9"
    chip: "#EEE7D6"
    backdrop-moss: "#537165"
    backdrop-ochre: "#DC7C29"
    backdrop-navy: "#27407E"
    accent-ochre: "#C8641E"
    accent-indigo: "#3A4FA0"
    flag: "#E5484D"
  dark:
    canvas: "#150E07"
    page: "#2B2316"
    well: "#362C1D"
    hairline: "#3C3322"
    ink: "#F2EDE8"
    secondary: "#C5BCB0"
    tertiary: "#8A7F70"
    accent: "#8FBF9F"
    accent-soft: "#2C3D31"
    bar-muted: "#4F5E4E"
    chip: "#3A3021"
    backdrop-moss: "#2C3D35"
    backdrop-ochre: "#5A3414"
    backdrop-navy: "#18244A"
    flag: "#F06A6E"
typography:
  cover-title: { fontFamily: New York, fontSize: 32px, fontWeight: 400, lineHeight: 1.12, letterSpacing: -0.6px }
  display: { fontFamily: New York, fontSize: 30px, fontWeight: 400, lineHeight: 1.15, letterSpacing: -0.5px }
  statement: { fontFamily: New York, fontSize: 21px, fontWeight: 400, lineHeight: 1.33, letterSpacing: -0.2px }
  section-serif: { fontFamily: New York, fontSize: 19px, fontWeight: 600, lineHeight: 1.25, letterSpacing: -0.1px }
  row-title: { fontFamily: New York, fontSize: 17px, fontWeight: 400, lineHeight: 1.22, letterSpacing: -0.1px }
  body-serif: { fontFamily: New York, fontSize: 16px, fontWeight: 400, lineHeight: 1.5, letterSpacing: 0px }
  row-meta: { fontFamily: New York, fontSize: 12.5px, fontWeight: 400, lineHeight: 1.3, letterSpacing: 0px }
  section-sans: { fontFamily: SF Pro, fontSize: 14px, fontWeight: 600, lineHeight: 1.2, letterSpacing: 0px }
  eyebrow: { fontFamily: SF Pro, fontSize: 11px, fontWeight: 500, lineHeight: 1.2, letterSpacing: 1.4px }
  chip: { fontFamily: SF Pro, fontSize: 11px, fontWeight: 500, lineHeight: 1.0, letterSpacing: 0.2px }
  tab: { fontFamily: SF Pro, fontSize: 10.5px, fontWeight: 600, lineHeight: 1.0, letterSpacing: 0px }
  button: { fontFamily: SF Pro, fontSize: 17px, fontWeight: 500, lineHeight: 1.0, letterSpacing: 0px }
rounded:
  chip: 9999px
  thumb: 8px
  cover-image: 12px
  stat-card: 20px
  page: 22px
  button: 9999px
spacing:
  margin: 20px
  page-padding: 20px
  row-height: 80px
  thumb: 60px
  section-gap: 28px
  stack-offset: 8px
  button-height: 48px
  tab-height: 56px
---

## Project overrides

- **Desktop Electron Shell**: Adapted from iOS single-column chrome to a collapsible sidebar + frameless 44px titlebar + floating `--wf-page` WebContentsView stage card + native Windows controls, keeping pointer hit targets 28–36px high.
- **Typography (Windows CJK)**: Uses `"Georgia", "Songti SC", "STSong", "Noto Serif SC", serif` for editorial display/account headlines (italic accent for Latin words only, accent color without italics for CJK) and `"Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", sans-serif` with `tabular-nums` for metadata, controls, and counters.
- **Muse Account Avatars**: Uses Warm Folio flat backdrop tones (no gradients) behind the default Muse mascot silhouette until an account syncs or uploads its real Muse character portrait.

# Design System: Warm Folio (iOS)

All dimensions are iOS points (front matter writes px; 1px = 1pt). Reference device: iPhone 17 Pro, 402pt wide.

## 1. Visual Theme & Atmosphere

A document you want to keep. Warm paper canvas (`#F5EFE1`); every long-form page sits on it as a cream page card (`#FBF6EC`) that looks printed. A cover-led page tints the whole screen with a **flat backdrop tone from its cover** (moss `#537165`, ochre `#DC7C29`, navy `#27407E`); the page floats over it on a soft wide shadow, two ghost sheets peeking beneath.

The voice is New York serif. Each headline has **one italic word in accent ink** ("Kitchen *journal*"). Prose is serif 16/24 with an accent drop cap on covers; key phrases go **bold in accent**, optionally on a pale highlighter wash. Light is the primary mode; dark (espresso) is its counterpart.
