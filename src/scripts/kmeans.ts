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
