'use client';

import { Component, type ReactNode } from 'react';

/** If the hall can't start, what is behind it is the page. */
export class HallBoundary extends Component<{ children: ReactNode; onFail?: () => void }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.warn('Seatfirst: the 3D hall did not start.', error);
    this.props.onFail?.();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
