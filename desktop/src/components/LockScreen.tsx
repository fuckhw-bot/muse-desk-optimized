import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';

interface LockScreenProps {
  open: boolean;
  onUnlock: (pin: string) => Promise<boolean>;
}

export const LockScreen: React.FC<LockScreenProps> = ({ open, onUnlock }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim() || checking) return;
    setChecking(true);
    try {
      const ok = await onUnlock(pin);
      if (ok) {
        setPin('');
        setError(false);
      } else {
        setError(true);
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[var(--wf-canvas)]/92 backdrop-blur-xl">
      <div className="w-full max-w-[360px] rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] px-7 py-7 text-center wf-modal-pop">
        <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-[var(--wf-primary)] flex items-center justify-center shadow-sm">
          <Lock className="w-5 h-5 text-white" />
        </div>
        <h2 className="text-[20px] font-semibold leading-tight text-[var(--wf-ink)]">
          AI Pro 已锁定
        </h2>
        <p className="text-[12px] leading-relaxed text-[var(--wf-tertiary)] mt-1.5 mb-6">
          输入隐私锁 PIN 码以恢复你的多账号工作台
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <input
            type="password"
            autoFocus
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              if (error) setError(false);
            }}
            placeholder="输入 PIN 密码…" aria-label="PIN 密码" autoComplete="current-password"
            className={`w-full h-11 px-4 rounded-xl bg-[var(--wf-well)] border text-center text-[15px] tracking-widest text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] placeholder:tracking-normal outline-none select-text transition-colors ${
              error
                ? 'border-[var(--wf-flag)]'
                : 'border-transparent focus:border-[var(--wf-accent)]'
            }`}
          />

          {error && (
            <p className="text-[12px] leading-relaxed text-[var(--wf-flag)]" role="alert">PIN 码不正确，请重试</p>
          )}

          <button
            type="submit"
            disabled={!pin.trim() || checking}
            className="wf-press w-full h-11 rounded-full text-[14px] font-medium text-white bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            <ShieldCheck className="w-4 h-4" />
            {checking ? '验证中…' : '解锁进入'}
          </button>
        </form>
      </div>
    </div>
  );
};
