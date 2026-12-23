/**
 * Initial-load watchdog race guard (叠号 v0.9.12 proxy load
 * timeout race lesson): a proxied first load may legitimately
 * take far longer, and a timer armed for an earlier navigation
 * must never fail a later one that already finished. Pure.
 */
export const LOAD_TIMEOUT_DIRECT_MS = 30_000;
export const LOAD_TIMEOUT_PROXY_MS = 60_000;

export function loadTimeoutMs(usesProxy: boolean): number {
  return usesProxy ? LOAD_TIMEOUT_PROXY_MS : LOAD_TIMEOUT_DIRECT_MS;
}

/** True only when the armed generation is still the loading one. */
export function loadWatchdogShouldFire(args: {
  armedGen: number;
  currentGen: number;
  stillLoading: boolean;
  armedUrl: string;
  currentUrl: string;
}): boolean {
  return args.stillLoading
    && args.armedGen === args.currentGen
    && args.armedUrl === args.currentUrl;
}
