import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button, Callout } from './ui';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error details intentionally kept out of console/telemetry in production UI.
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-12">
          <Callout variant="danger" title="Application error" headingLevel={2}>
            <p>{this.state.errorMessage}</p>
            <div className="mt-4">
              <Button variant="primary" onClick={this.handleReload}>
                Reload Admin Console
              </Button>
            </div>
          </Callout>
        </main>
      );
    }

    return this.props.children;
  }
}
