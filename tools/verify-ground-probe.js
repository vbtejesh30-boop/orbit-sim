(() => {
  // Track one identified point on the ground, the one at world angle zero where
  // the launch pad sits, across two frames while flying downrange.
  //
  // Flying downrange means moving screen right, so a fixed ground point must
  // move screen LEFT: you pass over it. The vehicle is pinned to screen centre,
  // so this is the player's only cue that they are moving at all. If it moves
  // the wrong way the game reads as flying backwards even though thrust,
  // velocity and the drawn rocket are all correct.
  const cases = [];
  for (const deg of [0, 45, 90, 180, 270, 315]) {
    for (const sign of [1, -1]) {
      reset();
      const base = (deg * Math.PI) / 180;
      const alt = 5000;                       // low: the sampled-arc path
      ship.pos = {
        x: Math.cos(base) * (WORLD.radius + alt),
        y: Math.sin(base) * (WORLD.radius + alt),
      };
      const up = norm(ship.pos), dr = downrange(up);
      ship.vel = { x: dr.x * 400 * sign, y: dr.y * 400 * sign };
      ship.heading = 0;
      ship.engineOn = false;

      // The ground point to follow, fixed in the world.
      const markAngle = Math.atan2(ship.pos.y, ship.pos.x);

      const sample = () => {
        const cam = camera();
        const pr = makeProjector(cam);
        const psi = Math.atan2(ship.pos.y, ship.pos.x);
        return {
          x: groundPoint(pr, psi, WORLD.radius, markAngle - psi).x,
          sampledArc: WORLD.radius / cam.mpp >= 20000,
        };
      };

      const before = sample();
      for (let i = 0; i < 90; i++) physicsStep(1 / 60);
      const after = sample();

      const moved = after.x - before.x;
      cases.push({
        deg, sign,
        moved: +moved.toFixed(1),
        sampledArc: before.sampledArc && after.sampledArc,
        ok: sign > 0 ? moved < -1 : moved > 1,
      });
    }
  }
  return cases;
})()
