import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected display error.',
    };
  }

  componentDidCatch(_error: Error) {
    // Captured safely by ErrorBoundary state without blanking the viewport
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--ink-primary)] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl border border-[var(--line-strong)] bg-[var(--surface-panel)] p-6 space-y-4">
            <p className="text-xs font-mono text-[var(--accent-noca)]">Recovery Mode</p>
            <h1 className="text-xl font-semibold">Something interrupted the view</h1>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              {this.state.message}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="h-9 px-4 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold"
              >
                Restore View
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="h-9 px-4 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] text-[var(--ink-primary)] text-xs font-medium"
              >
                Reload App
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
