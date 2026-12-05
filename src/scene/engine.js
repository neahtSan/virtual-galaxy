// Cinematic 3D Earth engine.
// Public API: createEngine(canvas) -> { setPlanet, setCamera, setMarker, setMoon, setSun, impact, flyby, reset, dispose }
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { DEFAULT_PLANET } from "@/game/data.js";
import { createGround } from "@/scene/ground.js";
import {
  earthShader, cloudShader, atmosphereShader, moonShader, starShader, trailShader, vignetteShader,
  bakeVert, bakeInitFrag, bakeBlurFrag, bakeCombineFrag, bakeNoiseFrag, bakeMoonFrag,
} from "@/scene/shaders.js";

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Tiny tween: an array of numbers eased toward a target. A new set() starts from the current value.
function makeAnim(init) {
  const a = { v: init.slice(), from: init.slice(), to: init.slice(), t: 1, d: 0 };
  a.set = (to, seconds) => {
    a.from = a.v.slice();
    a.to = to.slice();
    if (!(seconds > 0)) { a.v = to.slice(); a.t = 1; } else { a.t = 0; a.d = seconds; }
  };
  a.update = (dt) => {
    if (a.t >= 1) return;
    a.t = Math.min(1, a.t + dt / a.d);
    const e = ease(a.t);
    for (let i = 0; i < a.v.length; i++) a.v[i] = a.from[i] + (a.to[i] - a.from[i]) * e;
  };
  return a;
}

const PLANET_KEYS = ["ocean", "ice", "vegetation", "desert", "clouds", "lava"];
const SHOTS = ["idle", "wide", "zoom_pole", "zoom_equator", "moon", "push_in", "zoom_place", "night"];
const SUN_DIR = new THREE.Vector3(0.8, 0.36, 0.5).normalize();
const SUN_AZ = Math.atan2(SUN_DIR.z, SUN_DIR.x);
const TILT = 0.36;
const MOON_DIST = 3.2;
const BLOOM_BASE = 0.42;
const SPIN_RATE = 0.028;
const MAX_PIXEL_RATIO = 1.5;
const TEXTURE_BASE = `${import.meta.env.BASE_URL || "/"}textures/`;

function planetToArray(planet, fallback) {
  const out = fallback.slice();
  if (!planet) return out;
  PLANET_KEYS.forEach((k, i) => {
    const n = Number(planet[k]);
    if (Number.isFinite(n)) out[i] = clamp01(n);
  });
  if (typeof planet.atmosphereColor === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(planet.atmosphereColor.trim())) {
    const c = new THREE.Color(planet.atmosphereColor.trim());
    out[6] = c.r; out[7] = c.g; out[8] = c.b;
  }
  return out;
}

// { lat, lon } in degrees -> unit vector in Earth's own (unrotated) frame, matching the equirect maps
function geoToLocal(focus, out) {
  const lat = Number(focus && focus.lat), lon = Number(focus && focus.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const la = THREE.MathUtils.degToRad(Math.max(-90, Math.min(90, lat))), lo = THREE.MathUtils.degToRad(lon);
  return out.set(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
}

// tileable value noise for the close-range detail layer (generated once on the CPU)
function makeDetailTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const acc = new Float32Array(size * size);
  let amp = 0.5;
  for (let cells = 8; cells <= 64; cells *= 2) {
    const g = new Float32Array(cells * cells);
    for (let i = 0; i < g.length; i++) g[i] = Math.random();
    const s = cells / size;
    for (let y = 0; y < size; y++) {
      const fy = y * s, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const fx = x * s, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const a = g[(y0 % cells) * cells + (x0 % cells)], b = g[(y0 % cells) * cells + ((x0 + 1) % cells)];
        const c = g[((y0 + 1) % cells) * cells + (x0 % cells)], d = g[((y0 + 1) % cells) * cells + ((x0 + 1) % cells)];
        acc[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    amp *= 0.5;
  }
  for (let i = 0; i < acc.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round((acc[i] / 0.9375) * 255)));
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v; data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function createEngine(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 2000);
  const disposables = [];

  // ---------- one-off bakes (noise atlas, moon surface, later the pseudo height field)
  const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bakeScene = new THREE.Scene();
  const bakeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  bakeQuad.frustumCulled = false;
  bakeScene.add(bakeQuad);
  disposables.push(bakeQuad.geometry);
  function bake(fragmentShader, uniforms, target) {
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: bakeVert, fragmentShader, blending: THREE.NoBlending, depthTest: false, depthWrite: false });
    bakeQuad.material = mat;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(bakeScene, bakeCam);
    renderer.setRenderTarget(prev);
    mat.dispose();
  }
  function makeRT(w, h, type, mipmaps) {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping,
      magFilter: THREE.LinearFilter, minFilter: mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, generateMipmaps: !!mipmaps,
    });
    disposables.push(rt);
    return rt;
  }
  const noiseRT = makeRT(2048, 1024, THREE.UnsignedByteType, true);
  bake(bakeNoiseFrag, {}, noiseRT);
  const moonRT = makeRT(2048, 1024, THREE.HalfFloatType, false);
  bake(bakeMoonFrag, {}, moonRT);
  const heightRT = makeRT(512, 256, THREE.HalfFloatType, false);
  const detailTex = makeDetailTexture();
  disposables.push(detailTex);
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat);
  blank.needsUpdate = true;
  disposables.push(blank);

  // ---------- shared uniforms
  const defaults = planetToArray(DEFAULT_PLANET, [0.7, 0.12, 0.55, 0.2, 0.5, 0, 0.3, 0.65, 1]);
  const U = {
    uOcean: { value: defaults[0] }, uIce: { value: defaults[1] }, uVegetation: { value: defaults[2] },
    uDesert: { value: defaults[3] }, uClouds: { value: defaults[4] }, uLava: { value: defaults[5] },
    uAtmosphereColor: { value: new THREE.Color(defaults[6], defaults[7], defaults[8]) },
    uSunDir: { value: SUN_DIR.clone() }, uSunBrightness: { value: 1 }, uTime: { value: 0 },
    uImpactDir: { value: new THREE.Vector3(0, 1, 0) }, uImpactRadius: { value: 0 },
    uImpactStrength: { value: 0 }, uImpactGlow: { value: 0 },
    uMarkerDir: { value: new THREE.Vector3(0, 1, 0) }, uMarker: { value: 0 },
    uFade: { value: 0 }, uDetail: { value: 0 },
    tDay: { value: blank }, tSpec: { value: blank }, tNormal: { value: blank }, tLights: { value: blank },
    tClouds: { value: blank }, tHeight: { value: heightRT.texture }, tNoise: { value: noiseRT.texture }, tDetail: { value: detailTex },
  };

  // ---------- Earth, clouds, atmosphere
  const tilt = new THREE.Group();
  tilt.rotation.z = TILT;
  scene.add(tilt);
  const tiltQ = new THREE.Quaternion().setFromEuler(tilt.rotation);
  const tiltQInv = tiltQ.clone().invert();
  const sunLocal = SUN_DIR.clone().applyQuaternion(tiltQInv);
  const sunAzLocal = Math.atan2(sunLocal.z, sunLocal.x);

  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, 128, 64),
    new THREE.ShaderMaterial({ uniforms: U, ...earthShader, transparent: true }),
  );
  earth.visible = false;
  tilt.add(earth);

  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(1.012, 96, 48),
    new THREE.ShaderMaterial({ uniforms: U, ...cloudShader, transparent: true, depthWrite: false }),
  );
  clouds.renderOrder = 1;
  clouds.visible = false;
  tilt.add(clouds);

  const ATMO_R = 1.16;
  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(ATMO_R, 64, 32),
    new THREE.ShaderMaterial({
      uniforms: { uSunDir: U.uSunDir, uAtmosphereColor: U.uAtmosphereColor, uSunBrightness: U.uSunBrightness, uOuter: { value: ATMO_R } },
      ...atmosphereShader, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }),
  );
  atmosphere.renderOrder = 2;
  scene.add(atmosphere);

  // Earth spin: free-running, or tweened the shortest way so a focused place faces the sun and camera
  // local azimuth of a point at longitude lon after a spin of s is (-lon - s); Asia faces the idle camera at start
  let spin = -THREE.MathUtils.degToRad(100) - (sunAzLocal + 0.9);
  let cloudDrift = 1.0;
  const spinRateA = makeAnim([1]);
  const spinTw = { active: false, from: 0, delta: 0, t: 0, d: 1 };
  const focusLocal = new THREE.Vector3(1, 0, 0);
  const focusWorld = new THREE.Vector3(1, 0, 0);
  let hasFocus = false;
  const earthQ = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  function updateEarthQ() {
    earthQ.setFromAxisAngle(yAxis, spin).premultiply(tiltQ);
  }

  // ---------- textures (async): the scene renders right away, the planet fades in when they arrive
  let disposed = false, ready = false;
  const fadeA = makeAnim([0]);
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const load = (file, srgb) => new Promise((resolve, reject) => {
    loader.load(TEXTURE_BASE + file, (t) => {
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = maxAniso;
      resolve(t);
    }, undefined, () => reject(new Error(`texture failed: ${file}`)));
  });
  Promise.all([
    load("earth_atmos_2048.jpg", true), load("earth_specular_2048.jpg", false), load("earth_normal_2048.jpg", false),
    load("earth_lights_2048.png", true), load("earth_clouds_1024.png", false),
  ]).then((tex) => {
    if (disposed) { tex.forEach((t) => t.dispose()); return; }
    disposables.push(...tex);
    const [day, spec, normal, lights, cloudMap] = tex;
    tex.forEach((t) => renderer.initTexture(t));
    // pseudo height: blur the land mask into a coast-distance-like field (narrow + wide), mountains from the normal map
    const a = makeRT(512, 256, THREE.HalfFloatType, false), b = makeRT(512, 256, THREE.HalfFloatType, false), n = makeRT(512, 256, THREE.HalfFloatType, false);
    const blur = (src, dst, dx, dy) => bake(bakeBlurFrag, { tSrc: { value: src.texture }, uDir: { value: new THREE.Vector2(dx / 512, dy / 256) } }, dst);
    bake(bakeInitFrag, { tSpec: { value: spec }, tNormal: { value: normal } }, a);
    blur(a, b, 1, 0); blur(b, a, 0, 1); blur(a, b, 2, 0); blur(b, n, 0, 2);
    blur(n, a, 4, 0); blur(a, b, 0, 4); blur(b, a, 8, 0); blur(a, b, 0, 8);
    bake(bakeCombineFrag, { tWide: { value: b.texture }, tNarrow: { value: n.texture } }, heightRT);
    [a, b, n].forEach((rt) => rt.dispose());
    U.tDay.value = day; U.tSpec.value = spec; U.tNormal.value = normal; U.tLights.value = lights; U.tClouds.value = cloudMap;
    earth.visible = clouds.visible = true;
    ready = true;
    fadeA.set([1], 1.4);
  }).catch((err) => console.error("[engine]", err));

  // ---------- Moon
  const moonU = { uSunDir: U.uSunDir, uSunBrightness: U.uSunBrightness, uOpacity: { value: 1 }, tMoon: { value: moonRT.texture } };
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 48, 24),
    new THREE.ShaderMaterial({ uniforms: moonU, ...moonShader, transparent: true }),
  );
  scene.add(moon);
  const moonPos = new THREE.Vector3();
  const moonAzAt = (T) => SUN_AZ - 0.9 - 0.012 * T;
  function updateMoonPos(T) {
    const az = moonAzAt(T);
    // Inclined orbit, lowest where the idle camera lives so it never photobombs the frame.
    const y = -Math.sin(0.25) * Math.cos(az - (SUN_AZ + 0.75)) * MOON_DIST;
    const r = Math.sqrt(MOON_DIST * MOON_DIST - y * y);
    moonPos.set(Math.cos(az) * r, y, Math.sin(az) * r);
  }

  // ---------- Stars
  const STAR_N = 4500;
  const sPos = new Float32Array(STAR_N * 3), sCol = new Float32Array(STAR_N * 3);
  const sSize = new Float32Array(STAR_N), sPhase = new Float32Array(STAR_N);
  const bandQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.0, 0.4, 0.5));
  const tmp = new THREE.Vector3();
  const tints = [[1, 1, 1], [0.75, 0.84, 1], [1, 0.9, 0.72], [1, 0.76, 0.6], [0.85, 0.9, 1]];
  for (let i = 0; i < STAR_N; i++) {
    const u = Math.random() * 2 - 1, phi = Math.random() * Math.PI * 2;
    // 40% of the stars hug a tilted band for a faint Milky Way feel
    const y = i % 5 < 2 ? u * Math.abs(u) * 0.35 : u;
    const r = Math.sqrt(1 - y * y);
    tmp.set(r * Math.cos(phi), y, r * Math.sin(phi)).applyQuaternion(bandQ).multiplyScalar(600);
    sPos.set([tmp.x, tmp.y, tmp.z], i * 3);
    const m = Math.pow(Math.random(), 5);
    sSize[i] = 1.2 + m * 3.2 + Math.random() * 0.8;
    const b = 0.22 + m * 1.5 + Math.random() * 0.25;
    const tint = tints[(Math.random() * tints.length) | 0];
    sCol.set([tint[0] * b, tint[1] * b, tint[2] * b], i * 3);
    sPhase[i] = Math.random();
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  starGeo.setAttribute("aColor", new THREE.BufferAttribute(sCol, 3));
  starGeo.setAttribute("aSize", new THREE.BufferAttribute(sSize, 1));
  starGeo.setAttribute("aPhase", new THREE.BufferAttribute(sPhase, 1));
  const starU = { uTime: U.uTime, uPixelRatio: { value: 1 } };
  const stars = new THREE.Points(starGeo, new THREE.ShaderMaterial({
    uniforms: starU, ...starShader, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  stars.frustumCulled = false;
  stars.renderOrder = -2;
  scene.add(stars);

  // ---------- Sun disc (canvas gradient)
  const sc = document.createElement("canvas");
  sc.width = sc.height = 256;
  const g2 = sc.getContext("2d");
  const grad = g2.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.06, "rgba(255,250,235,1)");
  grad.addColorStop(0.12, "rgba(255,225,170,0.45)");
  grad.addColorStop(0.35, "rgba(255,190,110,0.10)");
  grad.addColorStop(1, "rgba(255,160,80,0)");
  g2.fillStyle = grad;
  g2.fillRect(0, 0, 256, 256);
  const sunTex = new THREE.CanvasTexture(sc);
  sunTex.colorSpace = THREE.SRGBColorSpace;
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sunTex, color: new THREE.Color(5, 4.6, 4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  sun.position.copy(SUN_DIR).multiplyScalar(500);
  sun.renderOrder = -1;
  scene.add(sun);

  // ---------- Asteroid (shared by impact and flyby)
  const asteroid = new THREE.Group();
  const trailGeo = new THREE.ConeGeometry(0.028, 1.8, 16, 1, true);
  trailGeo.translate(0, 0.9, 0);
  const trailU = { uIntensity: { value: 1 } };
  const trail = new THREE.Mesh(trailGeo, new THREE.ShaderMaterial({
    uniforms: trailU, ...trailShader, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 4.5, 2) }));
  asteroid.add(trail, head);
  asteroid.visible = false;
  asteroid.renderOrder = 3;
  scene.add(asteroid);

  // ---------- Post
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), BLOOM_BASE, 0.6, 1.0);
  composer.addPass(bloom);
  const vignette = new ShaderPass(vignetteShader);
  composer.addPass(vignette);
  vignette.uniforms.tNoise.value = detailTex;
  vignette.uniforms.uHazeCol.value = new THREE.Color(0.74, 0.77, 0.82);

  // ---------- ground scene: built on first use, swapped into the render pass only while the haze wipe covers the frame
  const HAZE_WHITE = new THREE.Color(0.74, 0.77, 0.82);
  const gs = { ground: null, on: false, target: false, phase: "idle", haze: 0, pending: null, up: 1, down: 1, hold: 0 };
  const diveA = makeAnim([0]);
  let viewW = 1, viewH = 1, viewPr = 1;
  composer.addPass(new OutputPass());

  function resize() {
    const w = window.innerWidth || 1, h = window.innerHeight || 1;
    const pr = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    // MSAA only when the pixel count is low (1x displays such as the projector); HiDPI relies on the shader edge AA
    const samples = pr <= 1 ? 4 : 0;
    [composer.renderTarget1, composer.renderTarget2].forEach((t) => {
      if (t.samples !== samples) { t.samples = samples; t.dispose(); }
    });
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    bloom.setSize(Math.ceil(w * pr * 0.5), Math.ceil(h * pr * 0.5)); // bloom chain at half resolution
    starU.uPixelRatio.value = pr * Math.max(1, h / 900);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    viewW = w; viewH = h; viewPr = pr;
    if (gs.ground) gs.ground.setViewport(w, h, pr);
  }
  window.addEventListener("resize", resize);
  resize();

  // ---------- animated state
  const planetA = makeAnim(defaults);
  const moonA = makeAnim([1]);
  const sunA = makeAnim([1]);
  const markerA = makeAnim([0]);
  const markerLocal = new THREE.Vector3(1, 0, 0);

  // ---------- camera shots: each returns a live pose (position, look-at, up) that keeps drifting
  const IDLE_C = 0.75, IDLE_AMP = 0.55, IDLE_W = 0.045;
  const cam = {
    shot: "idle", t: 0, p: { phase: 0.45 }, k: 1, d: 0,
    fromPos: new THREE.Vector3(), fromTgt: new THREE.Vector3(), fromUp: new THREE.Vector3(0, 1, 0),
    pos: new THREE.Vector3(), tgt: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0),
  };
  const livePos = new THREE.Vector3(), liveTgt = new THREE.Vector3(), liveUp = new THREE.Vector3(0, 1, 0);
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);

  function shotPose(name, t, p, pos, tgt, up) {
    up.copy(UP);
    switch (name) {
      case "wide": {
        const az = Math.atan2(moonPos.z, moonPos.x) + p.sign * 1.9 + 0.05 * Math.sin(t * 0.07);
        pos.set(Math.cos(az), 0.2 + 0.03 * Math.sin(t * 0.05), Math.sin(az)).normalize().multiplyScalar(5 + 0.15 * Math.sin(t * 0.04));
        tgt.copy(moonPos).multiplyScalar(0.28);
        break;
      }
      case "zoom_pole": {
        const a = sunAzLocal + 0.25 + 0.7 * Math.sin(t * 0.03), el = 1.02;
        pos.set(Math.cos(el) * Math.cos(a), Math.sin(el), Math.cos(el) * Math.sin(a)).multiplyScalar(1.9 - 0.06 * Math.sin(t * 0.05)).applyQuaternion(tiltQ);
        tgt.set(0, 0.55, 0).applyQuaternion(tiltQ);
        break;
      }
      case "zoom_equator": {
        const a = sunAzLocal - 0.55 + 0.6 * Math.sin(t * 0.03);
        pos.set(Math.cos(a), 0.1, Math.sin(a)).normalize().multiplyScalar(1.7).applyQuaternion(tiltQ);
        tgt.set(Math.cos(a + 0.75), 0.02, Math.sin(a + 0.75)).multiplyScalar(0.9).applyQuaternion(tiltQ);
        break;
      }
      case "moon": {
        v1.copy(moonPos).normalize();
        v2.crossVectors(UP, v1).normalize();
        pos.copy(moonPos).addScaledVector(v1, 0.95 + 0.05 * Math.sin(t * 0.06))
          .addScaledVector(v2, p.sign * (0.5 + 0.08 * Math.sin(t * 0.09))).addScaledVector(UP, 0.24);
        tgt.copy(moonPos).multiplyScalar(0.12);
        break;
      }
      case "push_in": {
        const az = p.az + t * 0.012;
        const d = 2.4 + 1.8 * Math.exp(-t / 7.5) - 0.12 * (1 - Math.exp(-Math.max(0, t - 20) / 40));
        pos.set(Math.cos(az) * Math.cos(p.el), Math.sin(p.el), Math.sin(az) * Math.cos(p.el)).multiplyScalar(d);
        tgt.set(0, 0, 0);
        break;
      }
      case "zoom_place": {
        // hover ~0.6 above the surface, off to the sunward side, looking down across the place at the horizon
        const P = focusWorld;
        v1.copy(SUN_DIR).addScaledVector(P, -SUN_DIR.dot(P));
        if (v1.lengthSq() < 1e-4) v1.crossVectors(P, UP);
        v1.normalize();
        v2.crossVectors(P, v1);
        const psi = 0.7 + 0.45 * Math.sin(t * 0.05);
        v3.copy(v1).multiplyScalar(Math.cos(psi)).addScaledVector(v2, Math.sin(psi));
        const beta = 0.38, r = 1.62 + 0.04 * Math.sin(t * 0.07);
        pos.copy(P).multiplyScalar(Math.cos(beta)).addScaledVector(v3, Math.sin(beta)).multiplyScalar(r);
        tgt.copy(P).multiplyScalar(0.99);
        up.copy(pos).normalize();
        break;
      }
      case "night": { // test/bonus shot: the dark side with city lights
        const az = SUN_AZ + 2.75 + 0.1 * Math.sin(t * 0.04);
        pos.set(Math.cos(az), 0.12, Math.sin(az)).normalize().multiplyScalar(3.2);
        tgt.set(0, 0, 0);
        break;
      }
      default: {
        const az = SUN_AZ + IDLE_C + IDLE_AMP * Math.sin(p.phase + t * IDLE_W);
        const el = 0.2 + 0.04 * Math.sin(t * 0.05);
        pos.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(3.6);
        tgt.set(0, 0, 0);
      }
    }
  }

  function releaseFocus() {
    if (!hasFocus && !spinTw.active) return;
    hasFocus = false;
    spinTw.active = false;
    spinRateA.set([1], 2.5); // idle spin eases back in
  }

  function setCamera(shot, seconds = 3, focus) {
    if (!SHOTS.includes(shot)) { console.warn(`[engine] unknown camera shot "${shot}"`); return; }
    if (gs.target) exitGround(Math.min(2, Math.max(1, seconds))); // an orbit shot asked for while on the ground: leave through the haze
    const p = {};
    if (shot === "zoom_place") {
      if (!geoToLocal(focus, focusLocal)) {
        if (!hasFocus && markerA.to[0] > 0) focusLocal.copy(markerLocal);
        else if (!hasFocus) { console.warn("[engine] zoom_place needs { lat, lon }"); return; }
      }
      hasFocus = true;
      // rotate Earth the shortest way so the place sits on the sunlit, camera-facing side
      const lon = Math.atan2(-focusLocal.z, focusLocal.x);
      const delta = wrapPi(-lon - (sunAzLocal + 0.45) - spin);
      spinRateA.set([0], 0);
      if (seconds > 0) { spinTw.active = true; spinTw.from = spin; spinTw.delta = delta; spinTw.t = 0; spinTw.d = seconds; }
      else { spinTw.active = false; spin += delta; }
      updateEarthQ();
      focusWorld.copy(focusLocal).applyQuaternion(earthQ);
    } else {
      releaseFocus();
    }
    cam.fromPos.copy(cam.pos);
    cam.fromTgt.copy(cam.tgt);
    cam.fromUp.copy(cam.up);
    const az = Math.atan2(cam.pos.z, cam.pos.x);
    if (shot === "idle") {
      p.phase = Math.asin(Math.max(-1, Math.min(1, wrapPi(az - SUN_AZ - IDLE_C) / IDLE_AMP)));
    } else if (shot === "push_in") {
      // keep the current side if it is sunlit enough, otherwise swing to the idle sweet spot
      const rel = wrapPi(az - SUN_AZ);
      p.az = Math.abs(rel) < 1.35 ? az : SUN_AZ + IDLE_C;
      p.el = 0.18;
    } else if (shot === "wide") {
      const mAz = Math.atan2(moonPos.z, moonPos.x);
      p.sign = Math.cos(mAz + 1.9 - SUN_AZ) >= Math.cos(mAz - 1.9 - SUN_AZ) ? 1 : -1;
    } else if (shot === "moon") {
      v1.copy(moonPos).normalize();
      v2.crossVectors(UP, v1);
      p.sign = v2.dot(SUN_DIR) >= 0 ? -1 : 1; // sit on the shadow side so Earth's lit limb is past the Moon
    }
    cam.shot = shot; cam.p = p; cam.t = 0;
    if (seconds > 0) { cam.k = 0; cam.d = seconds; } else { cam.k = 1; }
  }

  function updateCamera(dt) {
    cam.t += dt;
    shotPose(cam.shot, cam.t, cam.p, livePos, liveTgt, liveUp);
    if (cam.k < 1) {
      cam.k = Math.min(1, cam.k + dt / cam.d);
      const e = ease(cam.k);
      // interpolate direction and distance separately so the camera arcs around the planet, never through it
      const r0 = cam.fromPos.length(), r1 = livePos.length();
      v1.copy(cam.fromPos).divideScalar(r0 || 1);
      v2.copy(livePos).divideScalar(r1 || 1);
      let th = Math.acos(Math.max(-1, Math.min(1, v1.dot(v2))));
      if (th > 3.0) { v1.addScaledVector(UP, 0.2).normalize(); th = Math.acos(Math.max(-1, Math.min(1, v1.dot(v2)))); }
      if (th < 1e-3) v3.copy(v2);
      else {
        const s = Math.sin(th) || 1;
        v3.copy(v1).multiplyScalar(Math.sin((1 - e) * th) / s).addScaledVector(v2, Math.sin(e * th) / s).normalize();
      }
      let r = r0 + (r1 - r0) * e;
      // long swings get a little extra altitude mid-flight
      r += Math.sin(e * Math.PI) * Math.min(1.2, th * 0.35);
      cam.pos.copy(v3).multiplyScalar(Math.max(r, 1.45));
      cam.tgt.lerpVectors(cam.fromTgt, liveTgt, e);
      cam.up.lerpVectors(cam.fromUp, liveUp, e).normalize();
    } else {
      cam.pos.copy(livePos);
      cam.tgt.copy(liveTgt);
      cam.up.copy(liveUp);
    }
  }

  // ---------- asteroid: impact and near-miss flyby
  const rock = { mode: null, t: 0, start: new THREE.Vector3(), end: new THREE.Vector3() };
  const ring = { active: false, t: 0, localDir: new THREE.Vector3() };
  const FLY = 1.2, FLYBY = 2.5;
  let flash = 0, shake = 0, flyShake = 0;

  function aimRock(scale) {
    v1.subVectors(rock.end, rock.start).normalize().negate();
    asteroid.quaternion.setFromUnitVectors(UP, v1);
    asteroid.scale.setScalar(scale);
    asteroid.position.copy(rock.start);
    asteroid.visible = true;
    rock.t = 0;
  }

  function impact() {
    camera.updateMatrixWorld();
    const camDir = v1.copy(cam.pos).normalize();
    const right = v2.setFromMatrixColumn(camera.matrixWorld, 0);
    const up = v3.setFromMatrixColumn(camera.matrixWorld, 1);
    // aim at the visible disc centre as seen from the camera, nudged up-right
    const toCentre = new THREE.Vector3().copy(cam.tgt).sub(cam.pos).normalize();
    const b = -cam.pos.dot(toCentre);
    const closest = new THREE.Vector3().copy(cam.pos).addScaledVector(toCentre, b);
    const dir = closest.length() < 0.8 ? closest.addScaledVector(camDir, 1).normalize() : camDir.clone();
    dir.addScaledVector(right, 0.22).addScaledVector(up, 0.12).normalize();
    rock.end.copy(dir);
    // enters over the camera's shoulder (just outside the frame edge) and dives away into the planet
    rock.start.copy(cam.pos).addScaledVector(toCentre, 1.7).addScaledVector(right, 1.3).addScaledVector(up, 0.72);
    if (rock.start.length() < 1.35) rock.start.setLength(1.35);
    rock.mode = "impact";
    ring.active = false;
    U.uImpactStrength.value = 0; U.uImpactGlow.value = 0; U.uImpactRadius.value = 0;
    aimRock(1);
  }

  function flyby() {
    camera.updateMatrixWorld();
    const camDir = new THREE.Vector3().copy(cam.pos).normalize();
    const right = v2.setFromMatrixColumn(camera.matrixWorld, 0);
    const up = v3.setFromMatrixColumn(camera.matrixWorld, 1);
    const fwd = new THREE.Vector3().copy(cam.tgt).sub(cam.pos).normalize();
    // closest approach: skimming the atmosphere above the limb as seen from the camera
    const M = new THREE.Vector3();
    if (cam.pos.length() > 2.2) M.copy(camDir).multiplyScalar(0.45).addScaledVector(up, 0.9).normalize().multiplyScalar(1.17);
    else { M.copy(cam.pos).addScaledVector(fwd, 0.9).addScaledVector(up, 0.25); if (M.length() < 1.13) M.setLength(1.13); }
    const v = new THREE.Vector3().copy(right).multiplyScalar(-1).addScaledVector(fwd, 0.38).addScaledVector(up, -0.08).normalize();
    // keep the whole line clear of the planet
    const along = M.dot(v);
    const miss = Math.sqrt(Math.max(0, M.lengthSq() - along * along));
    if (miss < 1.1) M.addScaledVector(v1.copy(M).addScaledVector(v, -along).normalize(), 1.1 - miss);
    rock.start.copy(M).addScaledVector(v, -3.4);
    rock.end.copy(M).addScaledVector(v, 4.2);
    rock.mode = "flyby";
    aimRock(1.7);
  }

  function updateRock(dt) {
    flash *= Math.exp(-dt * 3.2);
    shake *= Math.exp(-dt * 2.4);
    if (flash < 0.001) flash = 0;
    if (shake < 0.001) shake = 0;
    flyShake = 0;
    if (rock.mode === "impact") {
      rock.t += dt;
      const k = rock.t / FLY;
      if (k < 1) {
        asteroid.position.lerpVectors(rock.start, rock.end, k * (0.55 + 0.45 * k));
        trail.scale.set(1, 0.5 + k * 1.1, 1);
        trailU.uIntensity.value = 0.5 + k;
      } else {
        rock.mode = null;
        asteroid.visible = false;
        flash = 1; shake = 1;
        ring.active = true; ring.t = 0;
        ring.localDir.copy(rock.end).applyQuaternion(earthQ.clone().invert());
      }
    } else if (rock.mode === "flyby") {
      rock.t += dt;
      const k = rock.t / FLYBY;
      if (k < 1) {
        asteroid.position.lerpVectors(rock.start, rock.end, k);
        trail.scale.set(1, 1.5, 1);
        trailU.uIntensity.value = 1.3 * Math.min(1, k * 8, (1 - k) * 6);
        flyShake = 0.22 * Math.exp(-Math.pow((k - 0.45) / 0.16, 2));
      } else { rock.mode = null; asteroid.visible = false; }
    }
    if (ring.active) {
      ring.t += dt;
      const tau = ring.t, LIFE = 4.5;
      U.uImpactDir.value.copy(ring.localDir).applyQuaternion(earthQ).normalize();
      U.uImpactRadius.value = 0.04 + 1.9 * (1 - Math.exp(-tau * 0.42));
      U.uImpactStrength.value = Math.pow(Math.max(0, 1 - tau / LIFE), 1.4);
      U.uImpactGlow.value = Math.exp(-tau / 5);
      if (tau > 24) clearImpact();
    }
  }
  function clearImpact() {
    ring.active = false;
    U.uImpactGlow.value = 0; U.uImpactStrength.value = 0;
  }

  // ---------- frame loop
  let raf = 0, last = performance.now(), T = 0;
  const lookM = new THREE.Vector3();
  const mixWhite = (base, B) => base * B + Math.max(0, B - 1) * 1.6;

  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    T += dt;
    U.uTime.value = T;

    planetA.update(dt); moonA.update(dt); sunA.update(dt); markerA.update(dt); fadeA.update(dt); spinRateA.update(dt);
    const pv = planetA.v;
    U.uOcean.value = pv[0]; U.uIce.value = pv[1]; U.uVegetation.value = pv[2];
    U.uDesert.value = pv[3]; U.uClouds.value = pv[4]; U.uLava.value = pv[5];
    U.uAtmosphereColor.value.setRGB(pv[6], pv[7], pv[8]);
    U.uFade.value = fadeA.v[0];

    const B = sunA.v[0];
    U.uSunBrightness.value = B;
    const sunScale = 110 * (0.55 + 0.45 * B) * (1 + Math.max(0, B - 1) * 1.2);
    sun.scale.set(sunScale, sunScale, 1);
    sun.material.color.setRGB(5 * B, 4.6 * B, mixWhite(4, B));

    // Earth spin: free-running, paused while a place is focused, tweened when flying to one
    if (spinTw.active) {
      spinTw.t = Math.min(1, spinTw.t + dt / spinTw.d);
      spin = spinTw.from + spinTw.delta * ease(spinTw.t);
      if (spinTw.t >= 1) spinTw.active = false;
    } else {
      spin += dt * SPIN_RATE * spinRateA.v[0];
    }
    cloudDrift += dt * 0.006;
    earth.rotation.y = spin;
    clouds.rotation.y = spin + cloudDrift;
    updateEarthQ();
    if (hasFocus) focusWorld.copy(focusLocal).applyQuaternion(earthQ);
    U.uMarker.value = markerA.v[0];
    U.uMarkerDir.value.copy(markerLocal).applyQuaternion(earthQ).normalize();

    updateMoonPos(T);
    const m = moonA.v[0];
    moon.visible = m > 0.002;
    moon.position.copy(moonPos);
    moon.scale.setScalar(Math.max(0.001, m));
    moon.rotation.y = -Math.atan2(moonPos.z, moonPos.x);
    moonU.uOpacity.value = m;

    updateCamera(dt);
    updateRock(dt);
    updateGround(dt);

    camera.position.copy(cam.pos);
    if (diveA.v[0] > 0.0005) camera.position.multiplyScalar(1 + (1.27 / Math.max(1.27, cam.pos.length()) - 1) * diveA.v[0]); // dive toward the surface
    camera.up.copy(cam.up);
    lookM.copy(cam.tgt);
    const sh = Math.max(shake, flyShake);
    if (sh > 0) {
      const s = sh * 0.055 * Math.min(1, cam.pos.length() / 3.6);
      camera.position.x += s * Math.sin(T * 61.0);
      camera.position.y += s * Math.sin(T * 47.3 + 1.3);
      camera.position.z += s * Math.sin(T * 53.7 + 2.1);
      lookM.x += s * 0.6 * Math.sin(T * 39.1 + 0.7);
      lookM.y += s * 0.6 * Math.sin(T * 43.9 + 4.2);
    }
    camera.lookAt(lookM);
    U.uDetail.value = clamp01((2.7 - cam.pos.length()) / 0.9);

    const harsh = Math.max(0, B - 1);
    bloom.strength = BLOOM_BASE * Math.min(1, 0.4 + 0.6 * B) + harsh * 0.55 + flash * 1.6;
    bloom.threshold = 1.0 - Math.min(0.25, harsh * 0.3);
    vignette.uniforms.uFlash.value = flash * flash * 2.2;
    vignette.uniforms.uShimmer.value = 0;
    if (gs.on) {
      const gp = gs.ground.post;
      bloom.strength = gp.bloom; bloom.threshold = gp.threshold;
      vignette.uniforms.uFlash.value = gp.flash; vignette.uniforms.uShimmer.value = gp.shimmer;
    }
    vignette.uniforms.uHaze.value = gs.haze;
    vignette.uniforms.uT.value = T;

    composer.render(dt);
  }

  // ---------- ground transitions: haze up, swap scenes under full cover, haze down
  function startWipe(pending, up, down) {
    gs.pending = pending; gs.phase = "up";
    gs.up = Math.max(0.25, up); gs.down = Math.max(0.35, down);
  }
  function enterGround(groundCfg, planet, seconds = 2.5) {
    const s = Number.isFinite(Number(seconds)) ? Math.max(0.8, Number(seconds)) : 2.5;
    const up = gs.on ? Math.min(0.7, s * 0.3) : s * 0.6;
    if (planet) planetA.set(planetToArray(planet, planetA.to), up);
    gs.target = true;
    if (!gs.on) diveA.set([1], up);
    startWipe({ enter: groundCfg || {} }, up, gs.on ? 0.7 : s * 0.4);
  }
  function exitGround(seconds = 2) {
    if (!gs.target && !gs.on) return;
    const s = Number.isFinite(Number(seconds)) ? Math.max(0.8, Number(seconds)) : 2;
    gs.target = false;
    startWipe({ exit: true }, s * 0.4, s * 0.6);
  }
  function updateGround(dt) {
    diveA.update(dt);
    const hc = vignette.uniforms.uHazeCol.value;
    if (gs.phase === "up") {
      gs.haze = Math.min(1, gs.haze + dt / gs.up);
      hc.lerp(HAZE_WHITE, 1 - Math.exp(-dt * 6));
      if (gs.haze >= 1) {
        const p = gs.pending; gs.pending = null;
        if (p && p.enter) {
          try {
            if (!gs.ground) { gs.ground = createGround(detailTex); gs.ground.setViewport(viewW, viewH, viewPr); gs.ground.warm(renderer); }
            gs.ground.configure(p.enter, gs.down + 1.5);
            gs.on = true;
            renderPass.scene = gs.ground.scene; renderPass.camera = gs.ground.camera;
          } catch (err) { console.error("[engine] ground scene failed, staying in orbit", err); gs.on = false; gs.target = false; }
        }
        if (!gs.on || (p && p.exit)) {
          gs.on = false;
          renderPass.scene = scene; renderPass.camera = camera;
          diveA.set([1], 0); diveA.set([0], gs.down + 1.2); // come back rising away from the surface
        }
        gs.phase = "hold"; gs.hold = 0;
      }
    } else if (gs.phase === "hold") {
      // a few fully covered frames absorb the swap (and any shader compile) and let the haze drift to the new sky colour
      if (++gs.hold > 4) gs.phase = "down";
    } else if (gs.phase === "down") {
      gs.haze = Math.max(0, gs.haze - dt / gs.down);
      if (gs.haze <= 0) gs.phase = "idle";
    }
    if (gs.on) {
      gs.ground.update(dt, planetA.v);
      if (gs.phase !== "up") hc.lerp(gs.ground.hazeColor, 1 - Math.exp(-dt * 5));
    }
  }

  // initial pose
  updateMoonPos(0);
  updateEarthQ();
  shotPose(cam.shot, 0, cam.p, cam.pos, cam.tgt, cam.up);
  raf = requestAnimationFrame(frame);

  function setMarker(focus) {
    if (focus && geoToLocal(focus, markerLocal)) markerA.set([1], 0.6);
    else markerA.set([0], 0.4);
  }

  // ---------- public API
  return {
    setPlanet(planet, seconds = 2) { planetA.set(planetToArray(planet, planetA.to), seconds); },
    setCamera,
    enterGround,
    exitGround,
    isOnGround: () => gs.target,
    setMarker,
    setMoon(visible, seconds = 2) { moonA.set([visible ? 1 : 0], seconds); },
    setSun(brightness, seconds = 2) {
      const b = Number(brightness);
      sunA.set([Number.isFinite(b) ? Math.min(3, Math.max(0, b)) : 1], seconds);
    },
    impact,
    flyby,
    reset(seconds = 1.5) {
      if (gs.target || gs.on) exitGround(Math.max(1, seconds));
      planetA.set(defaults, seconds);
      moonA.set([1], seconds);
      sunA.set([1], seconds);
      setMarker(null);
      rock.mode = null; asteroid.visible = false;
      clearImpact();
      flash = 0; shake = 0;
      setCamera("idle", seconds); // also releases any focused place and resumes the spin
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
      });
      if (gs.ground) gs.ground.dispose();
      disposables.forEach((d) => d.dispose());
      composer.dispose();
      rt.dispose();
      renderer.dispose();
    },
    // test hook (scene-test.html only): live numbers for continuity checks
    _debug() {
      return {
        onGround: gs.on, groundTarget: gs.target, haze: gs.haze, phase: gs.phase, ground: gs.ground ? gs.ground.config() : null, mem: { ...renderer.info.memory, programs: renderer.info.programs.length },
        ready, shot: cam.shot, pos: camera.position.toArray(), tgt: lookM.toArray(), up: cam.up.toArray(), fov: camera.fov,
        bloom: bloom.strength, threshold: bloom.threshold, flash, spin, fade: fadeA.v[0],
        gpu: (() => { const gl = renderer.getContext(); const e = gl.getExtension("WEBGL_debug_renderer_info"); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : "unknown"; })(),
        size: [renderer.domElement.width, renderer.domElement.height],
      };
    },
  };
}
