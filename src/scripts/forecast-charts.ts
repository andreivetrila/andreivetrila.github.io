/* Charts for the forecast experiments, drawn as SVG at the host's real pixel size (text stays legible on phones).
   Identity: model = tomato, "nothing changes" = amber (dashed / hollow, so it never relies on colour alone),
   straight-line baseline = cobalt. Text uses the text inks, never a series colour. */
import type { PulseZone } from '../data/pulse';
import type { Ds2Feed } from '../data/ds2';

const INK = '#16151d', MUTE = '#4d4a56', DIM = '#8a8692', GRID = 'rgba(22, 21, 29,.08)';
export const SERIES: Record<string, { color: string; dash?: string; hollow?: boolean }> = {
  chronos: { color: '#ff4a2e' },
  model: { color: '#ff4a2e' },
  still: { color: '#e0a100', dash: '6 4', hollow: true },
  line: { color: '#2b59ff' },
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const fmt = (v: number) => (Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(1));

function tip(host: HTMLElement) {
  let el = host.querySelector<HTMLElement>('.ch-tip');
  if (!el) { el = document.createElement('div'); el.className = 'ch-tip mono'; el.hidden = true; host.append(el); }
  return el;
}
function onResize(host: HTMLElement, draw: () => void) {
  let w = 0;
  new ResizeObserver(() => { const nw = Math.round(host.clientWidth); if (nw !== w) { w = nw; draw(); } }).observe(host);
}

/* ---------- error by horizon (several series, one axis) ---------- */
export function errorChart(host: HTMLElement, data: { minutes: number[]; series: { id: string; name: string; values: number[] }[] }, unit: string) {
  const svgHost = document.createElement('div');
  host.prepend(svgHost);
  const tt = tip(host);
  const draw = () => {
    const W = svgHost.clientWidth, narrow = W < 560;
    // wide: names at the line ends; narrow: a legend above the plot, so the plot keeps its width
    const CH = 6.9, item = (se: { name: string }) => 22 + se.name.length * CH + 16;
    const rows: { se: (typeof data.series)[number]; x: number; row: number }[] = [];
    if (narrow) {
      let lx = 0, row = 0;
      for (const se of data.series) { if (lx && lx + item(se) > W) { lx = 0; row++; } rows.push({ se, x: lx, row }); lx += item(se); }
    }
    const legendH = narrow ? (rows[rows.length - 1].row + 1) * 18 + 8 : 0;
    const R = narrow ? 12 : 24 + Math.max(...data.series.map((se) => se.name.length)) * CH;
    const H = (narrow ? 200 : 240) + legendH, L = 34, T = 14 + legendH, B = 30;
    const xs = data.minutes, x0 = xs[0], x1 = xs[xs.length - 1];
    const ymax = Math.ceil(Math.max(...data.series.flatMap((s) => s.values)) / 4) * 4;
    const x = (m: number) => L + ((m - x0) / (x1 - x0)) * (W - L - R);
    const y = (v: number) => T + (1 - v / ymax) * (H - T - B);
    let s = `<svg width="${W}" height="${H}" role="img" aria-label="Mean forecast error by minutes ahead, one line per model">`;
    for (let v = 0; v <= ymax; v += 4) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="${DIM}">${v}</text>`;
    xs.forEach((m, i) => (s += `<text x="${x(m)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="${DIM}">+${m}${i ? '' : ' min'}</text>`));
    s += `<line class="ch-x" y1="${T}" y2="${H - B}" stroke="${INK}" stroke-opacity=".25" visibility="hidden"/>`;
    // end labels, nudged apart only when they would touch (they stay next to their lines here)
    const ends = data.series.map((se) => ({ se, yy: y(se.values[se.values.length - 1]) })).sort((a, b) => a.yy - b.yy);
    for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 15) ends[i].yy = ends[i - 1].yy + 15;
    for (const se of data.series) {
      const st = SERIES[se.id];
      const pts = se.values.map((v, i) => `${x(xs[i])},${y(v)}`).join(' ');
      s += `<polyline points="${pts}" fill="none" stroke="${st.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${st.dash ? ` stroke-dasharray="${st.dash}"` : ''}/>`;
      se.values.forEach((v, i) => (s += `<circle class="ch-pt" data-i="${i}" cx="${x(xs[i])}" cy="${y(v)}" r="4" fill="${st.hollow ? '#fff' : st.color}" stroke="${st.hollow ? st.color : '#fff'}" stroke-width="2"/>`));
    }
    for (const { se, x: lx, row } of rows) {
      const st = SERIES[se.id], yy = 8 + row * 18;
      s += `<line x1="${lx}" x2="${lx + 16}" y1="${yy}" y2="${yy}" stroke="${st.color}" stroke-width="2"${st.dash ? ' stroke-dasharray="4 3"' : ''}/>`;
      s += `<circle cx="${lx + 8}" cy="${yy}" r="3.5" fill="${st.hollow ? '#fff' : st.color}" stroke="${st.hollow ? st.color : '#fff'}" stroke-width="2"/>`;
      s += `<text x="${lx + 22}" y="${yy + 4}" font-size="11.5" fill="${MUTE}">${esc(se.name)}</text>`;
    }
    if (!narrow) for (const { se, yy } of ends) {
      const st = SERIES[se.id], lx = W - R + 12;
      s += `<line x1="${lx}" x2="${lx + 14}" y1="${yy}" y2="${yy}" stroke="${st.color}" stroke-width="2"${st.dash ? ' stroke-dasharray="4 3"' : ''}/>`;
      s += `<text x="${lx + 20}" y="${yy + 4}" font-size="11.5" fill="${MUTE}">${esc(se.name)}</text>`;
    }
    s += `<rect class="ch-hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/></svg>`;
    svgHost.innerHTML = s;
    const hit = svgHost.querySelector<SVGRectElement>('.ch-hit')!, cross = svgHost.querySelector<SVGLineElement>('.ch-x')!;
    const show = (cx: number) => {
      const i = xs.reduce((b, m, k) => (Math.abs(x(m) - cx) < Math.abs(x(xs[b]) - cx) ? k : b), 0);
      cross.setAttribute('x1', String(x(xs[i]))); cross.setAttribute('x2', String(x(xs[i]))); cross.setAttribute('visibility', 'visible');
      tt.innerHTML = `<b>+${xs[i]} min</b>` + data.series.map((se) => `<span><i style="--c:${SERIES[se.id].color}" class="${SERIES[se.id].hollow ? 'h' : ''}"></i>${esc(se.name)} <b>${fmt(se.values[i])}</b> ${esc(unit)}</span>`).join('');
      tt.hidden = false;
      const left = Math.min(W - tt.offsetWidth - 4, Math.max(4, x(xs[i]) + 12));
      tt.style.transform = `translate(${svgHost.offsetLeft + left}px, ${svgHost.offsetTop + 6}px)`;
    };
    hit.addEventListener('pointermove', (e) => show(e.clientX - svgHost.getBoundingClientRect().left));
    hit.addEventListener('pointerdown', (e) => show(e.clientX - svgHost.getBoundingClientRect().left));
    hit.addEventListener('pointerleave', () => { tt.hidden = true; cross.setAttribute('visibility', 'hidden'); });
  };
  onResize(host, draw);
}

/* ---------- model vs "nothing changes" dumbbells, one block per feed ---------- */
export function dumbbells(host: HTMLElement, feeds: Ds2Feed[]) {
  const svgHost = document.createElement('div');
  host.prepend(svgHost);
  const tt = tip(host);
  let current = feeds;
  const draw = () => {
    const W = svgHost.clientWidth, narrow = W < 520;
    const L = narrow ? 52 : 64, R = narrow ? 84 : 100, rowH = 34, headH = 40, gap = 18;
    const H = current.length * (headH + rowH * 3 + gap);
    let s = `<svg width="${W}" height="${H}" role="img" aria-label="Forecast error of each model and of the no-change baseline">`;
    current.forEach((f, fi) => {
      const top = fi * (headH + rowH * 3 + gap);
      const max = Math.max(...f.rows.flatMap((r) => [r.model, r.still]));
      const step = max > 20 ? 10 : max > 8 ? 4 : 2;
      const xmax = Math.ceil((max * 1.05) / step) * step;
      const x = (v: number) => L + (v / xmax) * (W - L - R);
      s += `<text x="0" y="${top + 16}" font-size="13" font-weight="600" fill="${INK}" class="fh">${esc(f.name)} <tspan fill="${DIM}" font-weight="400" font-size="11">${esc(f.unit)}</tspan></text>`;
      s += `<text x="0" y="${top + 31}" font-size="10.5" fill="${DIM}">${esc(f.history)}</text>`;
      for (let v = 0; v <= xmax; v += step) {
        s += `<line x1="${x(v)}" x2="${x(v)}" y1="${top + headH - 4}" y2="${top + headH + rowH * 3 - 6}" stroke="${GRID}"/>`;
        s += `<text x="${x(v)}" y="${top + headH + rowH * 3 + 6}" text-anchor="middle" font-size="10" fill="${DIM}">${v}</text>`;
      }
      f.rows.forEach((r, ri) => {
        const yy = top + headH + ri * rowH + rowH / 2 - 4;
        const better = r.model < r.still - 1e-9 && !r.verdict.startsWith('no');
        s += `<g class="db" data-f="${fi}" data-r="${ri}">`;
        s += `<rect x="0" y="${yy - rowH / 2}" width="${W}" height="${rowH}" fill="transparent"/>`;
        s += `<text x="${L - 12}" y="${yy + 4}" text-anchor="end" font-size="11" fill="${MUTE}">${r.h}</text>`;
        s += `<line x1="${x(r.model)}" x2="${x(r.still)}" y1="${yy}" y2="${yy}" stroke="${INK}" stroke-opacity=".22" stroke-width="3" stroke-linecap="round"/>`;
        s += `<circle cx="${x(r.still)}" cy="${yy}" r="5.5" fill="#fff" stroke="${SERIES.still.color}" stroke-width="2.5"/>`;
        s += `<circle cx="${x(r.model)}" cy="${yy}" r="5.5" fill="${SERIES.model.color}" stroke="#fff" stroke-width="2"/>`;
        s += `<text x="${W - R + 10}" y="${yy + 4}" font-size="11" fill="${better ? INK : MUTE}" font-weight="${better ? 600 : 400}">${esc(r.verdict)}</text></g>`;
      });
    });
    s += '</svg>';
    svgHost.innerHTML = s;
    svgHost.querySelectorAll<SVGGElement>('.db').forEach((g) => {
      const f = current[+g.dataset.f!], r = f.rows[+g.dataset.r!];
      const show = () => {
        tt.innerHTML = `<b>${esc(f.name)} · ${r.h} ahead</b><span><i style="--c:${SERIES.model.color}"></i>XGBoost <b>${fmt(r.model)}</b> ${esc(f.unit)}</span><span><i class="h" style="--c:${SERIES.still.color}"></i>No change <b>${fmt(r.still)}</b> ${esc(f.unit)}</span>`;
        tt.hidden = false;
        const box = g.getBoundingClientRect(), hb = host.getBoundingClientRect();
        tt.style.transform = `translate(${svgHost.offsetLeft + Math.max(4, Math.min(W - tt.offsetWidth - 4, W / 2 - tt.offsetWidth / 2))}px, ${box.bottom - hb.top + 2}px)`;
      };
      g.addEventListener('pointerenter', show);
      g.addEventListener('pointerdown', show);
      g.addEventListener('pointerleave', () => (tt.hidden = true));
    });
  };
  onResize(host, draw);
  return { set(f: Ds2Feed[]) { current = f; tt.hidden = true; draw(); } };
}

/* ---------- one zone's forecast: band, median, 85% line, the current minute ---------- */
export function sparkline(svg: SVGSVGElement, z: PulseZone, t: number, at: (z: PulseZone, t: number) => [number, number, number]) {
  const W = svg.clientWidth || 300, H = 96, L = 4, R = 34, T = 8, B = 18;
  const ts = Array.from({ length: 31 }, (_, i) => i);
  const vals = ts.map((m) => at(z, m));
  const ymax = Math.max(1.05, ...vals.map((v) => v[2]));
  const x = (m: number) => L + (m / 30) * (W - L - R);
  const y = (v: number) => T + (1 - v / ymax) * (H - T - B);
  const band = vals.map((v, i) => `${x(i)},${y(v[2])}`).join(' ') + ' ' + vals.map((v, i) => `${x(30 - i)},${y(vals[30 - i][0])}`).join(' ');
  const cur = at(z, t);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML =
    `<polygon points="${band}" fill="#ff4a2e" fill-opacity=".14"/>` +
    `<line x1="${L}" x2="${W - R}" y1="${y(0.85)}" y2="${y(0.85)}" stroke="${MUTE}" stroke-width="1.5" stroke-dasharray="6 4"/>` +
    `<text x="${W - R + 6}" y="${y(0.85) + 4}" font-size="10" fill="${MUTE}">85%</text>` +
    `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="${GRID}"/>` +
    `<polyline points="${vals.map((v, i) => `${x(i)},${y(v[1])}`).join(' ')}" fill="none" stroke="#ff4a2e" stroke-width="2" stroke-linejoin="round"/>` +
    `<line x1="${x(t)}" x2="${x(t)}" y1="${T}" y2="${H - B}" stroke="${INK}" stroke-opacity=".3"/>` +
    `<circle cx="${x(t)}" cy="${y(cur[1])}" r="4.5" fill="#ff4a2e" stroke="#fff" stroke-width="2"/>` +
    `<text x="${L}" y="${H - 4}" font-size="10" fill="${DIM}">now</text><text x="${W - R}" y="${H - 4}" text-anchor="end" font-size="10" fill="${DIM}">+30 min</text>`;
}
