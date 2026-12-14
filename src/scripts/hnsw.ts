// A compact HNSW (Malkov & Yashunin) over 2D points, instrumented so every hop can be visualised.

export type Pt = { x: number; y: number };

export type Trace = {
  hops: { layer: number; from: number; to: number }[]; // greedy moves in upper layers
  visited0: number[]; // nodes evaluated on layer 0, in order
  result: number[];
  distCalcs: number;
};

export class HNSW {
  pts: Pt[] = [];
  level: number[] = [];
  links: number[][][] = []; // links[node][layer] = neighbours
  entry = -1;
  maxLevel = -1;
  distCalcs = 0;
  private mL: number;

  constructor(public M = 6, public efC = 40, private rand: () => number = Math.random) {
    this.mL = 1 / Math.log(M);
  }

  private d(a: number, q: Pt) {
    this.distCalcs++;
    const p = this.pts[a];
    return (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
  }

  private searchLayer(q: Pt, eps: number[], ef: number, layer: number, visitLog?: number[]): number[] {
    const seen = new Set(eps);
    let cand = eps.map((e) => ({ i: e, d: this.d(e, q) }));
    let res = cand.slice();
    visitLog?.push(...eps);
    while (cand.length) {
      cand.sort((a, b) => a.d - b.d);
      const c = cand.shift()!;
      res.sort((a, b) => a.d - b.d);
      if (c.d > res[res.length - 1].d && res.length >= ef) break;
      for (const n of this.links[c.i][layer] ?? []) {
        if (seen.has(n)) continue;
        seen.add(n);
        const dn = this.d(n, q);
        visitLog?.push(n);
        if (res.length < ef || dn < res[res.length - 1].d) {
          cand.push({ i: n, d: dn });
          res.push({ i: n, d: dn });
          res.sort((a, b) => a.d - b.d);
          if (res.length > ef) res.pop();
        }
      }
    }
    return res.map((r) => r.i);
  }

  insert(p: Pt) {
    const id = this.pts.length;
    this.pts.push(p);
    const lvl = Math.floor(-Math.log(Math.max(1e-9, this.rand())) * this.mL);
    this.level.push(lvl);
    this.links.push(Array.from({ length: lvl + 1 }, () => []));
    if (this.entry < 0) { this.entry = id; this.maxLevel = lvl; return; }

    let ep = [this.entry];
    for (let l = this.maxLevel; l > lvl; l--) ep = this.searchLayer(p, ep, 1, l).slice(0, 1);
    for (let l = Math.min(lvl, this.maxLevel); l >= 0; l--) {
      const W = this.searchLayer(p, ep, this.efC, l);
      const Mmax = l === 0 ? this.M * 2 : this.M;
      const neigh = W.slice(0, this.M);
      this.links[id][l] = neigh.slice();
      for (const n of neigh) {
        const nl = this.links[n][l];
        nl.push(id);
        if (nl.length > Mmax) {
          const q = this.pts[n];
          nl.sort((a, b) => this.d(a, q) - this.d(b, q));
          nl.length = Mmax;
        }
      }
      ep = W;
    }
    if (lvl > this.maxLevel) { this.maxLevel = lvl; this.entry = id; }
  }

  search(q: Pt, k: number, ef: number): Trace {
    this.distCalcs = 0;
    const hops: Trace['hops'] = [];
    let cur = this.entry;
    let curD = this.d(cur, q);
    for (let l = this.maxLevel; l > 0; l--) {
      let changed = true;
      while (changed) {
        changed = false;
        for (const n of this.links[cur][l] ?? []) {
          const dn = this.d(n, q);
          if (dn < curD) { hops.push({ layer: l, from: cur, to: n }); cur = n; curD = dn; changed = true; }
        }
      }
    }
    const visited0: number[] = [];
    const W = this.searchLayer(q, [cur], Math.max(ef, k), 0, visited0);
    return { hops, visited0, result: W.slice(0, k), distCalcs: this.distCalcs };
  }

  bruteForce(q: Pt, k: number): number[] {
    return this.pts.map((p, i) => ({ i, d: (p.x - q.x) ** 2 + (p.y - q.y) ** 2 })).sort((a, b) => a.d - b.d).slice(0, k).map((r) => r.i);
  }
}

/** "embeddings": a few gaussian blobs plus uniform noise, in [0,1]^2 */
export function makeEmbeddings(n: number, rand: () => number): Pt[] {
  const g = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const centers = Array.from({ length: 6 }, () => ({ x: 0.12 + rand() * 0.76, y: 0.15 + rand() * 0.7, s: 0.04 + rand() * 0.07 }));
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    if (rand() < 0.18) { out.push({ x: 0.03 + rand() * 0.94, y: 0.04 + rand() * 0.92 }); continue; }
    const c = centers[Math.floor(rand() * centers.length)];
    out.push({ x: Math.min(0.98, Math.max(0.02, c.x + g() * c.s)), y: Math.min(0.97, Math.max(0.03, c.y + g() * c.s)) });
  }
  return out;
}

export function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
