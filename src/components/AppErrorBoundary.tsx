import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Paperleaf encountered an unexpected error.', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="fatal-error">
          <p className="eyebrow">Your notes remain on this device</p>
          <h1>Something interrupted the notebook.</h1>
          <p>Reload the app to reopen your locally saved books.</p>
          <button type="button" onClick={() => window.location.reload()}>
            Reload Paperleaf
          </button>
        </main>
      )
    }

    return this.props.children
  }
}
