import React from "react";
import { ServerErrorPage } from "../../pages/errors/ErrorPages";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
    this.handleReset = this.handleReset.bind(this);
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    // Log high-level summary in development only; never render stack traces to users
    if (import.meta.env.DEV) {
      console.error("SkillSync UI ErrorBoundary caught:", error?.message || "Unexpected render error");
    }
  }

  handleReset() {
    this.setState({ hasError: false });
  }

  render() {
    if (this.state.hasError) {
      return <ServerErrorPage onRetry={this.handleReset} />;
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
