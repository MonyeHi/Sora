type Position = { x: number; y: number; phase: number };
type AtmospherePreset = {
  id: number;
  colors: (string | number[])[];
  angle: number;
  warmth: number;
  density: number;
  softness: number;
  turbulence: number;
  direction: number;
  speed: number;
  glow: number;
  opacity: number;
  seed: number;
  feather: number;
};
export const Atmosphere: {
  variants: Record<string, AtmospherePreset>;
  cycle(hour?: number, base?: AtmospherePreset): AtmospherePreset;
  localHour(date?: Date): number;
  mount(
    canvas: HTMLCanvasElement,
    options?: {
      origin?: Position;
      pixels?: number;
      fps?: number;
      visible?: () => boolean;
      read?: () => AtmospherePreset;
    },
  ): {
    position(): Position;
    sync(): void;
    reset(): void;
    pause(value: boolean): void;
    dispose(): void;
  };
};
