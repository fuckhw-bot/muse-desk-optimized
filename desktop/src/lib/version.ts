/** Pure semver helpers for the updater (unit-testable, no Electron). */
export function parseSemver(ver: string): [number, number, number] {
  const clean = String(ver ?? '').trim().replace(/^v/i, '').split('-')[0] ?? '0.0.0';
  const parts = clean.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function isNewerVersion(candidate: string, current: string): boolean {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

export function isSignatureError(msg: string): boolean {
  return /code signature|did not pass validation|not signed|未签名|签名.*(失败|无效)/i.test(msg);
}

/** Manual-download fallback copy, correct per platform. */
export function signatureFallbackMessage(platform: string): string {
  const pkg = platform === 'darwin' ? 'dmg' : platform === 'win32' ? 'Setup 安装包' : '安装包';
  return `自动更新签名校验未通过（旧版本签名不兼容）。请点「打开 GitHub 发布页」手动下载最新版 ${pkg} 安装一次，之后即可自动更新。`;
}

/** electron-updater errors that mean "release assets not fully uploaded yet". */
export function isReleaseIncompleteError(msg: string): boolean {
  return /latest(-mac)?\.yml|Cannot find.*\.yml|404|not found/i.test(msg)
    && /yml|404|not found/i.test(msg);
}
