import React, { Component, ReactNode, useEffect, useState } from "react";

export function useWebGLAvailable(): boolean {
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl =
        canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl");
      setSupported(Boolean(gl));
    } catch {
      setSupported(false);
    }
  }, []);

  return supported;
}

interface BoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

export class SceneErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export const Static3DFallback: React.FC<{
  title: string;
  subtitle: string;
  imageSrc?: string;
}> = ({ title, subtitle, imageSrc = "/assets/images/hero.webp" }) => (
  <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#70E8FF]/20 bg-[#071426]">
    <img
      src={imageSrc}
      alt={title}
      className="h-full w-full object-cover opacity-65"
      loading="lazy"
    />
    <div className="absolute inset-0 bg-gradient-to-t from-[#071426] via-[#071426]/55 to-transparent" />
    <div className="absolute bottom-6 left-6 right-6">
      <p className="font-mono text-xs uppercase tracking-widest text-[#00D9FF]">
        Static Visual Fallback
      </p>
      <h3 className="font-display mt-1 text-lg font-semibold text-white">{title}</h3>
      <p className="mt-1 text-sm text-[#A8B5C7]">{subtitle}</p>
    </div>
  </div>
);
