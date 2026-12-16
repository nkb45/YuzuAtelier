import React, { Component } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './ui';

interface ErrorBoundaryState {
  error: Error | null;
}

export class WidgetErrorBoundary extends Component<
  { title: string; onClose?: () => void; children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="h-full p-4 flex flex-col items-center justify-center text-center gap-2 text-xs">
          <AlertTriangle className="w-6 h-6" style={{ color: 'var(--yuzu-red)' }} aria-hidden="true" />
          <div className="font-semibold">Widget "{this.props.title}" encountered an error</div>
          <p className="text-[11px] max-w-xs break-words" style={{ color: 'var(--yuzu-text-muted)' }}>
            {this.state.error.message}
          </p>
          <div className="flex items-center gap-2 mt-1">
            <Button size="xs" variant="primary" onClick={() => this.setState({ error: null })}>
              Retry
            </Button>
            {this.props.onClose && (
              <Button size="xs" variant="secondary" onClick={this.props.onClose}>
                Close Widget
              </Button>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
