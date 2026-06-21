"use client";

import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/** P1-1: App-wide error boundary. Prevents a single view crash from
 *  white-screening the entire app. */
export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[ErrorBoundary]", error, info);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div className="h-full flex items-center justify-center p-8">
          <div className="text-center max-w-md space-y-4">
            <div className="text-5xl">😵</div>
            <h2 className="font-heading text-xl font-bold text-text-primary">
              Something went wrong
            </h2>
            <p className="text-sm text-text-secondary">
              {this.state.error?.message || "An unexpected error occurred."}
            </p>
            <div className="flex items-center justify-center gap-2">
              <Button
                onClick={() => this.setState({ hasError: false, error: null })}
                variant="outline"
                size="sm"
              >
                Try Again
              </Button>
              <Button
                onClick={() => window.location.reload()}
                size="sm"
                className="brand-gradient text-white border-0"
              >
                Reload Page
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
