// Hand-authored silhouette subjects for the ground scene. Every creature faces +X, feet at y = 0, units ~ metres.
// Outlines are smooth splines through a few anatomical landmarks, extruded thin with a bevel so the edge can catch a rim light.
import * as THREE from "three";

const V = (p) => new THREE.Vector2(p[0], p[1]);

function splineShape(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  s.splineThru(pts.slice(1).concat([pts[0]]).map(V));
  return s;
}
function polyShape(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}
function solid(shape, bevel = 0.12, depth = 0.5) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 7, steps: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}
// deterministic random so the skyline is the same every time
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------------------------------------------------------------- outlines
const SAUROPOD = {
  body: [[-16.5, 2.5], [-13, 3.5], [-9.5, 4.9], [-6.2, 6.3], [-3.4, 7.15], [-0.4, 7.45], [2.4, 7.2], [4.4, 6.5], [5.3, 5.3], [4.7, 4.0], [2.4, 3.3], [-1.6, 3.2], [-4.4, 3.6], [-7.2, 3.9], [-10.5, 3.1], [-14, 2.2]],
  // local to the shoulder pivot
  neck: [[0.7, -1.3], [2.5, 1.2], [4.3, 4.2], [5.7, 6.7], [6.5, 7.35], [7.6, 7.3], [8.5, 7.65], [8.6, 8.15], [7.9, 8.75], [6.8, 8.95], [5.6, 8.4], [4.3, 6.3], [2.2, 3.3], [0.2, 1.3], [-1.2, 0.5], [-1.1, -0.9]],
  neckPivot: [4.1, 5.7],
  leg: [[-0.95, 0.5], [0.95, 0.5], [0.8, -1.6], [0.62, -3.3], [0.78, -4.05], [1.05, -4.4], [-0.85, -4.4], [-0.7, -3.4], [-0.66, -1.8]],
  legs: [[-4.7, 4.4, -0.35, 0.0], [-2.9, 4.4, 0.3, Math.PI], [2.2, 4.4, -0.35, Math.PI], [3.8, 4.4, 0.3, 0.0]],
};

const THEROPOD = {
  body: [[-8.2, 4.9], [-6, 5.05], [-3.4, 5.35], [-1.2, 5.75], [0.6, 5.85], [2.2, 5.6], [3.3, 5.1], [3.5, 4.2], [2.6, 3.5], [0.8, 3.2], [-1.0, 3.5], [-3.0, 4.2], [-5.6, 4.55]],
  head: [[-0.5, -0.8], [0.7, -0.1], [1.35, 0.55], [1.9, 0.5], [2.4, 0.15], [3.3, 0.1], [4.2, 0.3], [4.45, 0.75], [4.4, 1.35], [3.9, 1.75], [3.1, 2.0], [2.5, 2.35], [1.7, 2.3], [1.0, 1.75], [0.2, 1.0], [-0.7, 0.5]],
  headPivot: [3.0, 4.75],
  jaw: [[1.6, 0.45], [2.6, 0.05], [3.6, -0.2], [4.1, -0.05], [3.5, 0.3], [2.4, 0.5]],
  arm: [[0, 0.1], [0.75, -0.45], [1.3, -0.3], [1.45, -0.5], [0.95, -0.85], [0.1, -0.55]],
  armAt: [2.7, 3.9],
  leg: [[-1.0, 0.6], [1.0, 0.7], [1.35, -0.9], [0.85, -2.0], [0.2, -2.9], [0.3, -3.8], [1.0, -4.15], [1.75, -4.25], [1.75, -4.6], [-0.35, -4.6], [-0.75, -3.6], [-0.7, -2.8], [-0.2, -2.0], [-1.1, -0.9]],
  legs: [[-0.5, 4.6, 0.3, 0.0], [0.3, 4.6, -0.35, Math.PI]],
};

const MAMMOTH = {
  body: [[-3.3, 2.5], [-3.25, 3.5], [-2.6, 4.25], [-1.3, 4.45], [-0.2, 4.55], [0.7, 5.0], [1.5, 5.75], [2.2, 6.1], [2.9, 5.85], [3.25, 5.1], [3.3, 4.1], [3.45, 3.0], [3.55, 1.9], [3.8, 1.1], [4.25, 0.75], [4.2, 0.4], [3.6, 0.45], [3.2, 1.2], [3.0, 2.2], [2.6, 2.9], [1.9, 2.5], [1.3, 1.7], [-0.2, 1.5], [-1.8, 1.6], [-2.9, 1.9]],
  tusk: [[2.55, 3.35], [3.0, 2.3], [3.9, 1.55], [5.0, 1.6], [5.7, 2.3], [5.85, 3.1], [5.45, 2.5], [4.8, 2.05], [4.0, 2.05], [3.4, 2.6], [3.05, 3.4]],
  leg: [[-0.55, 0.4], [0.55, 0.4], [0.5, -1.1], [0.42, -1.9], [0.62, -2.4], [-0.6, -2.4], [-0.45, -1.8], [-0.5, -1.0]],
  legs: [[-2.5, 2.4, -0.3, 0.0], [-1.6, 2.4, 0.3, Math.PI], [1.0, 2.4, -0.3, Math.PI], [1.85, 2.4, 0.3, 0.0]],
  tail: [[0, 0], [-0.35, -0.6], [-0.4, -1.5], [-0.2, -1.55], [0.05, -0.7], [0.3, -0.1]],
  tailAt: [-3.2, 3.6],
};

const BIRD = [[-1.25, 0.42], [-0.7, 0.3], [-0.3, 0.06], [0, 0.16], [0.3, 0.06], [0.7, 0.3], [1.25, 0.42], [0.72, 0.1], [0.3, -0.12], [0, -0.02], [-0.3, -0.12], [-0.72, 0.1]];

const CONIFER = [[0, 11], [1.3, 8], [0.7, 8], [2.2, 5], [1.2, 5], [3.1, 1.6], [0.4, 1.6], [0.4, 0], [-0.4, 0], [-0.4, 1.6], [-3.1, 1.6], [-1.2, 5], [-2.2, 5], [-0.7, 8], [-1.3, 8]];
// flat-topped savanna tree
const ACACIA = [[-0.35, 0], [0.35, 0], [0.3, 3.2], [1.6, 5.2], [3.9, 6.0], [5.2, 6.6], [4.6, 7.5], [2.6, 8.1], [0.4, 8.35], [-2.2, 8.2], [-4.6, 7.6], [-5.4, 6.7], [-3.8, 6.0], [-1.5, 5.3], [-0.3, 3.4]];

export const VOLCANO = [[-340, -20], [-340, 0], [-230, 38], [-150, 92], [-82, 162], [-44, 204], [-26, 196], [-6, 201], [14, 193], [36, 207], [70, 168], [150, 94], [250, 34], [350, 0], [350, -20]];

function skylineShape(r) {
  const pts = [[-215, -30], [-215, 0]];
  const windows = [];
  let x = -210;
  while (x < 205) {
    const w = 7 + r() * 13;
    const centre = Math.exp(-Math.pow(x / 95, 2));
    const tall = r() < 0.22;
    const h = 10 + r() * 26 + centre * (30 + r() * 55) + (tall ? 30 + centre * 45 : 0);
    const style = r();
    pts.push([x, h * (style < 0.25 ? 0.82 : 1)]);
    if (style < 0.25) { pts.push([x + w * 0.22, h * 0.82], [x + w * 0.22, h], [x + w * 0.78, h], [x + w * 0.78, h * 0.82]); } // setback crown
    else if (style < 0.4 && tall) { pts.push([x + w * 0.46, h], [x + w * 0.48, h + 16], [x + w * 0.52, h + 16], [x + w * 0.54, h]); } // antenna
    else if (style < 0.5) { pts.push([x + w * 0.5, h + w * 0.45]); } // pitched roof
    pts.push([x + w, h * (style < 0.25 ? 0.82 : 1)]);
    // lit windows on a loose grid
    for (let wy = 4; wy < h * 0.8 - 3; wy += 4.2) for (let wx = x + 1.6; wx < x + w - 1.6; wx += 2.6) if (r() < 0.2) windows.push([wx, wy]);
    pts.push([x + w, 0]);
    x += w + (r() < 0.3 ? 2 + r() * 5 : 0.6);
    pts.push([x, 0]);
  }
  pts.push([215, 0], [215, -30]);
  return { shape: polyShape(pts), windows };
}

function ruinTower(r, w, h) {
  // a tower block with one collapsed corner stepping down raggedly, and rows of empty windows the sky shows through
  const L = -w / 2, R = w / 2, f = r() < 0.5 ? -1 : 1;
  const pts = [[L - 1.2, -6], [L - 0.4, 0], [L, h]];
  const xb = L + w * (0.25 + r() * 0.3), low = h * (0.5 + r() * 0.25), n = 4 + ((r() * 3) | 0);
  pts.push([xb, h]);
  let x = xb, y = h;
  for (let i = 0; i < n; i++) {
    y -= ((h - low) / n) * (0.6 + r() * 0.8);
    pts.push([x + r() * 0.5, y]);
    x += (R - xb) / n;
    pts.push([Math.min(x, R), y + (r() - 0.3) * 1.4]);
  }
  pts.push([R, y - 1.5], [R + 0.4, 0], [R + 1.2, -6]);
  const s = polyShape(pts.map(([px, py]) => [px * f, py]));
  const cols = Math.max(1, Math.floor(w / 4.5)), cw = w / cols;
  for (let wy = 6; wy < y - 7; wy += 6.5) for (let c = 0; c < cols; c++) {
    if (r() < 0.55) {
      const hx = (L + cw * (c + 0.5)) * f, hw = cw * 0.27;
      s.holes.push(new THREE.Path([V([hx - hw, wy]), V([hx - hw, wy + 3.6]), V([hx + hw, wy + 3.6]), V([hx + hw, wy])]));
    }
  }
  return s;
}
function bushShape(r, w, h) {
  const pts = [[-w / 2, -1]];
  const n = 7;
  for (let i = 0; i <= n; i++) pts.push([-w / 2 + (w * i) / n, h * (0.45 + 0.55 * Math.sin((Math.PI * i) / n)) * (0.7 + r() * 0.5)]);
  pts.push([w / 2, -1]);
  return splineShape(pts);
}

// ---------------------------------------------------------------- kit
// make(name) -> { object: THREE.Group, animate(t, alert), height } ; geometries are cached and freed by dispose()
export function createSilhouetteKit(material) {
  const cache = new Map();
  const geo = (key, build) => { if (!cache.has(key)) cache.set(key, build()); return cache.get(key); };
  const mesh = (g, z = 0) => { const m = new THREE.Mesh(g, material); m.position.z = z; return m; };
  const pivot = (x, y, child) => { const p = new THREE.Group(); p.position.set(x, y, 0); p.add(child); return p; };

  function legged(def, key, legSwing, stride) {
    const g = new THREE.Group();
    g.add(mesh(geo(`${key}-body`, () => solid(splineShape(def.body)))));
    const legGeo = geo(`${key}-leg`, () => solid(splineShape(def.leg), 0.08));
    const legs = def.legs.map(([x, y, z, phase]) => { const p = pivot(x, y, mesh(legGeo, z)); p.userData.phase = phase; g.add(p); return p; });
    return { g, legs, swing: (t) => legs.forEach((l) => { l.rotation.z = legSwing * Math.sin(t * stride + l.userData.phase); }) };
  }

  const makers = {
    sauropod() {
      const { g, swing } = legged(SAUROPOD, "sauro", 0.13, 1.05);
      const neck = pivot(SAUROPOD.neckPivot[0], SAUROPOD.neckPivot[1], mesh(geo("sauro-neck", () => solid(splineShape(SAUROPOD.neck)))));
      g.add(neck);
      const ph = Math.random() * 6;
      return { object: g, height: 15, speed: 0.22, animate(t, alert) {
        swing(t + ph);
        neck.rotation.z = 0.05 * Math.sin(t * 0.45 + ph) - 0.04 + alert * 0.3;
        g.position.y = 0.07 * Math.sin((t + ph) * 2.1);
        g.rotation.z = 0.006 * Math.sin((t + ph) * 1.05);
      } };
    },
    theropod() {
      const { g, swing } = legged(THEROPOD, "thero", 0.2, 1.5);
      const headG = new THREE.Group();
      headG.add(mesh(geo("thero-head", () => solid(splineShape(THEROPOD.head), 0.08))));
      const jaw = pivot(1.6, 0.4, mesh(geo("thero-jaw", () => { const j = solid(splineShape(THEROPOD.jaw), 0.06); j.translate(-1.6, -0.4, 0); return j; })));
      headG.add(jaw);
      const head = pivot(THEROPOD.headPivot[0], THEROPOD.headPivot[1], headG);
      g.add(head);
      const arm = mesh(geo("thero-arm", () => solid(splineShape(THEROPOD.arm), 0.05)), 0.3);
      arm.position.set(THEROPOD.armAt[0], THEROPOD.armAt[1], 0.3);
      g.add(arm);
      const ph = Math.random() * 6;
      return { object: g, height: 7, speed: 0.3, animate(t, alert) {
        swing(t + ph);
        head.rotation.z = 0.1 * Math.sin(t * 0.6 + ph) + 0.05 * Math.sin(t * 1.7 + ph) + alert * 0.45;
        jaw.rotation.z = -0.1 - 0.14 * Math.max(0, Math.sin(t * 0.8 + ph)) - alert * 0.12;
        arm.rotation.z = 0.15 * Math.sin(t * 1.3 + ph);
        g.position.y = 0.09 * Math.sin((t + ph) * 3.0);
        g.rotation.z = 0.02 * Math.sin((t + ph) * 1.5) + alert * 0.05;
      } };
    },
    mammoth() {
      const { g, swing } = legged(MAMMOTH, "mam", 0.14, 1.25);
      g.add(mesh(geo("mam-tusk", () => solid(splineShape(MAMMOTH.tusk), 0.05, 0.3)), 0.45));
      const tail = pivot(MAMMOTH.tailAt[0], MAMMOTH.tailAt[1], mesh(geo("mam-tail", () => solid(splineShape(MAMMOTH.tail), 0.04, 0.3))));
      g.add(tail);
      const ph = Math.random() * 6;
      return { object: g, height: 6.2, speed: 0.2, animate(t, alert) {
        swing(t + ph);
        tail.rotation.z = 0.35 * Math.sin(t * 1.4 + ph);
        g.position.y = 0.05 * Math.sin((t + ph) * 2.5);
        g.rotation.z = 0.012 * Math.sin((t + ph) * 1.25) + alert * 0.04;
      } };
    },
    bird() {
      const g = new THREE.Group();
      g.add(mesh(geo("bird", () => new THREE.ShapeGeometry(splineShape(BIRD), 5))));
      const ph = Math.random() * 6, rate = 5 + Math.random() * 2;
      return { object: g, height: 1, speed: 0, animate(t) { g.scale.y = Math.abs(g.scale.x) * (0.25 + 0.95 * Math.sin(t * rate + ph)); } };
    },
    city() {
      const g = new THREE.Group();
      const sky = geo("city", () => { const { shape, windows } = skylineShape(rng(7)); const s = solid(shape, 0.3, 1); s.userData.windows = windows; return s; });
      g.add(mesh(sky));
      // lit windows: one merged quad geometry, HDR warm so they sparkle through the bloom
      const wGeo = geo("city-win", () => {
        const w = sky.userData.windows, pos = new Float32Array(w.length * 18);
        w.forEach(([x, y], i) => { const a = 0.75, b = 1.2; pos.set([x, y, 0, x + a, y, 0, x + a, y + b, 0, x, y, 0, x + a, y + b, 0, x, y + b, 0], i * 18); });
        const bg = new THREE.BufferGeometry();
        bg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        return bg;
      });
      const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.7), transparent: true, opacity: 1 });
      cache.set(`mat-${cache.size}`, winMat);
      const win = new THREE.Mesh(wGeo, winMat);
      win.position.z = 0.9;
      g.add(win);
      return { object: g, height: 130, speed: 0, windows: win, animate(t, alert, lights = 1) {
        win.visible = lights > 0.02;
        winMat.opacity = lights * (0.9 + 0.1 * Math.sin(t * 3.1));
      } };
    },
    ruins() {
      const g = new THREE.Group();
      const r = rng(21);
      const defs = [[-70, 13, 60, 0.07], [-38, 9, 34, -0.05], [-12, 16, 86, 0.03], [22, 11, 48, -0.09], [52, 14, 70, 0.05], [84, 8, 30, 0.12], [-102, 10, 26, -0.1]];
      const sway = [];
      defs.forEach(([x, w, h, lean], i) => {
        const m = mesh(geo(`ruin-${i}`, () => solid(ruinTower(r, w, h), 0.25, 1)), -i * 0.6);
        m.position.x = x; m.rotation.z = lean;
        g.add(m);
        const b = mesh(geo(`bush-${i}`, () => solid(bushShape(r, w * 2.1, 5 + r() * 5), 0.15, 0.6)), 1.5);
        b.position.x = x + (r() - 0.5) * 6;
        g.add(b); sway.push(b);
      });
      return { object: g, height: 86, speed: 0, animate(t) { sway.forEach((b, i) => { b.rotation.z = 0.025 * Math.sin(t * 0.9 + i * 1.7); b.scale.y = 1 + 0.03 * Math.sin(t * 1.3 + i); }); } };
    },
    volcano() {
      const g = new THREE.Group();
      g.add(mesh(geo("volcano", () => solid(polyShape(VOLCANO), 0.5, 2))));
      return { object: g, height: 207, speed: 0, animate() {} };
    },
  };

  return {
    make(name) { return makers[name] ? makers[name]() : null; },
    treeGeometry(kind) { return geo(`tree-${kind}`, () => new THREE.ShapeGeometry(kind === "conifer" ? polyShape(CONIFER) : splineShape(ACACIA), 4)); },
    dispose() { cache.forEach((g) => g.dispose()); cache.clear(); },
  };
}
