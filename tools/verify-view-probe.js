(() => {
  // The sampled-arc ground path closes its polygon off the bottom of the screen,
  // so it is only valid when local vertical points up the screen. The map camera
  // does not rotate, so it must always use the circle, at every zoom level.
  const cases = [];
  reset();
  const r = WORLD.radius + 70000;
  ship.pos = { x: r, y: 0 };
  ship.vel = { x: 0, y: -Math.sqrt(WORLD.mu / r) };

  for (const z of [0.12, 0.5, 1, 5, 20, 80]) {
    ship.mapView = true;
    ship.mapZoom = z;
    const cam = camera();
    const used = drawGround(cam, makeProjector(cam));
    cases.push({
      view: 'map', zoom: z,
      planetPx: Math.round(WORLD.radius / cam.mpp),
      used, ok: used === 'circle',
    });
  }

  // The flight view should sample close in and switch to a circle once the
  // planet is small enough to draw as one.
  for (const [alt, zoom] of [[100, 1], [5000, 1], [5000, 60], [40000, 1], [300000, 0.05]]) {
    ship.mapView = false;
    ship.zoom = zoom;
    const rr = WORLD.radius + alt;
    ship.pos = { x: rr, y: 0 };
    ship.vel = { x: 0, y: 0 };
    const cam = camera();
    const used = drawGround(cam, makeProjector(cam));
    const planetPx = WORLD.radius / cam.mpp;
    cases.push({
      view: 'flight', alt, zoom,
      planetPx: Math.round(planetPx),
      used,
      // Either path is legitimate here; what matters is that it matches the size.
      ok: planetPx < 20000 ? used === 'circle' : used === 'arc',
    });
  }
  return cases;
})()
