import { Component } from 'react'

export default class AppErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (this.state.failed) return <section className="container page empty-state" role="alert"><h1>Let’s get you back on the road.</h1><p>This page could not load. Your saved items remain in this browser.</p><button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload the app</button></section>
    return this.props.children
  }
}
