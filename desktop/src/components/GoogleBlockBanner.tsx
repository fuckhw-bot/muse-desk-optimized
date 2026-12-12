import React from 'react';
import { Cookie, ExternalLink, KeyRound, ShieldAlert, X } from 'lucide-react';
import { PLATFORM_LABEL, type Account } from '../types';

interface GoogleBlockBannerProps {
  account: Account;
  loginUrl: string;
  onEmailLogin: () => void;
  onSystemBrowserLogin: () => void;
  onCookieImport: () => void;
  onDismiss: () => void;
}

/**
 * Google refused OAuth sign-in in the embedded view
 * ("此浏览器或应用可能不安全"). This is Google's embedded-webview
 * policy, not an account problem — offer the legitimate routes
 * instead of leaving the user on Google's dead-end page.
 */
export const GoogleBlockBanner: React.FC<GoogleBlockBannerProps> = ({
  account,
  loginUrl,
  onEmailLogin,
  onSystemBrowserLogin,
  onCookieImport,
  onDismiss,
}) => {
  const platformLabel = PLATFORM_LABEL[account.platform ?? 'muse'];
  // Hark: Google sign-in in the embedded view is a dead end, and many
  // Hark accounts have no password at all. The reliable route (same
  // shape as 叠号's browser-extension capture) is: sign in with the
  // real browser, copy that site's cookies, import them here. Lead
  // with that guided entry; email login stays one tap away.
  const isHark = (account.platform ?? 'muse') === 'hark';
  const btn =
    'wf-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium';
  return (
    <div
      role="alert"
      className="shrink-0 border-b border-[var(--wf-hairline)] bg-[var(--wf-accent-soft)] px-4 py-3"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--wf-warning)]"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium leading-snug text-[var(--wf-ink)]">
            Google 登录被拦截：此浏览器或应用可能不安全
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--wf-secondary)]">
            Google 不允许在内嵌窗口里完成 Google 登录（{platformLabel} 账号本身没问题）。
            {isHark
              ? '推荐从真实浏览器导入 Cookie：① 在 Chrome 打开 app.hark.com 并登录；② 用 Cookie 导出扩展（或开发者工具→网络→任一请求）复制 Cookie；③ 回到这里点「从真实浏览器导入 Cookie」粘贴。也可以改用邮箱/密码登录。'
              : `请改用邮箱/密码登录；或在系统浏览器登录 ${platformLabel} 后，复制该站点的 Cookie 回到这里用「Cookie 导入」完成登录。`}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {isHark ? (
              <>
                <button
                  type="button"
                  onClick={onCookieImport}
                  className={`${btn} bg-[var(--wf-primary)] text-white hover:bg-[var(--wf-primary-hover)]`}
                >
                  <Cookie className="h-3.5 w-3.5" aria-hidden="true" />
                  从真实浏览器导入 Cookie（推荐）
                </button>
                <button
                  type="button"
                  onClick={onEmailLogin}
                  className={`${btn} bg-[var(--wf-list)] text-[var(--wf-ink)] border border-[var(--wf-hairline)] hover:bg-[var(--wf-well)]`}
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  邮箱密码登录
                </button>
                <button
                  type="button"
                  onClick={onSystemBrowserLogin}
                  title={loginUrl}
                  className={`${btn} bg-[var(--wf-list)] text-[var(--wf-ink)] border border-[var(--wf-hairline)] hover:bg-[var(--wf-well)]`}
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  在系统浏览器打开 Hark
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onEmailLogin}
                  className={`${btn} bg-[var(--wf-primary)] text-white hover:bg-[var(--wf-primary-hover)]`}
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  邮箱密码登录
                </button>
                <button
                  type="button"
                  onClick={onSystemBrowserLogin}
                  title={loginUrl}
                  className={`${btn} bg-[var(--wf-list)] text-[var(--wf-ink)] border border-[var(--wf-hairline)] hover:bg-[var(--wf-well)]`}
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  系统浏览器登录
                </button>
                <button
                  type="button"
                  onClick={onCookieImport}
                  className={`${btn} bg-[var(--wf-list)] text-[var(--wf-ink)] border border-[var(--wf-hairline)] hover:bg-[var(--wf-well)]`}
                >
                  <Cookie className="h-3.5 w-3.5" aria-hidden="true" />
                  Cookie 导入
                </button>
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="关闭 Google 登录拦截提示"
          className="wf-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--wf-secondary)] hover:bg-[var(--wf-well)] hover:text-[var(--wf-ink)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
