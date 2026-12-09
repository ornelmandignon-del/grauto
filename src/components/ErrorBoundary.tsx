import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('CRITICAL CLIENT RUNTIME ERROR:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center select-none">
          <div className="max-w-md bg-slate-900 rounded-3xl p-8 shadow-2xl space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center mx-auto shadow-inner">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-black text-white">Une erreur est survenue</h1>
              <p className="text-xs text-slate-400">
                L'application a rencontré un problème inattendu. Nous l'avons intercepté pour éviter le blocage complet
                de votre navigateur.
              </p>
            </div>

            {this.state.error && (
              <div className="p-4 bg-black/40 rounded-2xl text-left text-[10px] font-mono text-red-400 max-h-40 overflow-auto whitespace-pre-wrap select-text">
                <span className="font-bold block text-[11px] mb-1">Détails de l'erreur :</span>
                {this.state.error.toString()}
                {this.state.errorInfo?.componentStack && (
                  <div className="mt-2 text-slate-500">{this.state.errorInfo.componentStack}</div>
                )}
              </div>
            )}

            <button
              onClick={this.handleReset}
              className="w-full bg-zinc-800 hover:bg-zinc-700 text-white font-extrabold text-sm py-3.5 px-5 rounded-2xl shadow-md flex items-center justify-center gap-2 transition"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recharger l'application</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
