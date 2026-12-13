export type GraphicsLevel = 'low' | 'medium' | 'high';

export interface GraphicsPreset {
  label: string;
  /** render resolution multiplier relative to CSS pixels (capped by devicePixelRatio) */
  renderScale: number;
  shadows: boolean;
  shadowMapSize: number;
  cascades: number;
  shadowDistance: number;
  bloom: boolean;
  ssao: boolean;
  msaa: number;
  fxaa: boolean;
  /** 0..1 fraction of scattered vegetation drawn */
  vegetationDensity: number;
  grassDistance: number;
  particles: number;
}

export const GRAPHICS_PRESETS: Record<GraphicsLevel, GraphicsPreset> = {
  low: {
    label: 'Low', renderScale: 0.8, shadows: false, shadowMapSize: 1024, cascades: 2, shadowDistance: 80,
    bloom: false, ssao: false, msaa: 1, fxaa: true, vegetationDensity: 0.45, grassDistance: 60, particles: 0.4,
  },
  medium: {
    label: 'Medium', renderScale: 1, shadows: true, shadowMapSize: 1024, cascades: 3, shadowDistance: 160,
    bloom: true, ssao: false, msaa: 1, fxaa: true, vegetationDensity: 0.75, grassDistance: 110, particles: 0.7,
  },
  high: {
    label: 'High', renderScale: 1.5, shadows: true, shadowMapSize: 2048, cascades: 4, shadowDistance: 260,
    bloom: true, ssao: true, msaa: 4, fxaa: false, vegetationDensity: 1, grassDistance: 170, particles: 1,
  },
};
