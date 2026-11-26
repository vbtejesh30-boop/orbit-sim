/**
 * World configuration. Everything about planet size and difficulty lives here so
 * that scale can be changed by editing data, never code. The sandbox exposes
 * these presets directly as selectable worlds.
 */

export const EARTH_RADIUS = 6_371_000; // m
export const MOON_RADIUS = 1_737_000; // m
export const MOON_ORBIT_RADIUS = 384_400_000; // m

export interface WorldConfig {
  id: string;
  label: string;
  /** Real Earth radius is divided by this. 10 means a 1:10 world. */
  scaleDivisor: number;
  /** Surface gravity in m/s^2. Independent of scale: this is the difficulty dial. */
  surfaceGravity: number;
  /** Atmospheric scale height in m. Density falls by 1/e over this distance. */
  atmosphereScaleHeight: number;
  /** Altitude in m above which there is no drag and engines see vacuum. */
  atmosphereTop: number;
  /** Sea level air density in kg/m^3. */
  surfaceDensity: number;
  /** Moon surface gravity in m/s^2. */
  moonSurfaceGravity: number;
}

export interface World {
  config: WorldConfig;
  /** Planet radius in m. */
  radius: number;
  /** Standard gravitational parameter G*M in m^3/s^2. */
  mu: number;
  moonRadius: number;
  moonMu: number;
  moonOrbitRadius: number;
  /** Default parking orbit altitude in m: just clear of the atmosphere. */
  parkingOrbitAltitude: number;
}

export function buildWorld(config: WorldConfig): World {
  const radius = EARTH_RADIUS / config.scaleDivisor;
  const moonRadius = MOON_RADIUS / config.scaleDivisor;
  return {
    config,
    radius,
    // Surface gravity g = mu / R^2, so mu = g * R^2.
    mu: config.surfaceGravity * radius * radius,
    moonRadius,
    moonMu: config.moonSurfaceGravity * moonRadius * moonRadius,
    moonOrbitRadius: MOON_ORBIT_RADIUS / config.scaleDivisor,
    parkingOrbitAltitude: config.atmosphereTop + 10_000,
  };
}

/** Air density at an altitude, in kg/m^3. Zero above the atmosphere. */
export function density(world: World, altitude: number): number {
  if (altitude >= world.config.atmosphereTop || altitude < 0) {
    return altitude < 0 ? world.config.surfaceDensity : 0;
  }
  return (
    world.config.surfaceDensity *
    Math.exp(-altitude / world.config.atmosphereScaleHeight)
  );
}

/** Ambient pressure as a fraction of sea level. Drives engine thrust and Isp. */
export function pressureRatio(world: World, altitude: number): number {
  if (altitude >= world.config.atmosphereTop) return 0;
  if (altitude < 0) return 1;
  return Math.exp(-altitude / world.config.atmosphereScaleHeight);
}

/** Atmosphere thickness relative to planet radius. Higher means a harder climb. */
export function atmosphereFraction(world: World): number {
  return world.config.atmosphereTop / world.radius;
}

const preset = (
  id: string,
  label: string,
  scaleDivisor: number,
  surfaceGravity: number,
  atmosphereScaleHeight: number,
  atmosphereTop: number,
): WorldConfig => ({
  id,
  label,
  scaleDivisor,
  surfaceGravity,
  atmosphereScaleHeight,
  atmosphereTop,
  surfaceDensity: 1.225,
  moonSurfaceGravity: surfaceGravity / 6,
});

export const PRESETS: Record<string, WorldConfig> = {
  s10_g1: preset('s10_g1', '1:10 scale, Earth gravity', 10, 9.81, 5_000, 60_000),
  s10_g07: preset('s10_g07', '1:10 scale, 0.7g', 10, 6.9, 5_000, 60_000),
  s10_thin: preset('s10_thin', '1:10 scale, thin air', 10, 9.81, 2_500, 30_000),
  s20_g1: preset('s20_g1', '1:20 scale, Earth gravity', 20, 9.81, 3_500, 42_000),
  s20_g07: preset('s20_g07', '1:20 scale, 0.7g', 20, 6.9, 3_500, 42_000),
  s5_g1: preset('s5_g1', '1:5 scale, Earth gravity', 5, 9.81, 7_000, 84_000),
};
