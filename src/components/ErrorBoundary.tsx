import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled application error:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f4f5] px-4 py-12">
        <div className="panel w-full max-w-lg p-10 text-center shadow-xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">
            Something Went Wrong
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Unexpected Application Error
          </h1>
          <p className="mt-3 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            {this.state.message}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary px-5 py-2.5 text-sm"
            >
              <RefreshCw className="h-4 w-4" /> Reload Page
            </button>
            <a href="/" className="btn-secondary px-5 py-2.5 text-sm">
              <Home className="h-4 w-4" /> Return Home
            </a>
          </div>
        </div>
      </div>
    );
  }
}
