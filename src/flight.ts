/**
 * Numerical flight integration, used only while thrust or drag is acting.
 * Coasting is handled analytically in orbit.ts.
 */

import { type Vec2, add, len, norm, perp, scale, G0 } from './vec2.ts';
import { type World, density } from './world.ts';
import {
  circularSpeed,
  elementsFromState,
  apoapsis,
  periapsis,
  propagate,
  specificEnergy,
  stateFromElements,
  timeToApoapsis,
} from './orbit.ts';

export interface FlightState {
  position: Vec2;
  velocity: Vec2;
  /** Propellant remaining in kg. */
  propellant: number;
  /** Ideal speed budget consumed so far, in m/s. */
  deltaVSpent: number;
  time: number;
}

export const gravityAccel = (position: Vec2, mu: number): Vec2 => {
  const r = len(position);
  return scale(position, -mu / (r * r * r));
};

export const altitudeOf = (world: World, position: Vec2): number =>
  len(position) - world.radius;

export function dragAccel(
  world: World,
  position: Vec2,
  velocity: Vec2,
  mass: number,
  area: number,
  dragCoefficient: number,
): Vec2 {
  const rho = density(world, altitudeOf(world, position));
  if (rho <= 0) return { x: 0, y: 0 };
  const v = len(velocity);
  if (v <= 0) return { x: 0, y: 0 };
  const magnitude = (0.5 * rho * v * v * dragCoefficient * area) / mass;
  return scale(norm(velocity), -magnitude);
}

/**
 * Velocity Verlet. Symplectic for position-dependent forces, so orbital energy
 * stays bounded instead of spiralling the way a plain Euler step does.
 */
export function stepVerlet(
  position: Vec2,
  velocity: Vec2,
  accel: (p: Vec2, v: Vec2) => Vec2,
  dt: number,
): { position: Vec2; velocity: Vec2 } {
  const a0 = accel(position, velocity);
  const p1 = add(add(position, scale(velocity, dt)), scale(a0, 0.5 * dt * dt));
  const vHalf = add(velocity, scale(a0, 0.5 * dt));
  const a1 = accel(p1, vHalf);
  const v1 = add(velocity, scale(add(a0, a1), 0.5 * dt));
  return { position: p1, velocity: v1 };
}

/** Classic RK4, kept only to demonstrate why coasting is not integrated. */
export function stepRK4(
  position: Vec2,
  velocity: Vec2,
  accel: (p: Vec2, v: Vec2) => Vec2,
  dt: number,
): { position: Vec2; velocity: Vec2 } {
  const deriv = (p: Vec2, v: Vec2) => ({ dp: v, dv: accel(p, v) });
  const k1 = deriv(position, velocity);
  const k2 = deriv(
    add(position, scale(k1.dp, dt / 2)),
    add(velocity, scale(k1.dv, dt / 2)),
  );
  const k3 = deriv(
    add(position, scale(k2.dp, dt / 2)),
    add(velocity, scale(k2.dv, dt / 2)),
  );
  const k4 = deriv(
    add(position, scale(k3.dp, dt)),
    add(velocity, scale(k3.dv, dt)),
  );
  const w = (a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 =>
    scale(
      add(add(a, scale(b, 2)), add(scale(c, 2), d)),
      dt / 6,
    );
  return {
    position: add(position, w(k1.dp, k2.dp, k3.dp, k4.dp)),
    velocity: add(velocity, w(k1.dv, k2.dv, k3.dv, k4.dv)),
  };
}

/** Relative drift in orbital energy after integrating a circular orbit. */
export function energyDrift(
  mu: number,
  radius: number,
  orbits: number,
  stepsPerOrbit: number,
  stepper: typeof stepVerlet,
): number {
  let position: Vec2 = { x: radius, y: 0 };
  let velocity: Vec2 = { x: 0, y: circularSpeed(mu, radius) };
  const T = (2 * Math.PI * radius) / len(velocity);
  const dt = T / stepsPerOrbit;
  const e0 = specificEnergy(position, velocity, mu);
  let worst = 0;
  for (let i = 0; i < orbits * stepsPerOrbit; i++) {
    ({ position, velocity } = stepper(
      position,
      velocity,
      (p) => gravityAccel(p, mu),
      dt,
    ));
    const e = specificEnergy(position, velocity, mu);
    worst = Math.max(worst, Math.abs((e - e0) / e0));
  }
  return worst;
}

export interface AscentVehicle {
  dryMass: number;
  propMass: number;
  thrustSL: number;
  thrustVac: number;
  ispSL: number;
  ispVac: number;
  area: number;
  dragCoefficient: number;
  /**
   * Shape of the Isp curve against ambient pressure. 1 is linear, which suits a
   * bell nozzle fixed at one expansion ratio. Values above 1 model altitude
   * compensation: the engine approaches its vacuum efficiency low in the
   * atmosphere instead of climbing to it in proportion to falling pressure. The
   * endpoints are unchanged, so an aerospike need not beat a bell at either
   * extreme to beat it over a real flight.
   */
  ispCurveExponent?: number;
}

export interface AscentResult {
  success: boolean;
  /** Speed budget spent during the climb, in m/s. */
  ascentDeltaV: number;
  /** Extra speed change needed at apoapsis to circularise, in m/s. */
  circulariseDeltaV: number;
  totalDeltaV: number;
  /** Circular orbit speed at the target altitude, for comparison. */
  orbitalSpeed: number;
  /** totalDeltaV minus orbitalSpeed: gravity plus drag losses. */
  losses: number;
  apoapsisAltitude: number;
  periapsisAltitude: number;
  maxDynamicPressure: number;
  /** Powered flight time until apoapsis reaches the target, in s. */
  burnTime: number;
  /** Burn time plus the coast up to apoapsis, in s. The full climb. */
  timeToOrbit: number;
  propellantLeft: number;
}

/**
 * Flies a simple gravity turn to a target altitude and reports what it cost.
 * The pitch program is crude, so treat the numbers as indicative rather than
 * optimal: a skilled player will do a little better.
 */
export function simulateAscent(
  world: World,
  vehicle: AscentVehicle,
  options: {
    targetAltitude?: number;
    dt?: number;
    /** Altitude at which the vehicle starts pitching over, in m. */
    pitchStart?: number;
    /** Altitude by which it is flying horizontally, in m. */
    pitchEnd?: number;
    /** Throttle back to hold acceleration below this, in m/s^2. */
    maxAccel?: number;
  } = {},
): AscentResult {
  const targetAltitude = options.targetAltitude ?? world.parkingOrbitAltitude;
  const dt = options.dt ?? 0.05;
  const pitchStart = options.pitchStart ?? 0.004 * world.radius;
  const pitchEnd = options.pitchEnd ?? world.config.atmosphereTop;
  const maxAccel = options.maxAccel ?? 30;
  const targetRadius = world.radius + targetAltitude;

  let state: FlightState = {
    position: { x: world.radius, y: 0 },
    velocity: { x: 0, y: 0 },
    propellant: vehicle.propMass,
    deltaVSpent: 0,
    time: 0,
  };

  let maxQ = 0;
  let burning = true;
  const maxTime = 3000;

  while (state.time < maxTime) {
    const altitude = altitudeOf(world, state.position);
    if (altitude < -100) break; // crashed
    const mass = vehicle.dryMass + state.propellant;

    // Interpolate engine performance on ambient pressure.
    const p =
      altitude >= world.config.atmosphereTop
        ? 0
        : Math.exp(-Math.max(altitude, 0) / world.config.atmosphereScaleHeight);
    const pIsp = Math.pow(p, vehicle.ispCurveExponent ?? 1);
    const thrustFull =
      vehicle.thrustVac + (vehicle.thrustSL - vehicle.thrustVac) * pIsp;
    const isp = vehicle.ispVac + (vehicle.ispSL - vehicle.ispVac) * pIsp;

    let throttle = burning && state.propellant > 0 ? 1 : 0;
    if (throttle > 0 && thrustFull / mass > maxAccel) {
      throttle = (maxAccel * mass) / thrustFull;
    }
    const thrust = thrustFull * throttle;

    // Pitch program, measured from local vertical.
    const up = norm(state.position);
    const east = perp(up);
    const frac = Math.min(
      1,
      Math.max(0, (altitude - pitchStart) / (pitchEnd - pitchStart)),
    );
    const pitch = (Math.PI / 2) * Math.sqrt(frac);
    const dir = add(scale(up, Math.cos(pitch)), scale(east, Math.sin(pitch)));

    const rho = density(world, altitude);
    const speed = len(state.velocity);
    maxQ = Math.max(maxQ, 0.5 * rho * speed * speed);

    const accelFn = (pos: Vec2, vel: Vec2): Vec2 =>
      add(
        add(gravityAccel(pos, world.mu), scale(dir, thrust / mass)),
        dragAccel(
          world,
          pos,
          vel,
          mass,
          vehicle.area,
          vehicle.dragCoefficient,
        ),
      );

    const next = stepVerlet(state.position, state.velocity, accelFn, dt);

    // Do not let the vehicle sink into the ground before it builds up thrust.
    if (len(next.position) < world.radius && state.time < 1) {
      state = { ...state, time: state.time + dt };
      continue;
    }

    const flow = thrust > 0 ? thrust / (isp * G0) : 0;
    state = {
      position: next.position,
      velocity: next.velocity,
      propellant: Math.max(0, state.propellant - flow * dt),
      deltaVSpent: state.deltaVSpent + (thrust / mass) * dt,
      time: state.time + dt,
    };

    if (burning) {
      const el = elementsFromState(state.position, state.velocity, world.mu);
      const reachedTarget = el.e < 1 && apoapsis(el) >= targetRadius;
      if (reachedTarget || state.propellant <= 0) burning = false;
      if (reachedTarget) break;
    }
    if (!burning) break;
  }

  const el = elementsFromState(state.position, state.velocity, world.mu);

  let circularise = 0;
  let apoAlt = Number.NaN;
  let periAlt = Number.NaN;
  let coast = 0;
  if (el.e < 1) {
    coast = timeToApoapsis(el);
    const atApo = propagate(el, coast);
    const { position, velocity } = stateFromElements(atApo);
    const rApo = len(position);
    circularise = circularSpeed(world.mu, rApo) - len(velocity);
    apoAlt = apoapsis(el) - world.radius;
    periAlt = periapsis(el) - world.radius;
  }

  // Reaching the target apoapsis is not orbit. The vehicle must still have
  // enough propellant left to perform the circularisation burn, otherwise it is
  // on a ballistic arc that falls back to the surface.
  const remainingDeltaV =
    state.propellant > 0
      ? vehicle.ispVac *
        G0 *
        Math.log(
          (vehicle.dryMass + state.propellant) / vehicle.dryMass,
        )
      : 0;
  const success =
    el.e < 1 &&
    apoapsis(el) >= targetRadius - 1000 &&
    remainingDeltaV >= Math.max(0, circularise);

  const orbitalSpeed = circularSpeed(world.mu, targetRadius);
  const totalDeltaV = state.deltaVSpent + Math.max(0, circularise);
  return {
    success,
    ascentDeltaV: state.deltaVSpent,
    circulariseDeltaV: circularise,
    totalDeltaV,
    orbitalSpeed,
    losses: totalDeltaV - orbitalSpeed,
    apoapsisAltitude: apoAlt,
    periapsisAltitude: periAlt,
    maxDynamicPressure: maxQ,
    burnTime: state.time,
    timeToOrbit: state.time + coast,
    propellantLeft: state.propellant,
  };
}
