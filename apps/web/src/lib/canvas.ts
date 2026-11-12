export type NodeKind = 'rect' | 'ellipse' | 'text' | 'project' | 'task';

export interface CanvasNode {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  text?: string;
  projectId?: string; // kind === 'project'
  taskId?: string; // kind === 'task'
}

export interface CanvasEdge {
  id: string;
  from: string;
  to: string;
  kind: 'line' | 'arrow' | 'rope'; // linha pontilhada, seta ou corda com física
  color?: string; // ausente = cinza neutro
}

export interface CanvasData {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export interface Point {
  x: number;
  y: number;
}

export function parseCanvas(raw: string | null | undefined): CanvasData {
  try {
    const d = JSON.parse(raw ?? '') as Partial<CanvasData>;
    return {
      nodes: Array.isArray(d.nodes) ? d.nodes : [],
      edges: Array.isArray(d.edges) ? d.edges : [],
    };
  } catch {
    return { nodes: [], edges: [] };
  }
}

// Remove os nós que não passam em `keep` e as conexões que ficaram soltas
export function pruneNodes(data: CanvasData, keep: (n: CanvasNode) => boolean): CanvasData {
  const nodes = data.nodes.filter(keep);
  const alive = new Set(nodes.map((n) => n.id));
  return { nodes, edges: data.edges.filter((e) => alive.has(e.from) && alive.has(e.to)) };
}

export const center = (n: CanvasNode): Point => ({
  x: n.x + n.w / 2,
  y: n.y + n.h / 2,
});

// Ponto da borda da forma na direção de `toward` (onde a conexão "encosta")
export function borderPoint(n: CanvasNode, toward: Point): Point {
  const c = center(n);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (!dx && !dy) return c;
  const hw = n.w / 2;
  const hh = n.h / 2;
  const t =
    n.kind === 'ellipse'
      ? 1 / Math.hypot(dx / hw, dy / hh)
      : Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9));
  return { x: c.x + dx * t, y: c.y + dy * t };
}

// Pontas de uma conexão: onde ela encosta na borda de cada forma
export function edgeEnds(a: CanvasNode, b: CanvasNode) {
  return { p: borderPoint(a, center(b)), q: borderPoint(b, center(a)) };
}

// Caminho SVG entre duas formas. Linha/seta = reta. Corda estática (fallback
// de prefers-reduced-motion) = curva com "barriga" pela gravidade.
export function edgePath(a: CanvasNode, b: CanvasNode, kind: CanvasEdge['kind']) {
  const { p, q } = edgeEnds(a, b);
  if (kind !== 'rope') return `M${p.x},${p.y} L${q.x},${q.y}`;
  const sag = 24 + Math.hypot(q.x - p.x, q.y - p.y) * 0.18;
  return `M${p.x},${p.y} Q${(p.x + q.x) / 2},${(p.y + q.y) / 2 + sag} ${q.x},${q.y}`;
}

// ---------- Corda com física (integração de Verlet) ----------

export interface Rope {
  pts: Point[];
  prev: Point[];
}

const GRAVITY = 0.5;
const DAMPING = 0.97;
const SLACK = 1.12; // corda 12% mais longa que a distância → pende
const ITERATIONS = 12;

export function makeRope(p: Point, q: Point, segments = 14): Rope {
  const pts = Array.from({ length: segments + 1 }, (_, i) => ({
    x: p.x + ((q.x - p.x) * i) / segments,
    y: p.y + ((q.y - p.y) * i) / segments,
  }));
  return { pts, prev: pts.map((pt) => ({ ...pt })) };
}

// Um passo da simulação com as pontas presas em p e q.
// Retorna o quanto os pontos se moveram (perto de 0 = corda assentou).
export function stepRope(r: Rope, p: Point, q: Point): number {
  const { pts, prev } = r;
  const n = pts.length - 1;
  let motion = 0;
  for (let i = 1; i < n; i++) {
    const vx = (pts[i].x - prev[i].x) * DAMPING;
    const vy = (pts[i].y - prev[i].y) * DAMPING;
    prev[i] = { ...pts[i] };
    pts[i] = { x: pts[i].x + vx, y: pts[i].y + vy + GRAVITY };
    motion += Math.abs(vx) + Math.abs(vy);
  }
  const seg = (Math.hypot(q.x - p.x, q.y - p.y) * SLACK) / n;
  for (let k = 0; k < ITERATIONS; k++) {
    pts[0] = { ...p };
    pts[n] = { ...q };
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const diff = (d - seg) / d;
      // ponta presa não se move: o segmento vizinho corrige sozinho
      const wa = i === 0 ? 0 : i + 1 === n ? 1 : 0.5;
      const wb = 1 - wa;
      pts[i] = { x: a.x + dx * diff * wa, y: a.y + dy * diff * wa };
      pts[i + 1] = { x: b.x - dx * diff * wb, y: b.y - dy * diff * wb };
    }
  }
  pts[0] = { ...p };
  pts[n] = { ...q };
  return motion / Math.max(1, n - 1);
}

// Curva suave passando pelos pontos (quadráticas pelos pontos médios)
export function ropePath(pts: Point[]): string {
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    d += ` Q${pts[i].x},${pts[i].y} ${mx},${my}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L${last.x},${last.y}`;
}
