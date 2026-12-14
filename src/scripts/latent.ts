// "Latent space": one particle cloud that lives behind the whole page.
// It forms the name in the hero, then morphs into a different structure for every section as you scroll.
import * as THREE from 'three';

export const SHAPES = 6; // hero name, sphere, HNSW layers, clusters, attention surface, terrain

type Opts = {
  canvas: HTMLCanvasElement;
  nameZone: HTMLElement;
  column: HTMLElement; // content column used to align the name
  sections: HTMLElement[]; // one per shape, in order
  lines: [string, string];
};

export type Latent = {
  intro: (seconds?: number) => void;
  setMouse: (x: number, y: number, on: boolean) => void;
  burst: () => void;
  stats: () => { intro: number; morph: number; mouse: boolean; dist: number; adv: number };
};

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => {
  let u = 0, v = 0;
  while (!u) u = r();
  while (!v) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

const VERT = /* glsl */ `
  attribute vec4 p0; attribute vec4 p1; attribute vec4 p2; attribute vec4 p3; attribute vec4 p4; attribute vec4 p5;
  attribute vec2 info; // x: random seed, y: 1 = ambient dust
  uniform float uMorph, uTime, uScroll, uIntro, uSize, uPix, uDist, uHalo, uBurst, uCalm;
  uniform vec2 uView;
  uniform vec3 uMouse; // xy world, z = strength
  uniform vec3 uC[6];
  uniform float uSpin[6];
  varying float vColor; varying float vAlpha; varying float vSpark;

  vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
  float h(float n) { return fract(sin(n) * 43758.5453); }

  void main() {
    float r = info.x;
    // staggered morph: every particle leaves a little later than the previous one
    float base = floor(uMorph);
    float f = uMorph - base;
    float lag = r * 0.45;
    float g = smoothstep(lag, lag + 0.55, f);
    float m = base + g;
    float w0 = max(0.0, 1.0 - abs(m)); // how much this particle is currently part of the name

    vec4 P[6]; P[0] = p0; P[1] = p1; P[2] = p2; P[3] = p3; P[4] = p4; P[5] = p5;
    vec3 pos = vec3(0.0); float col = 0.0;
    for (int k = 0; k < 6; k++) {
      float w = max(0.0, 1.0 - abs(m - float(k)));
      if (w <= 0.0) continue;
      vec3 q = rotY(P[k].xyz, uTime * uSpin[k]) + uC[k];
      if (k == 0) q.y += uScroll;
      pos += q * w; col += P[k].w * w;
    }

    // turbulence while travelling between shapes
    float travel = sin(3.14159 * g) * (1.0 - uCalm);
    pos += vec3(sin(r * 91.0 + uTime * 1.1), cos(r * 57.0 + uTime * 0.9), sin(r * 33.0 - uTime)) * travel * 45.0;

    // idle breathing, stronger for dust
    float amp = mix(1.2, 10.0, info.y) * (1.0 - uCalm * 0.7);
    pos += vec3(sin(uTime * 0.3 + r * 40.0), cos(uTime * 0.25 + r * 23.0), sin(uTime * 0.2 + r * 11.0)) * amp;

    // intro: particles start scattered and converge (an optimiser finding the weights)
    vec3 scatter = vec3((h(r * 13.1) - 0.5) * uView.x * 1.6, (h(r * 7.7) - 0.5) * uView.y * 1.6, (h(r * 3.3) - 0.5) * 900.0);
    float it = smoothstep(r * 0.55, r * 0.55 + 0.45, uIntro);
    pos = mix(scatter, pos, it);

    // explosion when weights are re-initialised
    pos += normalize(vec3(h(r * 5.0) - 0.5, h(r * 9.0) - 0.5, h(r * 2.0) - 0.5) + 1e-4) * uBurst * (300.0 + 500.0 * h(r * 17.0));

    // the cursor pushes particles away
    vec2 d = pos.xy - uMouse.xy;
    float dl = length(d);
    float R = 150.0;
    // only the name reacts; the background ignores the cursor
    if (uMouse.z > 0.0 && dl < R && info.y < 0.5) pos.xy += normalize(d + 1e-4) * pow(1.0 - dl / R, 2.0) * 70.0 * uMouse.z * w0;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    float persp = uDist / max(1.0, -mv.z);
    float s = uSize * (0.65 + r * 0.7) * mix(1.0, 0.55, info.y);
    gl_PointSize = s * uPix * persp * mix(1.0, 5.0, uHalo);

    vColor = col;
    vSpark = step(0.985, fract(r * 97.13)) * (0.5 + 0.5 * sin(uTime * 3.0 + r * 50.0)) * w0 * (1.0 - info.y);
    vAlpha = mix(1.0, 0.16, info.y) * clamp(persp, 0.25, 1.4);
  }
`;

const FRAG = /* glsl */ `
  uniform float uOpacity, uHalo;
  varying float vColor; varying float vAlpha; varying float vSpark;
  // six stops, one every 0.2: sky, cobalt, grape, tomato, amber, leaf (amber, not sunflower, so it reads on white).
  // Each shape uses its own stretch of this path (see TMAP), so every section has its own colours.
  vec3 pal(float t) {
    float s = clamp(t, 0.0, 1.0) * 5.0;
    vec3 c = mix(vec3(0.0, 0.698, 0.839), vec3(0.169, 0.349, 1.0), clamp(s, 0.0, 1.0));
    c = mix(c, vec3(0.545, 0.239, 1.0), clamp(s - 1.0, 0.0, 1.0));
    c = mix(c, vec3(1.0, 0.29, 0.18), clamp(s - 2.0, 0.0, 1.0));
    c = mix(c, vec3(0.96, 0.62, 0.0), clamp(s - 3.0, 0.0, 1.0));
    return mix(c, vec3(0.071, 0.69, 0.353), clamp(s - 4.0, 0.0, 1.0));
  }
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = uHalo > 0.5 ? pow(max(0.0, 1.0 - d * 2.0), 2.2) * 0.045 : 1.0 - smoothstep(0.32, 0.5, d);
    if (a <= 0.001) discard;
    vec3 c = mix(pal(clamp(vColor, 0.0, 1.0)), vec3(0.086, 0.082, 0.114), vSpark * 0.8);
    gl_FragColor = vec4(c, a * vAlpha * uOpacity);
  }
`;

export function createLatent(o: Opts): Latent | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new THREE.Scene();
  const FOV = 35;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 20000);
  let W = 0, H = 0, N = 0, D = 1;
  let nameXY = new Float32Array(0); // a sample of the name's letter points, for measuring the cursor's push on the CPU

  const uniforms = {
    uMorph: { value: 0 }, uTime: { value: 0 }, uScroll: { value: 0 }, uIntro: { value: reduced ? 1 : 0 },
    uSize: { value: 2.4 }, uPix: { value: 1 }, uDist: { value: 1 }, uView: { value: new THREE.Vector2() },
    uMouse: { value: new THREE.Vector3(0, 0, 0) }, uBurst: { value: 0 }, uCalm: { value: reduced ? 1 : 0 },
    uC: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
    uSpin: { value: reduced ? [0, 0, 0, 0, 0, 0] : [0, 0.05, 0.03, 0.02, 0, 0.012] },
    uOpacity: { value: 1 }, uHalo: { value: 0 },
  };
  const core = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.NormalBlending });
  const haloUniforms = { ...uniforms, uHalo: { value: 1 } };
  const halo = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: haloUniforms, transparent: true, depthWrite: false, blending: THREE.NormalBlending });
  const geo = new THREE.BufferGeometry();
  const pts = new THREE.Points(geo, core);
  const glow = new THREE.Points(geo, halo);
  pts.frustumCulled = glow.frustumCulled = false;
  scene.add(glow, pts);

  // per-section brightness, so the cloud steps back where there is a lot to read
  const OPACITY = [1, 0.5, 0.3, 0.22, 0.25, 0.4];
  // on narrow screens the About sphere sits directly behind the bio text
  const OPACITY_NARROW = [1, 0.26, 0.3, 0.22, 0.25, 0.4];

  /* ------------------------------ shapes ------------------------------ */
  function nameShape(r: () => number, budget: number) {
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    const c = off.getContext('2d', { willReadFrequently: true })!;
    const font = (s: number) => `850 ${s}px "Hubot Sans Variable", system-ui, sans-serif`;
    c.font = font(100);
    const widest = Math.max(...o.lines.map((l) => c.measureText(l).width));
    const wide = W > 900;
    const cs = getComputedStyle(o.column);
    const padX = o.column.getBoundingClientRect().left + parseFloat(cs.paddingLeft);
    const colW = o.column.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const indent = wide ? colW * 0.08 : 0;
    const zr = o.nameZone.getBoundingClientRect();
    const zTop = zr.top + scrollY, zH = zr.height;
    const fs = Math.min(((colW - indent) / widest) * 100, (zH * 0.86) / 1.62, 300);
    c.font = font(fs);
    c.fillStyle = '#fff';
    const lh = fs * 0.9;
    const y1 = zTop + (zH - (fs * 0.72 + lh)) / 2 + fs * 0.72;
    c.fillText(o.lines[0], padX, y1);
    c.fillText(o.lines[1], padX + indent, y1 + lh);
    const img = c.getImageData(0, 0, W, H).data;
    let gap = Math.max(2, Math.round(fs / 40));
    let cand: [number, number][] = [];
    const collect = () => {
      cand = [];
      for (let y = 0; y < H; y += gap) for (let x = 0; x < W; x += gap) if (img[(y * W + x) * 4 + 3] > 140) cand.push([x, y]);
    };
    collect();
    while (cand.length > budget && gap < 12) { gap++; collect(); }
    // shuffle, then keep at most budget
    for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
    cand.length = Math.min(cand.length, budget);
    const minX = padX, maxX = padX + colW;
    // screen px -> world (y up, origin at viewport centre, at page scroll 0)
    return cand.map(([x, y]) => [x - W / 2, H / 2 - y, (r() - 0.5) * 8, (x - minX) / (maxX - minX)]);
  }

  function sphere(n: number, R: number, r: () => number) {
    const out: number[][] = [];
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2, rad = Math.sqrt(1 - y * y), th = ga * i;
      const x = Math.cos(th) * rad, z = Math.sin(th) * rad;
      const bump = 1 + 0.08 * Math.sin(x * 6 + y * 4) * Math.cos(z * 5) + (r() - 0.5) * 0.05;
      const shell = r() < 0.12 ? 0.55 + r() * 0.3 : 1; // a few points inside: the hidden layers
      out.push([x * R * bump * shell, y * R * bump * shell, z * R * bump * shell, (y + 1) / 2]);
    }
    return out;
  }

  function layers(n: number, Wd: number, r: () => number) {
    const out: number[][] = [];
    const share = [0.5, 0.24, 0.12, 0.05]; // the remaining ~9% become links between layers
    const spacing = Math.min(H * 0.17, 150);
    const tilt = 0.42, ct = Math.cos(tilt), st = Math.sin(tilt);
    const centres: number[][][] = [];
    for (let l = 0; l < 4; l++) centres.push(Array.from({ length: 6 - l }, () => [(r() - 0.5) * Wd * 0.8, (r() - 0.5) * Wd * 0.45]));
    const put = (x: number, y: number, z: number, t: number) => out.push([x, y * ct - z * st, y * st + z * ct, t]);
    for (let l = 0; l < 4; l++) {
      const cnt = Math.floor(n * share[l]);
      const y = (l - 1.5) * spacing;
      for (let i = 0; i < cnt; i++) {
        let x, z;
        if (r() < 0.55) { const c = centres[l][Math.floor(r() * centres[l].length)]; x = c[0] + gauss(r) * Wd * 0.06; z = c[1] + gauss(r) * Wd * 0.05; }
        else { x = (r() - 0.5) * Wd; z = (r() - 0.5) * Wd * 0.55; }
        put(x, y, z, l / 3);
      }
    }
    // vertical links: the greedy descent between layers
    while (out.length < n) {
      const l = Math.floor(r() * 3);
      const c = centres[l + 1][Math.floor(r() * centres[l + 1].length)];
      const t = r();
      put(c[0], (l - 1.5 + t) * spacing, c[1], 1);
    }
    return out;
  }

  function clusters(n: number, S: number, r: () => number) {
    const K = 6, out: number[][] = [];
    const cs = Array.from({ length: K }, (_, k) => {
      const a = (k / K) * Math.PI * 2 + r() * 0.4;
      return [Math.cos(a) * S * (0.55 + r() * 0.35), (r() - 0.5) * S * 0.7, Math.sin(a) * S * 0.6, 0.08 + r() * 0.12];
    });
    for (let i = 0; i < n; i++) {
      const k = i % K, c = cs[k], s = S * c[3];
      out.push([c[0] + gauss(r) * s, c[1] + gauss(r) * s, c[2] + gauss(r) * s, k / (K - 1)]);
    }
    return out;
  }

  function attention(n: number, Wd: number, r: () => number) {
    // a soft "attention map" surface: a grid with a few bright peaks
    const out: number[][] = [];
    const cols = Math.round(Math.sqrt(n * 1.8)), rows = Math.ceil(n / cols);
    const peaks = Array.from({ length: 7 }, () => [r() - 0.5, r() - 0.5, 0.3 + r() * 0.7]);
    const tilt = 1.0, ct = Math.cos(tilt), st = Math.sin(tilt);
    for (let i = 0; i < n; i++) {
      const u = (i % cols) / (cols - 1) - 0.5, v = Math.floor(i / cols) / (rows - 1) - 0.5;
      let hgt = 0;
      for (const p of peaks) hgt += p[2] * Math.exp(-((u - p[0]) ** 2 + (v - p[1]) ** 2) / 0.012);
      const x = u * Wd, z = v * Wd * 0.6, y = hgt * Wd * 0.12;
      out.push([x, y * ct - z * st, y * st + z * ct, Math.min(1, hgt * 0.9)]);
    }
    return out;
  }

  function terrain(n: number, Wd: number, r: () => number) {
    // a ridge with one clear summit: a mountain, or a loss landscape seen upside down
    const out: number[][] = [];
    const cols = Math.round(Math.sqrt(n * 2.2)), rows = Math.ceil(n / cols);
    const tilt = 0.32, ct = Math.cos(tilt), st = Math.sin(tilt);
    const ph = [r() * 6, r() * 6, r() * 6];
    let hmax = 0;
    const raw: number[][] = [];
    for (let i = 0; i < n; i++) {
      const u = (i % cols) / (cols - 1) - 0.5, v = Math.floor(i / cols) / (rows - 1) - 0.5;
      const ridge = Math.exp(-(v * v) / 0.05);
      const summit = 1.4 * Math.exp(-((u - 0.08) ** 2 + (v + 0.02) ** 2) / 0.012);
      const hgt = Math.max(0, ridge * (0.45 + 0.25 * Math.sin(u * 9 + ph[0]) + 0.12 * Math.sin(u * 23 + ph[1])) + summit + 0.05 * Math.sin(u * 40 + v * 30 + ph[2]));
      hmax = Math.max(hmax, hgt);
      raw.push([u, v, hgt]);
    }
    for (const [u, v, hgt] of raw) {
      const x = u * Wd, z = v * Wd * 0.7, y = (hgt / hmax) * Wd * 0.16 - Wd * 0.02;
      out.push([x, y * ct - z * st, y * st + z * ct, hgt / hmax]);
    }
    return out;
  }

  // where each shape sits on the colour path (pal() in FRAG): name cobalt -> grape -> tomato -> amber,
  // sphere sky -> grape, HNSW layers one colour per layer, k-means one colour per cluster (6 clusters = 6 stops),
  // attention grape -> amber, terrain leaf valleys -> amber -> tomato peaks
  const TMAP: ((t: number) => number)[] = [
    (t) => 0.2 + 0.6 * t,
    (t) => 0.4 * t,
    (t) => 0.6 * t,
    (t) => t,
    (t) => 0.4 + 0.4 * t,
    (t) => 1 - 0.4 * t,
  ];
  function build() {
    const r = rng(1337);
    N = W >= 900 ? 14000 : 7000;
    const dustN = Math.floor(N * 0.05), shapeN = N - dustN;
    const mobile = W < 900;
    const S = Math.min(W, H);
    const dust = Array.from({ length: dustN }, () => [(r() - 0.5) * W * 1.5, (r() - 0.5) * H * 1.5, -200 - r() * 900, r()]);
    const name = nameShape(r, shapeN);
    // name may use fewer points than budget: reuse letter points with a small offset so the letters get denser
    const nl = name.length;
    const every = Math.max(1, Math.floor(nl / 1500));
    nameXY = new Float32Array(Math.ceil(nl / every) * 2);
    for (let i = 0, j = 0; i < nl; i += every, j += 2) { nameXY[j] = name[i][0]; nameXY[j + 1] = name[i][1]; }
    for (let i = 0; name.length < shapeN; i++) { const q = name[i % nl]; name.push([q[0] + (r() - 0.5) * 3, q[1] + (r() - 0.5) * 3, q[2] - 2 - r() * 6, q[3]]); }
    const shapes = [
      name,
      sphere(shapeN, mobile ? W * 0.42 : S * 0.3, r),
      layers(shapeN, mobile ? W * 1.3 : W * 0.75, r),
      clusters(shapeN, mobile ? W * 0.7 : W * 0.38, r),
      attention(shapeN, mobile ? W * 1.4 : W * 0.7, r),
      terrain(shapeN, mobile ? W * 1.8 : W * 1.05, r),
    ];
    const C = uniforms.uC.value;
    C[0].set(0, 0, 0);
    C[1].set(mobile ? 0 : W * 0.3, mobile ? -H * 0.05 : 0, 0);
    C[2].set(0, -H * 0.04, -100);
    C[3].set(mobile ? 0 : W * 0.12, 0, -150);
    C[4].set(mobile ? 0 : -W * 0.1, -H * 0.05, -100);
    C[5].set(0, -H * 0.22, 0);
    for (let k = 0; k < SHAPES; k++) {
      const arr = new Float32Array(N * 4);
      const s = shapes[k];
      for (let i = 0; i < shapeN; i++) { arr.set(s[i] ?? s[i % s.length], i * 4); arr[i * 4 + 3] = TMAP[k](arr[i * 4 + 3]); }
      for (let i = 0; i < dustN; i++) arr.set(dust[i], (shapeN + i) * 4);
      geo.setAttribute(`p${k}`, new THREE.BufferAttribute(arr, 4));
    }
    const info = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { info[i * 2] = r(); info[i * 2 + 1] = i >= shapeN ? 1 : 0; }
    geo.setAttribute('info', new THREE.BufferAttribute(info, 2));
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setDrawRange(0, N);
  }

  function resize() {
    W = innerWidth; H = innerHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    D = H / 2 / Math.tan((FOV * Math.PI) / 360);
    camera.position.set(0, 0, D);
    camera.updateProjectionMatrix();
    uniforms.uPix.value = dpr;
    uniforms.uDist.value = D;
    uniforms.uView.value.set(W, H);
    uniforms.uSize.value = W < 600 ? 2.0 : 2.5;
    build();
  }

  /* ------------------------------ loop ------------------------------ */
  let morph = 0, mouseOn = false, mouseStr = 0, burst = 0;
  const mouse = { x: 0, y: 0 };
  let introFrom = -1, introDur = 2.6;
  const t0 = performance.now();
  const clock = { getElapsedTime: () => (performance.now() - t0) / 1000 }; // THREE.Clock is deprecated in r18x

  function morphTarget() {
    const vh = innerHeight;
    let m = 0;
    for (let k = 1; k < o.sections.length; k++) {
      const top = o.sections[k].getBoundingClientRect().top;
      m += Math.min(1, Math.max(0, (vh * 0.9 - top) / (vh * 0.65)));
    }
    return m;
  }

  function frame() {
    const t = clock.getElapsedTime();
    uniforms.uTime.value = t;
    uniforms.uScroll.value = scrollY;
    const target = morphTarget();
    morph += (target - morph) * (reduced ? 1 : 0.07);
    uniforms.uMorph.value = Math.min(SHAPES - 1, morph);
    const i = Math.floor(morph), f = morph - i;
    const O = W < 900 ? OPACITY_NARROW : OPACITY;
    uniforms.uOpacity.value = O[i] + (O[Math.min(SHAPES - 1, i + 1)] - O[i]) * f;
    if (introFrom >= 0) {
      const p = Math.min(1, (t - introFrom) / introDur);
      uniforms.uIntro.value = 1 - Math.pow(1 - p, 3);
      if (p >= 1) introFrom = -1;
    }
    mouseStr += ((mouseOn ? 1 : 0) - mouseStr) * 0.1;
    uniforms.uMouse.value.set(mouse.x, mouse.y, mouseStr);
    burst *= 0.9;
    uniforms.uBurst.value = burst;
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);
  document.addEventListener('visibilitychange', () => renderer.setAnimationLoop(document.hidden ? null : frame));

  let lastW = 0;
  const onResize = () => {
    // ignore height-only changes from mobile URL bars
    if (Math.abs(innerWidth - lastW) < 2 && Math.abs(innerHeight - H) < 160) return;
    lastW = innerWidth;
    resize();
  };
  addEventListener('resize', onResize);
  lastW = innerWidth;
  resize();

  return {
    intro(seconds = 2.6) {
      if (reduced) { uniforms.uIntro.value = 1; return; }
      introDur = seconds;
      uniforms.uIntro.value = 0;
      introFrom = clock.getElapsedTime();
    },
    setMouse(x, y, on) {
      mouse.x = x - W / 2; mouse.y = H / 2 - y; mouseOn = on;
    },
    burst() { if (!reduced) burst = 1; },
    // mean remaining distance-to-target over the particles (0 = all converged), same curve as the shader
    stats() {
      const u = uniforms.uIntro.value as number;
      let d = 0;
      const N = 64;
      for (let k = 0; k < N; k++) {
        const r = (k + 0.5) / N * 0.55, a = r, b = r + 0.45;
        const x = Math.min(1, Math.max(0, (u - a) / (b - a)));
        d += 1 - x * x * (3 - 2 * x);
      }
      // adv: mean distance (px) the cursor is pushing the name's particles off target, same falloff as the shader
      let adv = 0;
      const w0 = Math.max(0, 1 - Math.abs(morph));
      if (mouseStr > 0.02 && w0 > 0 && nameXY.length) {
        const R = 150;
        for (let j = 0; j < nameXY.length; j += 2) {
          const dl = Math.hypot(nameXY[j] - mouse.x, nameXY[j + 1] + scrollY - mouse.y);
          if (dl < R) adv += (1 - dl / R) ** 2 * 70 * mouseStr * w0;
        }
        adv /= nameXY.length / 2;
      }
      return { intro: u, morph, mouse: mouseStr > 0.3, dist: d / N, adv };
    },
  };
}
