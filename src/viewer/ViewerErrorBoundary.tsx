import { Component } from 'react'
import type { ReactNode } from 'react'

export class ViewerErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed
      ? <div className="mouth-loading" role="status">3D dental model unavailable.</div>
      : this.props.children
  }
}
