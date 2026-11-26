(() => {
  // The culled disc must cover exactly the planet, and each air layer exactly
  // its own shell. Sample a grid of screen points in many views, unproject each
  // into the world, and compare "really inside the disc" with "inside the drawn
  // polygon". A polygon closed on the wrong side, which is what the wedge was,
  // disagrees over large areas. Points within a few pixels of the edge are
  // skipped, since sampling the edge as a polyline cannot match it exactly.
  const inPoly = (pt, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > pt.y) !== (b.y > pt.y) &&
          pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  };

  const place = (alt, deg, orbital) => {
    reset();
    const a = (deg * Math.PI) / 180;
    const r = WORLD.radius + alt;
    ship.pos = { x: Math.cos(a) * r, y: Math.sin(a) * r };
    if (orbital) {
      const v = Math.sqrt(WORLD.mu / r), dr = downrange(norm(ship.pos));
      ship.vel = { x: dr.x * v, y: dr.y * v };
    } else {
      ship.vel = { x: 0, y: 0 };
    }
  };

  const STATES = [];
  for (const alt of [0, 500, 5000, 20000, 70000]) {
    for (const zoom of [0.05, 1, 8, 60]) {
      for (const deg of [0, 115, 250]) {
        STATES.push({ label: `flight ${alt / 1000} km x${zoom} @${deg}`, alt, deg, orbital: alt >= 70000, map: false, zoom });
      }
    }
  }
  for (const mz of [0.12, 1, 2, 4, 20, 80]) {
    for (const deg of [0, 115, 250]) {
      STATES.push({ label: `map x${mz} @${deg}`, alt: 70000, deg, orbital: true, map: true, mapZoom: mz });
    }
  }
  STATES.push({ label: 'map x1 panned', alt: 70000, deg: 40, orbital: true, map: true, mapZoom: 1, pan: { x: 350, y: -220 } });
  STATES.push({ label: 'map x3 panned', alt: 70000, deg: 300, orbital: true, map: true, mapZoom: 3, pan: { x: -400, y: 180 } });

  const out = [];
  for (const st of STATES) {
    place(st.alt, st.deg, st.orbital);
    ship.mapView = st.map;
    if (st.map) { ship.mapZoom = st.mapZoom; ship.pan = st.pan || { x: 0, y: 0 }; }
    else ship.zoom = st.zoom;
    const cam = camera();
    const pr = makeProjector(cam);

    for (const [name, radius] of [['planet', WORLD.radius], ['air layer', WORLD.radius + 30000]]) {
      const disc = discPolygon(cam, pr, radius);
      let checked = 0, wrong = 0;
      for (let gx = 0; gx < 16; gx++) {
        for (let gy = 0; gy < 11; gy++) {
          const sp = { x: ((gx + 0.5) * W) / 16, y: ((gy + 0.5) * H) / 11 };
          const dist = len(pr.unpoint(sp));
          if (Math.abs(dist - radius) < 4 * cam.mpp) continue;
          const truth = dist < radius;
          const drawn = disc.kind === 'none' ? false
            : disc.kind === 'screen' ? true
            : inPoly(sp, disc.points);
          checked++;
          if (drawn !== truth) wrong++;
        }
      }
      // Nothing handed to the canvas may be far off screen.
      let farthest = 0;
      for (const p of disc.points) farthest = Math.max(farthest, Math.abs(p.x - W / 2), Math.abs(p.y - H / 2));
      out.push({ label: st.label, name, kind: disc.kind, checked, wrong, farthest: Math.round(farthest) });
    }
  }
  return out;
})()
