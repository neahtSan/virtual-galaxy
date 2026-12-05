// Ground-level scene: a low drone shot over procedural terrain with silhouetted subjects and sky events.
// Everything is allocated once in createGround(); configure() only rewrites buffers and toggles visibility, so scene changes cannot leak.
import * as THREE from "three";
import { createSilhouetteKit } from "@/scene/silhouettes.js";
import { skyShader, terrainShader, liquidShader, silhouetteShader, treeShader, particleShader, plumeShader, meteorTailShader, bombShader } from "@/scene/groundShaders.js";

export const GROUND_DEFAULTS = { terrain: "plains", time: "day", subject: "none", event: "none" };
const SUBJECTS = ["none", "sauropod", "theropod", "mammoth", "bird_flock", "city", "ruins"];
const EVENTS = ["none", "meteor_miss", "meteor_impact", "no_moon", "big_sun", "aurora", "storm", "eruption"];

// ---------------------------------------------------------------- noise
function hash(ix, iz) {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function vn(x, z) {
  const x0 = Math.floor(x), z0 = Math.floor(z), tx = x - x0, tz = z - z0;
  const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
  const a = hash(x0, z0), b = hash(x0 + 1, z0), c = hash(x0, z0 + 1), d = hash(x0 + 1, z0 + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vn(x, z); n += a; a *= 0.5; x = x * 2.03 + 17.1; z = z * 2.03 + 5.3; }
  return s / n;
}
function ridged(x, z, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { const r = 1 - Math.abs(2 * vn(x, z) - 1); s += a * r * r; n += a; a *= 0.5; x = x * 2.03 + 9.7; z = z * 2.03 + 3.1; }
  return s / n;
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const gauss = (x, w) => Math.exp(-(x * x) / (w * w));

// ---------------------------------------------------------------- terrain types
// Camera glides from z = 50 toward z = -10 near x = 0 looking down -Z; subjects stand on the "stage" ridge at z = -112.
const STAGE_Z = -112;
const corridor = (x, z) => sm(75, 25, Math.abs(x)) * sm(-75, -20, z);
const stage = (x, z) => gauss(z - STAGE_Z - 9 * Math.sin(x / 120), 30 + 10 * vn(x / 70, 9.1)) * sm(420, 250, Math.abs(x));
const stageY = (x) => 8.5 + 6 * (vn(x / 110, 3.3) - 0.5) + 3.5 * (vn(x / 23, 7.7) - 0.5);

const TERRAINS = {
  plains: { flood: 30, tree: "acacia", strata: 0, fn(x, z) {
    const k = corridor(x, z);
    const roll = (fbm(x / 240, z / 240) - 0.5) * 28;
    const far = Math.max(sm(-380, -1150, z), sm(500, 950, Math.abs(x)) * 0.7);
    let h = 3 + roll * (1 - 0.75 * k) + Math.pow(ridged(x / 520 + 3, z / 520), 1.5) * 210 * far;
    h -= 10.5 * gauss(z + 40, 38) * gauss(x + 40, 200); // lake between the camera and the stage
    return mix(h, stageY(x), stage(x, z));
  } },
  mountains: { flood: 110, tree: "conifer", strata: 0.25, fn(x, z) {
    const k = corridor(x, z);
    const d = Math.abs(x - 26 * Math.sin(z / 85) - 13 * Math.sin(z / 33 + 1));
    const wall = Math.max(sm(55, 430, d + 90 * (fbm(x / 300, z / 300) - 0.5)), sm(-260, -950, z) * 0.9);
    let h = 2.5 + (fbm(x / 120, z / 120) - 0.5) * 14 * (1 - k) + (Math.pow(ridged(x / 430, z / 430, 5), 1.7) * 330 + 22) * wall;
    h -= 6.5 * gauss(d, 15 + 14 * vn(z / 55, 4.2)) * (1 - wall); // river along the valley
    return mix(h, stageY(x), stage(x, z) * (1 - wall));
  } },
  coast: { flood: 24, tree: "conifer", strata: 0.1, fn(x, z) {
    const k = corridor(x, z);
    const land = sm(110, -110, x + 0.12 * z + 80 * (fbm(x / 260, z / 260) - 0.5));
    let h = (fbm(x / 200, z / 200) - 0.5) * 14 * (1 - 0.7 * k) * land + 20 * land - 10;
    h += Math.pow(ridged(x / 380 + 1, z / 380), 1.6) * 150 * sm(-170, -620, x) ; // headland on the left
    return mix(h, Math.max(h, stageY(x) - 4), stage(x, z) * land);
  } },
  canyon: { flood: 80, tree: "acacia", strata: 1, fn(x, z) {
    const k = corridor(x, z);
    const d = Math.abs(x - 22 * Math.sin(z / 190));
    const width = 78 + 70 * sm(-450, -1100, z);
    const wall = sm(width, width + 75, d + 40 * (fbm(x / 120, z / 120, 3) - 0.5));
    let c = wall * (92 + 44 * fbm(x / 400, z / 400));
    const q = c / 17, f = q - Math.floor(q);
    c = mix(c, (Math.floor(q) + sm(0.55, 1, f)) * 17, 0.72); // terraced strata
    const floor = 2.5 + (fbm(x / 90, z / 90) - 0.5) * 9 * (1 - k) - 6 * gauss(d, 20);
    return mix(floor, stageY(x) - 2, stage(x, z) * (1 - wall)) + c;
  } },
  islands: { flood: 14, tree: "conifer", strata: 0.2, fn(x, z) {
    const k = corridor(x, z);
    const n = fbm(x / 330 + 7, z / 330);
    const isl = sm(0.55, 0.78, n) * (1 - k);
    let h = -9 + 9.5 * sm(0.42, 0.56, n) * (1 - k) + isl * (26 + 190 * Math.pow(ridged(x / 210, z / 210, 3), 1.4));
    return mix(h, Math.max(h, stageY(x) - 5), stage(x, z) * sm(250, 120, Math.abs(x)));
  } },
};

// ---------------------------------------------------------------- times of day
// az is measured from straight ahead (-Z) toward +X, el above the horizon, both in degrees
const TIMES = {
  dawn: { el: 4, az: 20, zen: [0.13, 0.2, 0.42], hor: [0.9, 0.58, 0.5], glow: [1.1, 0.6, 0.3], sun: [1.5, 0.85, 0.5], amb: [0.17, 0.17, 0.24], disc: 1, stars: 0.15, moon: 0, fog: 1.25, lights: 0.35, bloom: 0.5 },
  day: { el: 23, az: -13, zen: [0.07, 0.25, 0.7], hor: [0.55, 0.72, 0.92], glow: [0.45, 0.42, 0.3], sun: [1.5, 1.4, 1.2], amb: [0.28, 0.34, 0.45], disc: 1, stars: 0, moon: 0, fog: 0.8, lights: 0, bloom: 0.34 },
  dusk: { el: 3.5, az: -15, zen: [0.045, 0.06, 0.2], hor: [0.8, 0.33, 0.13], glow: [1.1, 0.45, 0.12], sun: [1.6, 0.7, 0.3], amb: [0.13, 0.11, 0.17], disc: 1, stars: 0.25, moon: 0, fog: 1.1, lights: 1, bloom: 0.42 },
  night: { el: 22, az: 22, zen: [0.004, 0.008, 0.024], hor: [0.025, 0.045, 0.09], glow: [0.05, 0.07, 0.12], sun: [0.16, 0.2, 0.3], amb: [0.02, 0.028, 0.045], disc: 0, stars: 1, moon: 1, fog: 0.9, lights: 1, bloom: 0.5 },
};
const dirFrom = (az, el, out) => {
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

// [x, z, scale, facing]
const HERDS = {
  sauropod: [[-80, -104, 1.9, 1], [-30, -117, 1.45, 1], [24, -108, 2.2, 1], [86, -120, 1.15, 1], [132, -113, 1.7, 1]],
  theropod: [[-34, -108, 3.4, 1], [66, -118, 2.5, -1]],
  mammoth: [[-76, -106, 3.2, 1], [-36, -115, 2.6, 1], [2, -108, 1.7, 1], [44, -112, 3.4, 1], [100, -119, 2.8, 1]],
};
const LANDMARKS = { city: [20, -640, 1.5], ruins: [10, -270, 1.3] };
const VOLCANO_AT = [250, -1150, 1.5];
const IMPACT_AT = new THREE.Vector3(-430, 10, -1500);

export function createGround(noiseTex) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 1, 9000);
  const disposables = [];
  const own = (o) => { disposables.push(o); return o; };

  // ---------- shared uniforms
  const G = { tNoise: { value: noiseTex } };
  "uTime uFogDen uFlashL uWaterY uSnowY uLavaY uLavaMix uIce uVeg uDesert uLava uClouds uStars uMoon uAurora uStorm uSunSize uSunDisc uShockR uShockI uSkyBurn uBleach uHmax uStrata"
    .split(" ").forEach((k) => { G[k] = { value: 0 }; });
  "uSunDir uSunCol uAmb uZenith uHorizon uGlowCol uMeteorDir uMeteorCol uMoonDir uImpactPos".split(" ").forEach((k) => { G[k] = { value: new THREE.Vector3() }; });
  G.uSunSize.value = 1;
  G.uImpactPos.value.copy(IMPACT_AT);
  const mat = (shader, extra = {}, opts = {}) => own(new THREE.ShaderMaterial({ uniforms: { ...G, ...extra }, vertexShader: shader.vertexShader, fragmentShader: shader.fragmentShader, ...opts }));

  // ---------- sky
  const sky = new THREE.Mesh(own(new THREE.SphereGeometry(1, 32, 16)), mat(skyShader, {}, { side: THREE.BackSide, depthWrite: false }));
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  // ---------- terrain: one grid, denser near the camera, heights rewritten per terrain type
  const NX = 210, NZ = 210;
  const tGeo = own(new THREE.BufferGeometry());
  const tPos = new Float32Array((NX + 1) * (NZ + 1) * 3);
  {
    const idx = [];
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const u = (i / NX) * 2 - 1, v = j / NZ, o = (j * (NX + 1) + i) * 3;
      tPos[o] = Math.sign(u) * Math.pow(Math.abs(u), 1.7) * 1150;
      tPos[o + 2] = 130 - 1950 * Math.pow(v, 1.7);
      if (i < NX && j < NZ) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    }
    tGeo.setIndex(idx);
    tGeo.setAttribute("position", new THREE.BufferAttribute(tPos, 3));
  }
  const terrain = new THREE.Mesh(tGeo, mat(terrainShader));
  terrain.frustumCulled = false;
  scene.add(terrain);

  const liquid = new THREE.Mesh(own(new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2)), mat(liquidShader));
  liquid.frustumCulled = false;
  scene.add(liquid);

  // ---------- silhouettes
  const silMat = mat(silhouetteShader, { uTint: { value: new THREE.Color(0.012, 0.011, 0.013) } }, { side: THREE.DoubleSide });
  const kit = createSilhouetteKit(silMat);
  const pool = {}; // subject name -> [{ ent, holder, x, z, s, dir }]
  function spawn(kind, x, z, s, dir = 1) {
    const ent = kit.make(kind);
    const holder = new THREE.Group();
    holder.add(ent.object);
    holder.scale.setScalar(s);
    holder.rotation.y = dir < 0 ? Math.PI : 0;
    holder.visible = false;
    scene.add(holder);
    return { ent, holder, x, z, s, dir, x0: x };
  }
  function ensure(name) {
    if (pool[name]) return pool[name];
    let list = [];
    if (HERDS[name]) list = HERDS[name].map(([x, z, s, d]) => spawn(name, x, z, s, d));
    else if (LANDMARKS[name]) { const [x, z, s] = LANDMARKS[name]; list = [spawn(name, x, z, s)]; }
    else if (name === "volcano") list = [spawn("volcano", ...VOLCANO_AT)];
    else if (name === "bird_flock") {
      for (let i = 0; i < 34; i++) {
        const second = i >= 22, n = second ? i - 22 : i, side = n % 2 ? 1 : -1, k = Math.ceil(n / 2);
        const b = spawn("bird", 0, 0, 5.5 + Math.random() * 2.5);
        b.off = [-k * 13 + (Math.random() - 0.5) * 3 + (second ? 330 : 0), side * k * 3.6 + (Math.random() - 0.5) * 2 + (second ? 34 : 0), side * k * 5 + (second ? -90 : 0)];
        b.ph = Math.random() * 6;
        list.push(b);
      }
    }
    pool[name] = list;
    return list;
  }

  // ---------- trees
  const TREES = 1500;
  const aRnd = new THREE.InstancedBufferAttribute(new Float32Array(TREES).map(() => Math.random()), 1);
  ["conifer", "acacia"].forEach((k) => kit.treeGeometry(k).setAttribute("aRnd", aRnd));
  const trees = new THREE.InstancedMesh(kit.treeGeometry("acacia"), mat(treeShader, {}, { side: THREE.DoubleSide }), TREES);
  trees.frustumCulled = false;
  scene.add(trees);

  // ---------- weather particles
  const PN = 3500;
  const pGeo = own(new THREE.BufferGeometry());
  pGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PN * 3).map(() => Math.random()), 3));
  pGeo.setAttribute("aRnd", new THREE.BufferAttribute(new Float32Array(PN).map(() => Math.random()), 1));
  const PU = { uPSize: { value: 40 }, uPScale: { value: 1 }, uPSway: { value: 1 }, uPVel: { value: new THREE.Vector3() }, uPBox: { value: new THREE.Vector3(90, 60, 90) }, uPColor: { value: new THREE.Color() }, uPAlpha: { value: 0 }, uPStreak: { value: 0 } };
  const particles = new THREE.Points(pGeo, mat(particleShader, PU, { transparent: true, depthWrite: false }));
  particles.frustumCulled = false; particles.renderOrder = 8;
  scene.add(particles);

  // ---------- plumes (impact fireball, smoke column) and the meteor
  const quad = own(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
  const plumeU = { uGrow: { value: 0 }, uHeat: { value: 0 }, uMode: { value: 0 }, uAlpha: { value: 1 } };
  const domeU = { uGrow: { value: 0 }, uHeat: { value: 0 }, uMode: { value: 1 }, uAlpha: { value: 1 } };
  const plume = new THREE.Mesh(quad, mat(plumeShader, plumeU, { transparent: true, depthWrite: false }));
  const dome = new THREE.Mesh(quad, mat(plumeShader, domeU, { transparent: true, depthWrite: false }));
  plume.renderOrder = 5; dome.renderOrder = 4;
  plume.frustumCulled = dome.frustumCulled = false;
  scene.add(plume, dome);

  const tailU = { tNoise: G.tNoise, uTime: G.uTime, uI: { value: 0 } };
  const tail = new THREE.Mesh(own(new THREE.PlaneGeometry(1, 1).translate(-0.5, 0, 0)), own(new THREE.ShaderMaterial({ uniforms: tailU, ...meteorTailShader, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
  tail.matrixAutoUpdate = false; tail.frustumCulled = false; tail.renderOrder = 6;
  const head = new THREE.Mesh(own(new THREE.CircleGeometry(1, 24)), own(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  head.renderOrder = 7; head.frustumCulled = false;
  scene.add(tail, head);

  const BN = 90;
  const bGeo = own(new THREE.BufferGeometry());
  bGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BN * 3), 3));
  bGeo.setAttribute("aVel", new THREE.BufferAttribute(new Float32Array(BN * 3).map((_, i) => (i % 3 === 1 ? 70 + Math.random() * 75 : (Math.random() - 0.5) * (i % 3 === 0 ? 80 : 10))), 3));
  bGeo.setAttribute("aRnd", new THREE.BufferAttribute(new Float32Array(BN).map(() => Math.random()), 1));
  const bombs = new THREE.Points(bGeo, mat(bombShader, { uPScale: PU.uPScale }, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  bombs.frustumCulled = false; bombs.renderOrder = 6;
  scene.add(bombs);

  // ---------- state
  let cfg = { ...GROUND_DEFAULTS }, type = TERRAINS.plains, H = type.fn, hmax = 100;
  let T = 0, camT = 0, camY = 8, alert = 0, flashL = 0, strikeIn = 2, strike2 = -1, flockX = -260;
  const ev = { name: "none", t: 0 };
  const post = { bloom: 0.5, threshold: 1, flash: 0, shimmer: 0 };
  const hazeColor = new THREE.Color(0.7, 0.75, 0.8);
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
  const mPos = new THREE.Vector3(), mDir = new THREE.Vector3();
  const atmDefault = new THREE.Color("#4da6ff");
  const lum = (v) => v.x * 0.3 + v.y * 0.55 + v.z * 0.15;

  function buildTerrain() {
    hmax = 1;
    for (let o = 0; o < tPos.length; o += 3) { const h = H(tPos[o], tPos[o + 2]); tPos[o + 1] = h; if (h > hmax) hmax = h; }
    tGeo.attributes.position.needsUpdate = true;
    tGeo.computeVertexNormals();
    // trees: seeded scatter, kept off the camera corridor and the stage so the silhouettes stay readable
    let s = 12345, n = 0;
    const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    trees.geometry = kit.treeGeometry(type.tree);
    const big = type.tree === "conifer" ? 1.5 : 1.25;
    for (let tries = 0; tries < 9000 && n < TREES; tries++) {
      const x = (r() - 0.5) * 1300, z = 70 - r() * r() * 1100, sc = (0.7 + r() * 0.9) * big;
      if (Math.abs(x) < 24 && z > -75) continue;
      if (z > STAGE_Z - 34 && Math.abs(x) < 330) continue;
      if (fbm(x / 140 + 40, z / 140, 2) < 0.42) continue; // groves, not an even carpet
      const h = H(x, z);
      if (h < 0.9 || h > (type.strata === 1 ? 14 : hmax * 0.6 + 20) || Math.abs(H(x + 4, z) - h) > 3.2 || Math.abs(H(x, z + 4) - h) > 3.2) continue;
      trees.setMatrixAt(n++, tmpM.compose(v1.set(x, h - 0.4, z), tmpQ.identity(), v2.set(sc * (r() < 0.5 ? -1 : 1), sc * (0.85 + r() * 0.4), 1)));
    }
    trees.count = n;
    trees.instanceMatrix.needsUpdate = true;
  }

  function configure(next, delay = 2.5) {
    const c = next || {};
    cfg = {
      terrain: TERRAINS[c.terrain] ? c.terrain : GROUND_DEFAULTS.terrain,
      time: TIMES[c.time] ? c.time : GROUND_DEFAULTS.time,
      subject: SUBJECTS.includes(c.subject) ? c.subject : GROUND_DEFAULTS.subject,
      event: EVENTS.includes(c.event) ? c.event : GROUND_DEFAULTS.event,
    };
    // events that only read against a dark or a bright sky override the clock
    if (cfg.event === "aurora" || cfg.event === "no_moon") cfg.time = "night";
    if (cfg.event === "big_sun" && cfg.time === "night") cfg.time = "day";
    const changed = TERRAINS[cfg.terrain] !== type || !tGeo.attributes.normal;
    type = TERRAINS[cfg.terrain]; H = type.fn;
    if (changed) buildTerrain();
    G.uStrata.value = type.strata;
    G.uHmax.value = hmax;

    Object.values(pool).forEach((list) => list.forEach((e) => { e.holder.visible = false; e.x = e.x0; }));
    if (cfg.subject !== "none") ensure(cfg.subject).forEach((e) => { e.holder.visible = true; });
    if (cfg.event === "eruption") ensure("volcano").forEach((e) => { e.holder.visible = true; });

    ev.name = cfg.event; ev.t = -delay;
    camT = 0; alert = 0; flashL = 0; strikeIn = 1.2; strike2 = -1; flockX = -260;
    camY = NaN; // snap on the next update
    tail.visible = head.visible = plume.visible = dome.visible = bombs.visible = false;
    G.uShockI.value = 0; G.uSkyBurn.value = 0; G.uMeteorCol.value.set(0, 0, 0);
    if (cfg.event === "eruption") {
      const [vx, vz, vs] = VOLCANO_AT, top = Math.max(H(vx, vz), 0) - 12 + 196 * vs;
      plume.position.set(vx, top - 30, vz - 6); plume.scale.set(560, 900, 1);
      bombs.position.set(vx, top, vz - 4);
      plume.visible = bombs.visible = true;
    } else if (cfg.event === "meteor_impact") {
      plume.position.set(IMPACT_AT.x, -20, IMPACT_AT.z); plume.scale.set(1000, 1250, 1);
      dome.position.set(IMPACT_AT.x, -20, IMPACT_AT.z + 8); dome.scale.set(1500, 750, 1);
    }
  }

  function placeMeteor(p, d, I, len, width) {
    tail.visible = head.visible = I > 0.003;
    if (!tail.visible) { G.uMeteorCol.value.set(0, 0, 0); return; }
    v1.copy(d).normalize();
    v2.copy(camera.position).sub(p).normalize();
    v3.crossVectors(v1, v2).normalize();
    v4.crossVectors(v1, v3);
    tail.matrix.makeBasis(v1.multiplyScalar(len), v3.multiplyScalar(width), v4).setPosition(p);
    head.position.copy(p); head.quaternion.copy(camera.quaternion); head.scale.setScalar(width * 0.13);
    head.material.color.setRGB(6 * I, 5 * I, 3.6 * I);
    tailU.uI.value = I;
    G.uMeteorDir.value.copy(p).sub(camera.position).normalize();
    G.uMeteorCol.value.set(1.3, 0.7, 0.34).multiplyScalar(I);
  }

  const zen = new THREE.Vector3(), hor = new THREE.Vector3(), glow = new THREE.Vector3(), sunC = new THREE.Vector3(), amb = new THREE.Vector3(), atm = new THREE.Vector3();

  // pv = [ocean, ice, vegetation, desert, clouds, lava, r, g, b] exactly as the orbit scene animates it
  function update(dt, pv) {
    T += dt; camT += dt; ev.t += dt;
    G.uTime.value = T;
    const [ocean, ice, veg, desert, cloudsP, lava] = pv;
    const tm = TIMES[cfg.time], et = Math.max(0, ev.t), E = ev.name;

    // ----- events -> scalar drivers
    let storm = 0, bigSun = 0, moonK = 1, aurora = 0, embers = 0, shake = 0, burn = 0, wantAlert = 0;
    post.flash = 0;
    if (E === "storm") {
      storm = 0.6 + 0.4 * sm(0, 3, et);
      if (ev.t > 0) {
        strikeIn -= dt;
        if (strikeIn <= 0) { flashL = 1; strike2 = 0.11 + Math.random() * 0.1; strikeIn = 2.2 + Math.random() * 3.8; }
        if (strike2 > 0) { strike2 -= dt; if (strike2 <= 0) flashL = Math.max(flashL, 0.7); }
      }
    } else if (E === "big_sun") bigSun = sm(0, 3.5, et);
    else if (E === "no_moon") moonK = 1 - sm(0, 3, et);
    else if (E === "aurora") aurora = sm(0, 3.5, et);
    flashL *= Math.exp(-dt * 8);

    // ----- sky and light
    zen.fromArray(tm.zen); hor.fromArray(tm.hor); glow.fromArray(tm.glow); sunC.fromArray(tm.sun); amb.fromArray(tm.amb);
    atm.set(pv[6], pv[7], pv[8]);
    const k = Math.min(1, Math.hypot(atm.x - atmDefault.r, atm.y - atmDefault.g, atm.z - atmDefault.b) * 1.4) * 0.85;
    if (k > 0.001) {
      const la = Math.max(lum(atm), 0.06);
      zen.lerp(v1.copy(atm).multiplyScalar(Math.min(4, lum(zen) / la) * 1.15), k);
      hor.lerp(v1.copy(atm).multiplyScalar(Math.min(4, lum(hor) / la)), k * 0.5);
      amb.lerp(v1.copy(atm).multiplyScalar(Math.min(4, lum(amb) / la)), k * 0.35);
    }
    hor.lerp(v1.set(0.86, 0.66, 0.42).multiplyScalar(lum(hor) * 1.5), desert * 0.45); // dusty heat haze
    if (lava > 0.01) {
      zen.lerp(v1.set(0.05, 0.018, 0.015), lava * 0.75);
      hor.lerp(v1.set(0.5, 0.11, 0.03).multiplyScalar(0.5 + lum(hor)), lava * 0.65);
      amb.add(v1.set(0.2, 0.045, 0.01).multiplyScalar(lava));
      sunC.multiplyScalar(1 - lava * 0.45);
    }
    if (storm > 0) {
      const g = lum(hor);
      zen.lerp(v1.setScalar(lum(zen) * 0.35), storm * 0.9);
      hor.lerp(v1.set(g * 0.3, g * 0.32, g * 0.36), storm * 0.9);
      sunC.multiplyScalar(1 - storm * 0.85); amb.multiplyScalar(1 - storm * 0.45); glow.multiplyScalar(1 - storm * 0.9);
    }
    if (bigSun > 0) {
      sunC.lerp(v1.set(1.8, 1.7, 1.5), bigSun); hor.lerp(v1.set(0.85, 0.7, 0.48), bigSun * 0.35);
      zen.lerp(v1.set(0.3, 0.36, 0.48), bigSun * 0.2); glow.lerp(v1.set(0.6, 0.5, 0.3), bigSun);
    }
    if (tm.moon) { sunC.multiplyScalar(moonK); amb.multiplyScalar(0.55 + 0.45 * moonK); glow.multiplyScalar(moonK); hor.multiplyScalar(0.55 + 0.45 * moonK); }
    if (aurora > 0) amb.add(v1.set(0.01, 0.05, 0.03).multiplyScalar(aurora));
    G.uZenith.value.copy(zen); G.uHorizon.value.copy(hor); G.uGlowCol.value.copy(glow); G.uSunCol.value.copy(sunC); G.uAmb.value.copy(amb);
    dirFrom(tm.az, tm.el, G.uSunDir.value);
    G.uMoonDir.value.copy(G.uSunDir.value);
    G.uSunDisc.value = tm.disc * (1 - storm) * (1 + bigSun * 0.5);
    G.uSunSize.value = 1 + bigSun * 2.4;
    G.uMoon.value = tm.moon * moonK * (1 - storm);
    G.uStars.value = tm.stars * (1 + (1 - moonK) * 1.1) * (1 - storm);
    G.uAurora.value = aurora; G.uStorm.value = storm; G.uBleach.value = bigSun * 0.35; G.uFlashL.value = flashL;
    G.uClouds.value = Math.max(cloudsP * (1 - bigSun * 0.6), storm);
    G.uFogDen.value = 0.00105 * tm.fog * (1 + desert * 0.6 + storm * 1.3 + lava * 0.5 + ice * 0.4);
    hazeColor.setRGB(hor.x + glow.x * 0.12, hor.y + glow.y * 0.12, hor.z + glow.z * 0.12);

    // ----- planet -> ground
    const waterY = ocean >= 0.7 ? type.flood * Math.pow((ocean - 0.7) / 0.3, 1.5) : -14 * Math.min(1, (0.7 - ocean) / 0.5);
    const lavaMix = sm(0.08, 0.3, lava), lavaY = mix(-16, 1.2, sm(0.05, 1, lava));
    const level = Math.max(waterY, lavaMix > 0 ? lavaY : -99);
    liquid.position.y = level;
    G.uWaterY.value = level; G.uLavaY.value = level; G.uLavaMix.value = lavaMix;
    G.uSnowY.value = mix(260, -90, Math.pow(ice, 0.6));
    G.uIce.value = ice; G.uVeg.value = veg; G.uDesert.value = desert; G.uLava.value = lava;

    // ----- camera: slow forward glide that eases out before the stage, gentle sway
    const cz = 50 - 62 * (1 - Math.exp(-camT / 45)), cx = 7 * Math.sin(camT * 0.06 + 0.4);
    const want = Math.max(H(cx, cz), H(cx, cz - 14), level) + 6.2;
    camY = Number.isFinite(camY) ? camY + (want - camY) * (1 - Math.exp(-dt * 1.2)) : want;
    camera.position.set(cx, camY + 0.25 * Math.sin(camT * 0.31), cz);

    // ----- sky events
    if (E === "meteor_miss") {
      const s = ev.t >= 0 ? (ev.t % 14) / 6.4 : 2;
      if (s < 1) {
        mPos.set(mix(1750, -1800, s), mix(690, 55, s) + 70 * Math.sin(Math.PI * s), mix(-1250, -1900, s));
        mDir.set(-3550, -635 + 70 * Math.PI * Math.cos(Math.PI * s), -650);
        placeMeteor(mPos, mDir, sm(0, 0.07, s) * sm(1, 0.86, s), 950, 60);
      } else placeMeteor(mPos, mDir, 0, 1, 1);
      wantAlert = s < 1.25 ? 1 : 0;
    } else if (E === "meteor_impact") {
      const FALL = 3.4, ti = ev.t - FALL;
      wantAlert = ev.t > 0.3 ? 1 : 0;
      if (ev.t >= 0 && ti < 0) {
        const s = ev.t / FALL;
        mPos.set(mix(1150, IMPACT_AT.x, s), mix(820, IMPACT_AT.y, s), mix(-1150, IMPACT_AT.z, s));
        placeMeteor(mPos, mDir.set(IMPACT_AT.x - 1150, IMPACT_AT.y - 820, IMPACT_AT.z + 1150), sm(0, 0.1, s) * (1 + s), 560, 70);
      } else if (ti >= 0) {
        tail.visible = head.visible = false;
        plume.visible = dome.visible = true;
        post.flash = 1.5 * Math.exp(-ti * 2.0);
        domeU.uGrow.value = 1 - Math.exp(-ti * 0.55); domeU.uHeat.value = 0.3 + 0.7 * Math.exp(-ti * 0.22);
        plumeU.uGrow.value = sm(0.3, 13, ti) * 0.97; plumeU.uHeat.value = 0.25 + 0.75 * Math.exp(-ti * 0.1);
        const reach = Math.hypot(camera.position.x - IMPACT_AT.x, camera.position.z - IMPACT_AT.z) / 260;
        G.uShockR.value = 260 * ti; G.uShockI.value = sm(0, 1.2, ti) * sm(reach + 4.5, reach + 1.5, ti);
        shake = gauss(ti - reach - 0.4, 1.5) + 0.25 * Math.exp(-ti * 3);
        burn = sm(0, 5, ti) * 0.9;
        embers = sm(reach, reach + 3, ti);
        G.uMeteorDir.value.copy(IMPACT_AT).sub(camera.position).normalize();
        G.uMeteorCol.value.set(1.6, 0.68, 0.24).multiplyScalar(0.3 + 1.6 * Math.exp(-ti * 0.45));
      }
    } else if (E === "eruption") {
      const p = 0.5 + 0.5 * Math.sin(T * 1.1) * Math.sin(T * 0.37);
      plumeU.uGrow.value = 0.9 + 0.05 * Math.sin(T * 0.4); plumeU.uHeat.value = 0.75 + 0.35 * p;
      G.uMeteorDir.value.copy(bombs.position).sub(camera.position).normalize();
      G.uMeteorCol.value.set(1.3, 0.42, 0.1).multiplyScalar(0.28 + 0.14 * p);
      burn = 0.22; embers = 0.5;
    }
    G.uSkyBurn.value = burn;
    alert += (wantAlert - alert) * (1 - Math.exp(-dt * 1.6));

    // shake and look
    const sx = shake * 0.9 * Math.sin(T * 47), sy = shake * 0.9 * Math.sin(T * 61 + 1.3);
    camera.position.x += sx; camera.position.y += sy;
    camera.lookAt(camera.position.x + Math.sin(camT * 0.045) * 4.5 - sx * 0.5, camera.position.y + 9.5 + sy * 0.4, camera.position.z - 100);

    // ----- subjects
    const list = cfg.subject !== "none" ? pool[cfg.subject] : null;
    if (list && cfg.subject === "bird_flock") {
      flockX += dt * 17; if (flockX > 700) flockX = -700;
      list.forEach((b) => {
        b.holder.position.set(flockX + b.off[0], Math.max(camY + 44, level + 50) + b.off[1] + 2.5 * Math.sin(T * 0.7 + b.ph), -190 + b.off[2]);
        b.ent.animate(T, 0);
      });
    } else if (list) {
      list.forEach((e) => {
        if (e.ent.speed) e.x = Math.max(-260, Math.min(260, e.x + e.ent.speed * e.s * e.dir * dt)); // ponytail: herds stop at the stage edge after a few minutes, loop them if scenes ever run that long
        const h = H(e.x, e.z);
        e.holder.position.set(e.x, Math.max(h, level - e.ent.height * e.s * 0.3) - 0.5 * e.s * (e.ent.speed ? 0.5 : 4), e.z);
        e.ent.animate(T, alert, tm.lights * (1 - bigSun));
      });
    }
    if (E === "eruption") { const e = pool.volcano[0]; e.holder.position.set(e.x, Math.max(H(e.x, e.z), 0) - 12, e.z); }

    // ----- weather particles: rain beats embers beats snow
    const snow = sm(0.4, 0.7, ice), emb = Math.max(embers, sm(0.25, 0.6, lava));
    const light = Math.min(1.2, lum(amb) * 1.6 + lum(sunC) * 0.35 + flashL);
    if (storm > 0.3) {
      PU.uPVel.value.set(-14, -95, 0); PU.uPSize.value = 170; PU.uPSway.value = 0; PU.uPStreak.value = 1;
      PU.uPColor.value.setRGB(0.6 * light + 0.08, 0.65 * light + 0.09, 0.75 * light + 0.1); PU.uPAlpha.value = 0.4 * storm; PU.uPBox.value.set(70, 50, 70);
    } else if (emb > 0.01) {
      PU.uPVel.value.set(3, 5.5, 1); PU.uPSize.value = 42; PU.uPSway.value = 2.5; PU.uPStreak.value = 0;
      PU.uPColor.value.setRGB(3.6, 1.1, 0.18); PU.uPAlpha.value = emb; PU.uPBox.value.set(110, 60, 110);
    } else {
      PU.uPVel.value.set(-3.5, -7.5, 0.5); PU.uPSize.value = 46; PU.uPSway.value = 1.6; PU.uPStreak.value = 0;
      PU.uPColor.value.setRGB(0.95 * light, 0.97 * light, light); PU.uPAlpha.value = snow * 0.9; PU.uPBox.value.set(90, 60, 90);
    }
    particles.visible = PU.uPAlpha.value > 0.005;

    post.bloom = tm.bloom + bigSun * 0.15 + lava * 0.2 + Math.min(1, post.flash) * 1.2;
    post.threshold = 1.3 - bigSun * 0.15;
    post.shimmer = Math.min(1, bigSun + desert * 0.35 * tm.disc + lava * 0.3);
    post.flash += flashL * 0.05;
  }

  configure(GROUND_DEFAULTS, 0);

  return {
    scene, camera, post, hazeColor, configure, update,
    config: () => ({ ...cfg }),
    setViewport(w, h, pr) { camera.aspect = w / h; camera.updateProjectionMatrix(); PU.uPScale.value = (h * pr) / 900; },
    // compile every program up front so the first meteor or plume does not hitch mid-shot
    warm(renderer) {
      const hidden = [];
      ["sauropod", "city"].forEach(ensure);
      scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
      renderer.compile(scene, camera);
      hidden.forEach((o) => { o.visible = false; });
    },
    dispose() { kit.dispose(); disposables.forEach((d) => d.dispose()); trees.dispose(); },
  };
}
