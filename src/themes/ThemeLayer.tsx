"use client";

import dynamic from "next/dynamic";
import { Component, type ComponentType, type ReactNode } from "react";
import type { ThemeName } from ".";

// Each theme is its own chunk: it is only downloaded when active.
const LAYERS: Record<ThemeName, ComponentType> = {
  christmas: dynamic(() => import("./christmas/Snow"), { ssr: false }),
};

// A theme is decoration: if it fails to load or render it disappears and the
// platform keeps working.
class ThemeBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function ThemeLayer({ theme }: { theme: ThemeName }) {
  const Layer = LAYERS[theme];
  return (
    <ThemeBoundary>
      <Layer />
    </ThemeBoundary>
  );
}
