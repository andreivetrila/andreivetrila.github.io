// Connect Four: bitboard-free but compact negamax with alpha-beta pruning.
// This is the classical Minimax baseline that the Q-learning agents were benchmarked against.

export const ROWS = 6, COLS = 7;
export type Cell = 0 | 1 | 2; // 0 empty, 1 human, 2 agent
export type Board = Cell[]; // row-major, row 0 = top

export const empty = (): Board => new Array(ROWS * COLS).fill(0);
export const at = (b: Board, r: number, c: number) => b[r * COLS + c];

export function dropRow(b: Board, c: number): number {
  for (let r = ROWS - 1; r >= 0; r--) if (!b[r * COLS + c]) return r;
  return -1;
}

export function play(b: Board, c: number, p: Cell): number {
  const r = dropRow(b, c);
  if (r >= 0) b[r * COLS + c] = p;
  return r;
}

const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

/** returns winning cells for player p, or null */
export function winLine(b: Board, p: Cell): number[] | null {
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      if (b[r * COLS + c] !== p) continue;
      for (const [dr, dc] of DIRS) {
        const cells = [r * COLS + c];
        for (let k = 1; k < 4; k++) {
          const rr = r + dr * k, cc = c + dc * k;
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || b[rr * COLS + cc] !== p) break;
          cells.push(rr * COLS + cc);
        }
        if (cells.length === 4) return cells;
      }
    }
  return null;
}

export const full = (b: Board) => b.slice(0, COLS).every((x) => x !== 0);

// precompute all 69 windows of four
const WINDOWS: number[][] = [];
for (let r = 0; r < ROWS; r++)
  for (let c = 0; c < COLS; c++)
    for (const [dr, dc] of DIRS) {
      const w: number[] = [];
      for (let k = 0; k < 4; k++) {
        const rr = r + dr * k, cc = c + dc * k;
        if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) break;
        w.push(rr * COLS + cc);
      }
      if (w.length === 4) WINDOWS.push(w);
    }

function evaluate(b: Board, me: Cell): number {
  const op: Cell = me === 1 ? 2 : 1;
  let s = 0;
  for (let r = 0; r < ROWS; r++) {
    if (b[r * COLS + 3] === me) s += 3;
    else if (b[r * COLS + 3] === op) s -= 3;
  }
  for (const w of WINDOWS) {
    let m = 0, o = 0;
    for (const i of w) { if (b[i] === me) m++; else if (b[i] === op) o++; }
    if (m && o) continue;
    if (m === 3) s += 5; else if (m === 2) s += 2;
    if (o === 3) s -= 6; else if (o === 2) s -= 2;
  }
  return s;
}

const ORDER = [3, 2, 4, 1, 5, 0, 6];
const WIN = 100000;
let nodes = 0;

function negamax(b: Board, depth: number, alpha: number, beta: number, p: Cell): number {
  nodes++;
  const op: Cell = p === 1 ? 2 : 1;
  if (winLine(b, op)) return -WIN - depth; // previous move won; prefer faster wins / slower losses
  if (full(b)) return 0;
  if (depth === 0) return evaluate(b, p);
  let best = -Infinity;
  for (const c of ORDER) {
    const r = dropRow(b, c);
    if (r < 0) continue;
    b[r * COLS + c] = p;
    const v = -negamax(b, depth - 1, -beta, -alpha, op);
    b[r * COLS + c] = 0;
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

export type Decision = { col: number; scores: (number | null)[]; nodes: number; ms: number };

export function decide(b: Board, p: Cell, depth: number, noise = 0): Decision {
  const t0 = performance.now();
  nodes = 0;
  const op: Cell = p === 1 ? 2 : 1;
  const scores: (number | null)[] = new Array(COLS).fill(null);
  for (const c of ORDER) {
    const r = dropRow(b, c);
    if (r < 0) continue;
    b[r * COLS + c] = p;
    scores[c] = -negamax(b, depth - 1, -Infinity, Infinity, op) + (Math.random() - 0.5) * noise;
    b[r * COLS + c] = 0;
  }
  let col = -1, best = -Infinity;
  for (const c of ORDER) if (scores[c] !== null && (scores[c] as number) > best) { best = scores[c] as number; col = c; }
  return { col, scores, nodes, ms: performance.now() - t0 };
}

export const WIN_SCORE = WIN;
