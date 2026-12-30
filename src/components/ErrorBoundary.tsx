import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Error inesperado',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0D221D] text-[#F7F4EC] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#122E27] border border-[#C69C4E]/35 p-6 text-center shadow-2xl space-y-4">
            <h1 className="font-display text-xl font-semibold">
              Ocurrió un problema en la mesa
            </h1>
            <p className="text-xs text-[#F7F4EC]/70 leading-relaxed">
              No se pudo sincronizar la sesión. Recarga la página para volver a entrar.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#C69C4E] text-[#0F2621] text-xs font-semibold hover:bg-[#DEC07D] transition-colors cursor-pointer"
            >
              Recargar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
