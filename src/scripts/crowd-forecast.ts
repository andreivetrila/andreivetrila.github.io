/* EXP-04: one stored PULSE crowd forecast (Chronos-3 mini) drawn as a 3D board of the festival's zones.
   Column height and colour = forecast fullness; a translucent cap = the 10–90% band; a dashed ring = 85% (the
   suggestion engine's threshold). Blue arcs = the XP boosts the forecast produced, ink dashes = set ends.
   Renders on demand: only while something moves (time tween, drag, boost flow) and the board is on screen. */
import * as THREE from 'three';
import { gsap } from './motion';
import { pulseZones, pulseBoosts, pulseSetEnds, type PulseZone } from '../data/pulse';

const H = 120; // metres of column for a full zone
const PLATE = 8;
const RAMP = [
  [0, new THREE.Color('#ffece6')],
  [0.5, new THREE.Color('#ff9f87')],
  [0.85, new THREE.Color('#ff4a2e')],
  [1.05, new THREE.Color('#b3240c')],
] as const;

export const ramp = (v: number, out = new THREE.Color()) => {
  for (let i = 1; i < RAMP.length; i++) {
    const [a, ca] = RAMP[i - 1], [b, cb] = RAMP[i];
    if (v <= b || i === RAMP.length - 1) return out.lerpColors(ca, cb, Math.min(1, Math.max(0, (v - a) / (b - a))));
  }
  return out;
};

/** [low, mid, high] fullness at t minutes ahead, linear between the forecast's 5-minute steps */
export function at(z: PulseZone, t: number): [number, number, number] {
  const pts: [number, number, number][] = [[z.now, z.now, z.now], ...z.f];
  const i = Math.min(6, Math.max(0, t / 5)), k = Math.min(5, Math.floor(i)), u = i - k;
  return [0, 1, 2].map((j) => pts[k][j] + (pts[k + 1][j] - pts[k][j]) * u) as [number, number, number];
}

export const centroid = (z: PulseZone) =>
  z.poly.reduce((a, p) => [a[0] + p[0] / z.poly.length, a[1] + p[1] / z.poly.length], [0, 0]);

type Opts = {
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  reduced: boolean;
  onPick: (id: string) => void;
};

export function createBoard({ canvas, labels, reduced, onPick }: Opts) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 5000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d6cf, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(-300, 700, 200);
  scene.add(sun);

  // world: x = east, z = south (north is -z), y = up
  const all = pulseZones.flatMap((z) => z.poly);
  const minX = Math.min(...all.map((p) => p[0])) - 45, maxX = Math.max(...all.map((p) => p[0])) + 45;
  const minN = Math.min(...all.map((p) => p[1])) - 45, maxN = Math.max(...all.map((p) => p[1])) + 45;
  const cx = (minX + maxX) / 2, cz = -(minN + maxN) / 2;
  const span = Math.max(maxX - minX, maxN - minN);

  // the board: a rounded white plate with a 50 m hairline grid
  const r = 36, w = maxX - minX, d = maxN - minN;
  const plateShape = new THREE.Shape();
  plateShape.moveTo(minX + r, minN);
  plateShape.lineTo(maxX - r, minN); plateShape.quadraticCurveTo(maxX, minN, maxX, minN + r);
  plateShape.lineTo(maxX, maxN - r); plateShape.quadraticCurveTo(maxX, maxN, maxX - r, maxN);
  plateShape.lineTo(minX + r, maxN); plateShape.quadraticCurveTo(minX, maxN, minX, maxN - r);
  plateShape.lineTo(minX, minN + r); plateShape.quadraticCurveTo(minX, minN, minX + r, minN);
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, { depth: PLATE, bevelEnabled: false, curveSegments: 6 });
  plateGeo.rotateX(-Math.PI / 2);
  scene.add(new THREE.Mesh(plateGeo, new THREE.MeshLambertMaterial({ color: 0xffffff })));
  const plateEdge = new THREE.LineSegments(new THREE.EdgesGeometry(plateGeo, 30), new THREE.LineBasicMaterial({ color: 0x16151d, transparent: true, opacity: 0.18 }));
  scene.add(plateEdge);
  const grid: number[] = [];
  for (let x = Math.ceil(minX / 50) * 50; x < maxX; x += 50) grid.push(x, PLATE + 0.2, -(minN + 8), x, PLATE + 0.2, -(maxN - 8));
  for (let n = Math.ceil(minN / 50) * 50; n < maxN; n += 50) grid.push(minX + 8, PLATE + 0.2, -n, maxX - 8, PLATE + 0.2, -n);
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
  scene.add(new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0x16151d, transparent: true, opacity: 0.05 })));

  // zones
  type Z = { z: PulseZone; solid: THREE.Mesh; band: THREE.Mesh; ring: THREE.LineLoop; foot: THREE.LineLoop; label: HTMLElement; top: THREE.Vector3; mid: number; low: number; high: number };
  const zones: Z[] = [];
  const pickables: THREE.Object3D[] = [];
  for (const z of pulseZones) {
    const shape = new THREE.Shape(z.poly.map(([x, n]) => new THREE.Vector2(x, n)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2); // shape y (north) -> -z, extrusion -> +y
    const solid = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }));
    solid.position.y = PLATE;
    solid.userData.id = z.id;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x16151d, transparent: true, opacity: 0.28 }));
    solid.add(edges);
    const band = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }));
    band.userData.id = z.id;
    const pts = z.poly.map(([x, n]) => new THREE.Vector3(x, 0, -n));
    const ringGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const ring = new THREE.LineLoop(ringGeo, new THREE.LineDashedMaterial({ color: 0x16151d, dashSize: 5, gapSize: 4, transparent: true, opacity: 0.4 }));
    ring.computeLineDistances();
    ring.position.y = PLATE + 0.85 * H;
    const foot = new THREE.LineLoop(ringGeo, new THREE.LineBasicMaterial({ color: 0x16151d, transparent: true, opacity: 0.35 }));
    foot.position.y = PLATE + 0.4;
    scene.add(solid, band, ring, foot);
    pickables.push(solid, band);
    const [ex, en] = centroid(z);
    const label = document.createElement('div');
    label.className = 'pf-lab mono';
    label.style.display = 'none'; // placed on the first rendered frame
    labels.append(label);
    zones.push({ z, solid, band, ring, foot, label, top: new THREE.Vector3(ex, 0, -en), mid: z.now, low: z.now, high: z.now });
  }
  const byId = new Map(zones.map((o) => [o.z.id, o]));
  const setEndAt = new Map(pulseSetEnds.map((e) => [e.zone, e.inMinutes]));

  // XP boosts: arcs from the zone forecast past 85% to the target, with dots flowing along (people it would move)
  const boostMat = new THREE.MeshBasicMaterial({ color: 0x2b59ff });
  const boosts = pulseBoosts.map((b) => {
    const s = byId.get(b.from)!, t = byId.get(b.to)!;
    const group = new THREE.Group();
    const dots: THREE.Mesh[] = [];
    const n = Math.round(b.moved / 10);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(3.2, 10, 8), boostMat);
      dots.push(m); group.add(m);
    }
    const label = document.createElement('div');
    label.className = 'pf-lab pf-boost mono';
    label.style.display = 'none'; // placed on the first rendered frame
    label.textContent = `${b.multiplier}× XP at ${t.z.name} · ${b.walk} min walk`;
    labels.append(label);
    scene.add(group);
    return { b, s, t, group, dots, tube: null as THREE.Mesh | null, curve: null as THREE.QuadraticBezierCurve3 | null, label, on: 0 };
  });

  // set ends: dashed ink lines from the stage to where its crowd goes
  const setEnds = pulseSetEnds.filter((e) => e.to.length).map((e) => {
    const s = byId.get(e.zone)!;
    const lines = e.to.map((id) => {
      const t = byId.get(id)!;
      const geo = new THREE.BufferGeometry();
      const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: 0x16151d, dashSize: 6, gapSize: 5, transparent: true, opacity: 0 }));
      scene.add(line);
      return { t, line };
    });
    return { e, s, lines };
  });

  // camera: orthographic, orbiting the board's centre
  let az = -0.62, el = 0.62, zoom = 1;
  let W = 1, Hh = 1;
  const tmp = new THREE.Vector3();
  // the frame is fitted to the zones (footprints and full-height tops) at the current angle on resize, then kept
  // while dragging, so the board turns without zooming in and out
  const fitPts = pulseZones.flatMap((z) => z.poly.flatMap(([e, n]) => [new THREE.Vector3(e, PLATE, -n), new THREE.Vector3(e, PLATE + H * 1.15, -n)]));
  let frame0 = { l: -span / 2, r: span / 2, t: span / 2, b: -span / 2 };
  const aim = () => {
    const dist = 2000;
    camera.position.set(cx + Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, cz + Math.cos(az) * Math.cos(el) * dist);
    camera.lookAt(cx, 40, cz);
    camera.updateMatrixWorld();
  };
  const fit = () => {
    aim();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of fitPts) {
      tmp.copy(p).applyMatrix4(camera.matrixWorldInverse);
      x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x); y0 = Math.min(y0, tmp.y); y1 = Math.max(y1, tmp.y);
    }
    // room for labels above and the legend below
    const padX = (x1 - x0) * 0.05, padT = (y1 - y0) * 0.1, padB = (y1 - y0) * (W < 520 ? 0.2 : 0.14);
    x0 -= padX; x1 += padX; y1 += padT; y0 -= padB;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, asp = W / Hh;
    let hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
    if (hw / hh < asp) hw = hh * asp; else hh = hw / asp;
    frame0 = { l: mx - hw, r: mx + hw, t: my + hh, b: my - hh };
  };
  const placeCamera = () => {
    aim();
    camera.left = frame0.l / zoom; camera.right = frame0.r / zoom; camera.top = frame0.t / zoom; camera.bottom = frame0.b / zoom;
    camera.updateProjectionMatrix();
  };

  let t = 0, selected = 'bp_bar_1', hover = '';
  const color = new THREE.Color();

  function update() {
    for (const o of zones) {
      const [low, mid, high] = at(o.z, t);
      o.low = low; o.mid = mid; o.high = high;
      o.solid.scale.y = Math.max(1.5, low * H);
      o.band.position.y = PLATE + low * H;
      o.band.scale.y = Math.max(0.01, (high - low) * H);
      o.band.visible = high - low > 0.004;
      (o.solid.material as THREE.MeshLambertMaterial).color.copy(ramp(mid, color));
      (o.band.material as THREE.MeshLambertMaterial).color.copy(ramp(high, color));
      const full = mid >= 0.85;
      const rm = o.ring.material as THREE.LineDashedMaterial;
      rm.color.set(full ? 0xff4a2e : 0x16151d); rm.opacity = full ? 0.95 : o.z.id === selected || o.z.id === hover ? 0.55 : 0.16;
      const fm = o.foot.material as THREE.LineBasicMaterial;
      fm.opacity = o.z.id === selected ? 0.9 : 0.35;
      o.top.y = PLATE + high * H + 4;
    }
    for (const x of boosts) {
      const on = t >= x.b.inMinutes ? 1 : 0;
      const appeared = on && !x.on;
      x.on = on;
      if (on) {
        const a = new THREE.Vector3(x.s.top.x, 0, x.s.top.z), b = new THREE.Vector3(x.t.top.x, 0, x.t.top.z);
        a.y = PLATE + x.s.mid * H + 6; b.y = PLATE + x.t.mid * H + 6;
        const m = a.clone().lerp(b, 0.5); m.y = Math.max(a.y, b.y) + 90;
        x.curve = new THREE.QuadraticBezierCurve3(a, m, b);
        if (x.tube) { x.group.remove(x.tube); x.tube.geometry.dispose(); }
        x.tube = new THREE.Mesh(new THREE.TubeGeometry(x.curve, 48, 1.4, 6), boostMat);
        x.group.add(x.tube);
        if (appeared && !reduced) gsap.fromTo(x.group.scale, { x: 1, y: 0.001, z: 1 }, { y: 1, duration: 0.5, ease: 'power3.out', onUpdate: kick });
      }
      x.group.visible = !!on;
    }
    for (const s of setEnds) {
      const on = t >= s.e.inMinutes;
      for (const l of s.lines) {
        const a = new THREE.Vector3(s.s.top.x, PLATE + s.s.mid * H + 4, s.s.top.z);
        const b = new THREE.Vector3(l.t.top.x, PLATE + l.t.mid * H + 4, l.t.top.z);
        const m = a.clone().lerp(b, 0.5); m.y = Math.max(a.y, b.y) + 40;
        l.line.geometry.setFromPoints(new THREE.QuadraticBezierCurve3(a, m, b).getPoints(32));
        l.line.computeLineDistances();
        (l.line.material as THREE.LineDashedMaterial).opacity = on ? 0.7 : 0;
      }
    }
    kick();
  }

  // labels: the stages, the selected/hovered zone, every zone forecast past 85%
  const showLabel = (o: Z) => o.z.type === 'stage' || o.z.id === selected || o.z.id === hover || o.mid >= 0.85;
  function placeLabels() {
    const narrow = W < 520;
    // greedy placement in priority order (selected zone, boosts, full zones, stages): a label that would overlap one
    // already placed moves up above it, so nothing is hidden behind another label
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const put = (el: HTMLElement, p: THREE.Vector3, lift: number) => {
      tmp.copy(p).project(camera);
      const w = el.offsetWidth, h = el.offsetHeight;
      const x = Math.min(W - w / 2 - 4, Math.max(w / 2 + 4, ((tmp.x + 1) / 2) * W));
      let y = ((1 - tmp.y) / 2) * Hh - lift - h;
      for (let k = 0; k < 8; k++) {
        const hit = placed.find((b) => Math.abs(b.x - x) < (b.w + w) / 2 + 3 && y < b.y + b.h + 3 && y + h + 3 > b.y);
        if (!hit) break;
        y = hit.y - h - 3;
      }
      placed.push({ x, y, w, h });
      el.style.transform = `translate(${x - w / 2}px, ${y}px)`;
    };
    const rank = (o: Z) => (o.z.id === selected ? 0 : o.mid >= 0.85 ? 2 : 3);
    const zoneLabels = zones.filter((o) => {
      const show = showLabel(o) && (!narrow || o.z.id === selected || o.mid >= 0.85);
      o.label.style.display = show ? '' : 'none';
      if (show) {
        const end = setEndAt.get(o.z.id);
        o.label.textContent = `${o.z.name} ${Math.round(o.mid * 100)}%` + (end !== undefined ? (t >= end ? ' · set over' : ` · set ends +${end}`) : '');
        o.label.classList.toggle('full', o.mid >= 0.85);
        o.label.classList.toggle('sel', o.z.id === selected);
      }
      return show;
    }).sort((a, b) => rank(a) - rank(b));
    const sel = zoneLabels.filter((o) => rank(o) === 0), rest = zoneLabels.filter((o) => rank(o) > 0);
    for (const o of sel) put(o.label, o.top, 6);
    for (const x of boosts) {
      x.label.style.display = x.on && x.curve ? '' : 'none';
      if (x.on && x.curve) put(x.label, x.curve.getPoint(0.5), 8);
    }
    for (const o of rest) put(o.label, o.top, 6);
  }

  // on-demand rendering
  let visible = false, raf = 0, last = 0, flowT = 0;
  const flowing = () => !reduced && boosts.some((x) => x.on);
  function frame(now: number) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    flowT += dt;
    for (const x of boosts) {
      if (!x.on || !x.curve) continue;
      x.dots.forEach((m, i) => {
        const u = reduced ? (i + 0.5) / x.dots.length : (flowT * 0.22 + i / x.dots.length) % 1;
        m.position.copy(x.curve!.getPoint(u));
      });
    }
    renderer.render(scene, camera);
    placeLabels();
    if (visible && flowing()) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  function kick() { if (visible && !raf) raf = requestAnimationFrame(frame); }

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); });
  io.observe(canvas);
  const ro = new ResizeObserver(() => {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, rect.width); Hh = Math.max(1, rect.height);
    renderer.setSize(W, Hh, false);
    fit(); placeCamera(); kick();
  });
  ro.observe(canvas);

  // drag to turn the board; tap/click to pick a zone; hover highlights (fine pointers)
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pick = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return (ray.intersectObjects(pickables, false)[0]?.object.userData.id as string) || '';
  };
  let down: { x: number; az: number } | null = null, moved = false;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, az }; moved = false; });
  addEventListener('pointerup', (e) => {
    if (down && !moved && e.target === canvas) { const id = pick(e); if (id) { selected = id; onPick(id); update(); } }
    down = null;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (down) {
      const dx = e.clientX - down.x;
      if (Math.abs(dx) > 4) moved = true;
      if (moved) { az = down.az - dx * 0.006; placeCamera(); kick(); }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    const id = pick(e);
    if (id !== hover) { hover = id; canvas.style.cursor = id ? 'pointer' : 'grab'; update(); }
  });
  canvas.addEventListener('pointerleave', () => { if (hover) { hover = ''; update(); } });
  canvas.addEventListener('pointercancel', () => { down = null; });

  update();
  return {
    setTime(v: number) { t = v; update(); },
    select(id: string) { selected = id; update(); },
    get time() { return t; },
  };
}
