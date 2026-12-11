import React from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';

interface State {
  error: Error | null;
}

/** Last-resort renderer guard: show a recoverable screen instead of a blank window. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error): void {
    console.error('AI Pro renderer error:', error);
  }

  render(): React.ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center gap-3 bg-[var(--wf-canvas)] text-[var(--wf-ink)] px-6 text-center">
        <TriangleAlert className="w-8 h-8 text-[var(--wf-flag)]" aria-hidden="true" />
        <p className="text-[16px] font-medium">界面出错了，账号数据没有丢失</p>
        <p className="text-[12.5px] text-[var(--wf-secondary)] max-w-[480px] break-all">
          {this.state.error.message}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="h-10 px-5 rounded-md bg-[var(--wf-primary)] hover:bg-[var(--wf-primary-hover)] text-white text-[13px] font-medium inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-4 h-4" /> 重新加载界面
        </button>
      </div>
    );
  }
}
