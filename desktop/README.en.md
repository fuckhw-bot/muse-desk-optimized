<div align="center">

<img src="docs/images/banner.png" alt="MuseDesk Warm Folio Banner" width="760" />

# MuseDesk

**A Warm Folio desktop multi-account studio crafted for Muse AI**

Run isolated Muse accounts side by side · Real-time avatar &amp; name sync · Dynamic portrait theming · Dual-Muse Interactive Theater · Shared Skills &amp; MCP Hub

<p>
  <a href="https://github.com/fuckhw-bot/muse-desk-optimized/releases/latest"><img src="https://img.shields.io/github/v/release/fuckhw-bot/muse-desk-optimized?style=flat-square&color=2E5242&label=Release" alt="Latest Release" /></a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-A34E2E?style=flat-square" alt="Windows" />
  <img src="https://img.shields.io/badge/Built%20with-Electron%20%2B%20React-3B5998?style=flat-square" alt="Electron + React" />
  <img src="https://img.shields.io/github/license/Uki1206/muse-desk?style=flat-square&color=6E7065" alt="MIT License" />
</p>

[中文](./README.md) | **English**

</div>

---

## Download & Install

Grab the latest Windows release directly from [GitHub Releases](https://github.com/fuckhw-bot/muse-desk-optimized/releases/latest):

- **Installer**: `MuseDesk-Setup-x.x.x.exe` (standard NSIS installer with custom install directory & desktop shortcut support; in-app updates install silently afterward)
- **Portable**: `MuseDesk-Portable-x.x.x.exe` (zero-install standalone executable)

## Screenshots

### Dual-Muse Interactive Theater & Dynamic Portrait Accent

> Launch interactive debates, critiques, or story relays inside Split Screen using Muse's native side chats (with an optional anti-memory-pollution opener disclaimer), supporting 1-click relay and multi-round auto-relay while adapting app accent hues to the focused Muse's portrait.

<div align="center">
  <img src="docs/images/dual-theater.png" alt="Dual-Muse Interactive Theater" width="880" />
</div>

<br />

<table>
  <tr>
    <td width="50%" align="center">
      <strong>Split Screen &amp; Automatic Profile Sync</strong><br />
      <sub>Isolated account partitions with automatic Muse avatar and display-name syncing</sub>
      <br /><br />
      <img src="docs/images/split-avatars.png" alt="Split Screen & Profile Sync" />
    </td>
    <td width="50%" align="center">
      <strong>Shared Skills &amp; MCP Hub</strong><br />
      <sub>Audit custom Skills and remote/stdio MCPs and batch-sync to other accounts in one click</sub>
      <br /><br />
      <img src="docs/images/skills-mcp-hub.png" alt="Shared Skills & MCP Hub" />
    </td>
  </tr>
</table>

<div align="center">
  <p><strong>Desktop Mini Companion (<code>Ctrl+M</code>)</strong><br />
  <sub>Collapses into a <code>420×680</code> always-on-top compact window with quick avatar switching and exact window restoration</sub></p>
  <img src="docs/images/mini-companion.png" alt="Desktop Mini Companion Mode" width="340" />
</div>

## Key Features

- **Strict Account Isolation**: Each account runs in its own `persist:muse-acct-<id>` session partition with isolated cookies, storage, and cache. OAuth login popups automatically inherit the parent account's session.
- **Instant Account Switching**: Built on Electron `WebContentsView`—switching accounts toggles view visibility without reloading pages or losing conversation state.
- **Side-by-Side Split Screen**: Open any two accounts simultaneously with a draggable 25%–75% splitter.
- **Warm Folio & Windows 11 Mica UI**: Warm paper canvas, elevated ivory cards, forest-green ink accents, bookmark ribbons, translucent dialog backdrops, and Light / Dark / System themes.
- **Silent Background Preloading**: Automatically warms up secondary accounts once the primary account settles, eliminating blank first-switch waits.
- **Real-Time Muse Profile Sync**: Starts accounts with `Muse 1` / `Muse 2` defaults and automatically syncs your real Muse avatar and display name once signed in (supports manual upload or re-sync).
- **Dynamic Portrait Accent**: Extracts each Muse's dominant portrait hue with WCAG contrast clamping and smoothly adapts app accent colors as you switch accounts.
- **Dual-Muse Interactive Theater**: Launch interactive debates, critiques, or story relays inside Split Screen using Muse's native side chats (with an optional anti-memory-pollution opener disclaimer), supporting 1-click relay and 2/3/5-round auto-relay.
- **Desktop Mini Companion (`Ctrl+M`)**: Collapse into a `420×680` always-on-top compact window with quick avatar pill switching; restores exact window bounds when exited.
- **Cross-Muse Scheduled Tasks Digest**: Aggregates scheduled tasks from every Muse account's profile drawer into one unified **Tasks** modal.
- **Shared Skills & MCP Hub**: Audit installed custom Skills (`SKILL.md`) and remote/stdio MCP tools from your primary account and batch-sync them to any other account in one click.
- **Productivity & Privacy Suite**:
  - `Ctrl+1~9` jump to account, `Ctrl+Tab` cycle accounts
  - `Ctrl+T` / `Ctrl+W` sub-tabs per account, `Ctrl+K` Command Palette, `Ctrl+F` find in page
  - `Ctrl+\` toggle split screen, `Ctrl+M` Mini Companion, `Alt+Shift+M` global show/hide
  - Per-account memory monitor, auth-expiry alerts, cooldown timers with desktop notifications, proxy latency & exit IP tester
  - Auto-hibernation / 1-click hibernate inactive accounts, PIN privacy lock, `.zip` full environment backup/restore, and silent in-app auto-updates

## Local Development & Packaging

```bash
# Install dependencies
npm install

# Typecheck & build
npm run typecheck
npm run build

# Launch desktop app
npm start

# Package Windows Setup & Portable installers (outputs to release/)
npm run dist
```

## Automated Releases

Push any `v*` tag to trigger `.github/workflows/release.yml`, which typechecks, builds, packages the Windows Setup + Portable `.exe` installers, extracts matching release notes from `CHANGELOG.md`, and publishes to GitHub Releases:

```bash
git add .
git commit -m "chore: release v1.5.3"
git tag v1.5.3
git push origin main --tags
```
