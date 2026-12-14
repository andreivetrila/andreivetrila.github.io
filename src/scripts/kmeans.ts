// K-means colour quantization in the browser, k-means++ init and plain Lloyd iterations.

type RGB = [number, number, number];

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Paint a procedural Carpathian sunset: something with real gradients worth quantizing. */
export function paintScene(ctx: CanvasRenderingContext2D, W: number, H: number, seed = 11) {
  const r = mulberry(seed);
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.75);
  // bright late-afternoon sky in the site palette: cobalt -> pale blue -> peach -> sunflower
  sky.addColorStop(0, '#2b59ff');
  sky.addColorStop(0.35, '#7d9bff');
  sky.addColorStop(0.62, '#ffb59e');
  sky.addColorStop(0.8, '#ff8a5c');
  sky.addColorStop(1, '#ffc21a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // sun
  const sx = W * 0.64, sy = H * 0.6, sr = H * 0.13;
  const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 3.2);
  halo.addColorStop(0, 'rgba(255,236,200,.85)');
  halo.addColorStop(0.3, 'rgba(255,140,70,.35)');
  halo.addColorStop(1, 'rgba(255, 74, 46,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffe680';
  ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();

  // mountain ridges, back to front
  const ridges = ['#9db4ff', '#6c8cff', '#4568f2', '#2e45c4', '#1d2c86'];
  ridges.forEach((col, i) => {
    const base = H * (0.52 + i * 0.09);
    const amp = H * (0.2 - i * 0.025);
    const f1 = 1.5 + r() * 2, f2 = 5 + r() * 6, p1 = r() * 10, p2 = r() * 10;
    const g = ctx.createLinearGradient(0, base - amp, 0, H);
    g.addColorStop(0, col);
    g.addColorStop(1, '#141c5c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 2) {
      const u = x / W;
      const y = base - amp * (0.55 * Math.abs(Math.sin(u * f1 * Math.PI + p1)) + 0.3 * Math.sin(u * f2 * Math.PI + p2) * 0.5 + 0.15 * (r() - 0.5));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  });
}

/** Paint a procedural morning with hot-air balloons over patchwork fields: many separate, saturated hues
    (every colour of the site palette), so a small k visibly has to merge balloons that look nothing alike. */
export function paintBalloons(ctx: CanvasRenderingContext2D, W: number, H: number, seed = 7) {
  const r = mulberry(seed);
  // sky: sky blue -> pale -> warm horizon
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.7);
  sky.addColorStop(0, '#00a6d6');
  sky.addColorStop(0.45, '#8fdcf2');
  sky.addColorStop(0.8, '#e6f7f4');
  sky.addColorStop(1, '#fff1cf');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // low sun glow
  const sun = ctx.createRadialGradient(W * 0.16, H * 0.5, 0, W * 0.16, H * 0.5, W * 0.35);
  sun.addColorStop(0, 'rgba(255,236,170,.95)');
  sun.addColorStop(0.25, 'rgba(255,214,120,.45)');
  sun.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);
  // soft clouds
  for (let i = 0; i < 6; i++) {
    const cx = r() * W, cy = H * (0.08 + r() * 0.32), cw = W * (0.1 + r() * 0.12);
    for (let j = 0; j < 5; j++) {
      const x = cx + (j - 2) * cw * 0.28, y = cy + (r() - 0.5) * cw * 0.12, rad = cw * (0.22 + r() * 0.18);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, rad, rad * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // rolling hills, back to front
  const hills = ['#a9e4c0', '#6fcf95', '#2fb866', '#16964f', '#0d7a3f'];
  const ridgeY: ((x: number) => number)[] = [];
  hills.forEach((col, i) => {
    const base = H * (0.55 + i * 0.075), amp = H * (0.06 - i * 0.006);
    const f1 = 1 + r() * 1.5, p1 = r() * 10, f2 = 3 + r() * 3, p2 = r() * 10;
    const y = (x: number) => base - amp * (Math.sin((x / W) * f1 * Math.PI + p1) + 0.4 * Math.sin((x / W) * f2 * Math.PI + p2));
    ridgeY.push(y);
    const g = ctx.createLinearGradient(0, base - amp * 1.4, 0, H);
    g.addColorStop(0, col); g.addColorStop(1, '#0a5c30');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) ctx.lineTo(x, y(x));
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  });
  // patchwork fields on the nearest hill: rapeseed, lavender, wheat, young green
  const near = ridgeY[ridgeY.length - 1];
  ctx.save();
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 4) ctx.lineTo(x, near(x));
  ctx.lineTo(W, H); ctx.closePath(); ctx.clip();
  const crops = ['#ffd21a', '#a57cff', '#f3c46b', '#4cc36f', '#ffd21a', '#8b5cf6', '#e9b44c'];
  let x0 = -W * 0.1;
  while (x0 < W * 1.1) {
    const w = W * (0.12 + r() * 0.14), col = crops[Math.floor(r() * crops.length)];
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(x0, H); ctx.lineTo(x0 + w * 0.35, H * 0.82); ctx.lineTo(x0 + w * 1.35, H * 0.82); ctx.lineTo(x0 + w, H); ctx.closePath(); ctx.fill();
    // furrows
    ctx.strokeStyle = 'rgba(0,0,0,.08)'; ctx.lineWidth = 1;
    for (let k = 1; k < 6; k++) { const u = k / 6; ctx.beginPath(); ctx.moveTo(x0 + w * u, H); ctx.lineTo(x0 + w * 0.35 + w * u, H * 0.82); ctx.stroke(); }
    x0 += w;
  }
  ctx.restore();
  // balloons: far (small, hazed) to near (large)
  const pairs: [string, string][] = [['#ff4a2e', '#ffc21a'], ['#2b59ff', '#fbfbf9'], ['#8b3dff', '#00b2d6'], ['#12b05a', '#ffe15a'], ['#ff4a2e', '#fbfbf9'], ['#00b2d6', '#2b59ff'], ['#ffc21a', '#8b3dff'], ['#ff7a5c', '#12b05a']];
  const spots = [[0.78, 0.2, 18], [0.44, 0.14, 15], [0.92, 0.42, 13], [0.3, 0.36, 24], [0.6, 0.3, 34], [0.12, 0.2, 21], [0.84, 0.13, 40], [0.48, 0.5, 46]];
  spots.forEach(([u, v, R], i) => {
    const cx = u * W, cy = v * H, [a, b] = pairs[i % pairs.length];
    const env = new Path2D();
    env.moveTo(cx, cy - R);
    env.bezierCurveTo(cx + R * 1.38, cy - R, cx + R * 1.18, cy + R * 0.75, cx + R * 0.22, cy + R * 1.32);
    env.lineTo(cx - R * 0.22, cy + R * 1.32);
    env.bezierCurveTo(cx - R * 1.18, cy + R * 0.75, cx - R * 1.38, cy - R, cx, cy - R);
    // ropes and basket
    ctx.strokeStyle = 'rgba(60,40,30,.7)'; ctx.lineWidth = Math.max(0.6, R * 0.03);
    ctx.beginPath(); ctx.moveTo(cx - R * 0.2, cy + R * 1.3); ctx.lineTo(cx - R * 0.13, cy + R * 1.62); ctx.moveTo(cx + R * 0.2, cy + R * 1.3); ctx.lineTo(cx + R * 0.13, cy + R * 1.62); ctx.stroke();
    ctx.fillStyle = '#7a4a26'; ctx.fillRect(cx - R * 0.15, cy + R * 1.6, R * 0.3, R * 0.24);
    // gores: nested vertical ellipses in two alternating colours
    ctx.save(); ctx.clip(env);
    const n = 7;
    for (let j = n; j >= 1; j--) {
      ctx.fillStyle = j % 2 ? a : b;
      ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.15, (R * 1.3 * j) / n, R * 1.4, 0, 0, Math.PI * 2); ctx.fill();
    }
    // light from the low sun (left), shade on the right
    const sh = ctx.createLinearGradient(cx - R, cy - R, cx + R * 1.2, cy + R);
    sh.addColorStop(0, 'rgba(255,255,255,.35)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(20,10,40,.35)');
    ctx.fillStyle = sh; ctx.fill(env);
    ctx.restore();
    // distance haze for the small ones
    if (R < 26) { ctx.save(); ctx.globalAlpha = (26 - R) / 40; ctx.fillStyle = '#bfe9f5'; ctx.fill(env); ctx.restore(); }
  });
}

export class KMeans {
  samples: RGB[] = [];
  centroids: RGB[] = [];
  assign: Int32Array = new Int32Array(0);
  iter = 0;
  inertia = 0;

  constructor(public k: number, private seed = 1) {}

  setPixels(data: Uint8ClampedArray, maxSamples = 5000) {
    const n = data.length / 4;
    const stride = Math.max(1, Math.floor(n / maxSamples));
    const r = mulberry(this.seed);
    this.samples = [];
    for (let i = 0; i < n; i += stride) {
      const j = Math.min(n - 1, i + Math.floor(r() * stride)) * 4;
      this.samples.push([data[j], data[j + 1], data[j + 2]]);
    }
    this.assign = new Int32Array(this.samples.length);
  }

  init() {
    // k-means++
    const r = mulberry(this.seed + this.k);
    const S = this.samples;
    this.centroids = [S[Math.floor(r() * S.length)].slice() as RGB];
    const d2 = new Float64Array(S.length).fill(Infinity);
    while (this.centroids.length < this.k) {
      const c = this.centroids[this.centroids.length - 1];
      let sum = 0;
      for (let i = 0; i < S.length; i++) {
        const d = dist2(S[i], c);
        if (d < d2[i]) d2[i] = d;
        sum += d2[i];
      }
      let t = r() * sum, idx = 0;
      for (; idx < S.length - 1; idx++) { t -= d2[idx]; if (t <= 0) break; }
      this.centroids.push(S[idx].slice() as RGB);
    }
    this.iter = 0;
    this.step();
  }

  /** one Lloyd iteration; returns how far the centroids moved */
  step(): number {
    const S = this.samples, C = this.centroids, k = C.length;
    const sums = Array.from({ length: k }, () => [0, 0, 0, 0]);
    let inertia = 0;
    for (let i = 0; i < S.length; i++) {
      let best = 0, bd = Infinity;
      for (let j = 0; j < k; j++) { const d = dist2(S[i], C[j]); if (d < bd) { bd = d; best = j; } }
      this.assign[i] = best;
      inertia += bd;
      const s = sums[best]; s[0] += S[i][0]; s[1] += S[i][1]; s[2] += S[i][2]; s[3]++;
    }
    let moved = 0;
    for (let j = 0; j < k; j++) {
      const s = sums[j];
      if (!s[3]) continue;
      const n: RGB = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
      moved += Math.sqrt(dist2(n, C[j]));
      C[j] = n;
    }
    this.inertia = inertia / S.length;
    this.iter++;
    return moved;
  }

  quantize(src: ImageData, dst: ImageData) {
    const C = this.centroids, k = C.length, s = src.data, d = dst.data;
    const cache = new Map<number, number>();
    for (let i = 0; i < s.length; i += 4) {
      const key = ((s[i] >> 2) << 12) | ((s[i + 1] >> 2) << 6) | (s[i + 2] >> 2);
      let best = cache.get(key);
      if (best === undefined) {
        let bd = Infinity; best = 0;
        for (let j = 0; j < k; j++) {
          const dr = s[i] - C[j][0], dg = s[i + 1] - C[j][1], db = s[i + 2] - C[j][2];
          const dd = dr * dr + dg * dg + db * db;
          if (dd < bd) { bd = dd; best = j; }
        }
        cache.set(key, best);
      }
      d[i] = C[best][0]; d[i + 1] = C[best][1]; d[i + 2] = C[best][2]; d[i + 3] = 255;
    }
  }
}

function dist2(a: RGB | number[], b: RGB | number[]) {
  const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2];
  return x * x + y * y + z * z;
}

export const hex = (c: RGB) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
