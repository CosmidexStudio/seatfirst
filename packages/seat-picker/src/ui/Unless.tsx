import { Component, type ReactNode } from 'react';

/** Shows its children until something in them breaks, then nothing, and says so. */
export class Unless extends Component<{ onBroken: () => void; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('Seatfirst: the 3D hall could not be drawn.', error);
    this.props.onBroken();
  }

  render() {
    return this.state.broken ? null : this.props.children;
  }
}
