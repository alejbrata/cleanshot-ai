import React, { Component, type ReactNode } from 'react';
import { ShieldAlert, RefreshCw } from 'lucide-react';

interface Props { children: ReactNode; }
interface State { hasError: boolean; error: Error | null; }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[CleanShotAI]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-background p-8 text-center gap-6">
          <div className="w-20 h-20 rounded-full bg-destructive/10 flex items-center justify-center text-destructive">
            <ShieldAlert size={48} />
          </div>
          <div className="flex flex-col gap-2">
            <h2 className="text-xl font-black italic uppercase">Algo salió mal</h2>
            <p className="text-sm text-muted-foreground font-mono break-all max-w-xs">
              {this.state.error?.message}
            </p>
          </div>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="px-6 py-3 rounded-2xl bg-primary text-primary-foreground font-bold flex items-center gap-2 active:scale-95 transition-all"
          >
            <RefreshCw size={16} /> Reintentar
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
