// Page-wide motion: smooth scrolling, split-text reveals, magnetic buttons, cursor labels, scramble text.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, SplitText);

export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

// touch screens: swap pointer wording ("click", "hover") for the element's data-touch text
if (matchMedia('(hover: none)').matches) document.querySelectorAll<HTMLElement>('[data-touch]').forEach((el) => (el.textContent = el.dataset.touch!));

/* ---------------- smooth scroll ---------------- */
export let lenis: Lenis | null = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 1, anchors: { offset: -70 } });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

/** scroll to a selector; used by the palette and the terminal */
export function goto(target: string | number) {
  if (lenis) lenis.scrollTo(target as any, { offset: typeof target === 'string' ? -70 : 0, duration: 1.6 });
  else if (typeof target === 'number') scrollTo({ top: target });
  else document.querySelector(target)?.scrollIntoView();
}
addEventListener('goto', (e) => goto((e as CustomEvent<string>).detail));

/* ---------------- boot gate ---------------- */
export const booted = new Promise<void>((res) => {
  if ((window as any).__booted) res();
  else addEventListener('boot-done', () => res(), { once: true });
});
booted.then(() => lenis?.start());
if (document.documentElement.classList.contains('booting')) lenis?.stop();

/* ---------------- display headings: ink fills in as they scroll into view ---------------- */
// [data-split] headings are split into lines at their final size (lines never re-wrap), then go
// from thin + condensed to their set weight/width while travelling up the viewport. Scrubbed, so it
// follows the reader's scroll in both directions. Lines only ever grow to their final width: no overflow.
document.fonts.ready.then(() => {
  if (!reduced) {
    document.querySelectorAll<HTMLElement>('[data-split]').forEach((el) => {
      SplitText.create(el, {
        type: 'lines', linesClass: 'sl', autoSplit: true,
        onSplit(self) {
          const cs = getComputedStyle(el);
          return gsap.fromTo(self.lines, { fontWeight: 220, fontStretch: '75%' }, {
            fontWeight: parseFloat(cs.fontWeight) || 800, fontStretch: cs.fontStretch, ease: 'none', stagger: 0.12,
            scrollTrigger: { trigger: el, start: 'top 92%', end: 'top 40%', scrub: 0.5 },
          });
        },
      });
    });
  }
  ScrollTrigger.refresh();
});

/* ---------------- magnetic elements ---------------- */
if (fine && !reduced) {
  document.querySelectorAll<HTMLElement>('.btn, [data-magnetic]').forEach((el) => {
    const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    const pull = parseFloat(el.dataset.magnetic || '0.3') || 0.3;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - r.left - r.width / 2) * pull);
      yTo((e.clientY - r.top - r.height / 2) * pull);
    });
    el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
  });
}

/* ---------------- cursor with contextual labels ---------------- */
const ring = document.querySelector<HTMLElement>('.cursor');
const dot = document.querySelector<HTMLElement>('.cursor-dot');
const label = ring?.querySelector<HTMLElement>('.cursor-label');
if (ring && dot && fine) {
  let x = innerWidth / 2, y = innerHeight / 2;
  const rx = gsap.quickTo(ring, 'x', { duration: 0.35, ease: 'power3.out' });
  const ry = gsap.quickTo(ring, 'y', { duration: 0.35, ease: 'power3.out' });
  addEventListener('pointermove', (e) => {
    x = e.clientX; y = e.clientY;
    gsap.set(dot, { x, y });
    rx(x); ry(y);
  }, { passive: true });
  document.addEventListener('pointerover', (e) => {
    const t = e.target as HTMLElement;
    const lab = t.closest<HTMLElement>('[data-cursor]');
    const hov = t.closest('a, button, [data-hover], input, label');
    ring.classList.toggle('hover', !!hov && !lab);
    ring.classList.toggle('labelled', !!lab);
    if (label) label.textContent = lab?.dataset.cursor || '';
  });
  document.addEventListener('pointerdown', () => ring.classList.add('down'));
  document.addEventListener('pointerup', () => ring.classList.remove('down'));
}

/* ---------------- scramble text on hover ---------------- */
const GLYPHS = '01<>/\\{}[]=+*#%&$?▓▒░';
export function scramble(el: HTMLElement, to = el.dataset.text || el.textContent || '', dur = 500) {
  const start = performance.now();
  const tick = (now: number) => {
    const p = Math.min(1, (now - start) / dur);
    const reveal = Math.floor(p * to.length);
    el.textContent = to.split('').map((ch, i) => (i < reveal || ch === ' ' ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
if (!reduced) {
  document.querySelectorAll<HTMLElement>('[data-scramble]').forEach((el) => {
    el.dataset.text = el.textContent || '';
    const host = el.closest('a, button') || el;
    host.addEventListener('pointerenter', () => scramble(el));
  });
}

/* ---------------- velocity marquees ---------------- */
document.querySelectorAll<HTMLElement>('[data-marquee]').forEach((m) => {
  const track = m.firstElementChild as HTMLElement;
  if (!track || reduced) return;
  let x = 0, dir = 1, skew = 0;
  const base = parseFloat(m.dataset.marquee || '60'); // px per second
  const rev = m.hasAttribute('data-reverse') ? -1 : 1;
  gsap.ticker.add((_, dt) => {
    const v = lenis?.velocity ?? 0;
    if (v !== 0) dir = v > 0 ? 1 : -1;
    const speed = base + Math.min(1400, Math.abs(v) * 40);
    x -= rev * dir * speed * (dt / 1000);
    const half = track.scrollWidth / 2;
    if (x <= -half) x += half;
    if (x > 0) x -= half;
    skew += (Math.max(-12, Math.min(12, v * 0.6)) - skew) * 0.1;
    track.style.transform = `translate3d(${x}px,0,0) skewX(${-skew}deg)`;
  });
});

export { gsap, ScrollTrigger };
