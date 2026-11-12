import { describe, expect, it } from 'vitest';
import {
  borderPoint,
  edgePath,
  makeRope,
  parseCanvas,
  pruneNodes,
  ropePath,
  stepRope,
  type CanvasNode,
} from './canvas';

const node = (o: Partial<CanvasNode>): CanvasNode => ({
  id: 'n', kind: 'rect', x: 0, y: 0, w: 100, h: 50, color: '#fff', ...o,
});

describe('canvas', () => {
  it('borderPoint encosta na borda do retângulo e da elipse', () => {
    expect(borderPoint(node({}), { x: 500, y: 25 })).toEqual({ x: 100, y: 25 });
    expect(borderPoint(node({}), { x: 50, y: -500 })).toEqual({ x: 50, y: 0 });
    const e = borderPoint(node({ kind: 'ellipse' }), { x: 500, y: 25 });
    expect(e.x).toBeCloseTo(100);
    expect(e.y).toBeCloseTo(25);
  });

  it('linha e seta são retas; corda estática pende', () => {
    const a = node({});
    const b = node({ x: 300 });
    expect(edgePath(a, b, 'arrow')).toBe('M100,25 L300,25');
    expect(edgePath(a, b, 'line')).toBe('M100,25 L300,25');
    expect(edgePath(a, b, 'rope')).toBe('M100,25 Q200,85 300,25'); // 24 + 200*0.18
  });

  it('parseCanvas tolera vazio e lixo', () => {
    expect(parseCanvas(null)).toEqual({ nodes: [], edges: [] });
    expect(parseCanvas('{"nodes":5}')).toEqual({ nodes: [], edges: [] });
  });

  it('corda com física: pontas presas, pende pela gravidade e assenta', () => {
    const p = { x: 0, y: 0 };
    const q = { x: 200, y: 0 };
    const rope = makeRope(p, q);
    let motion = Infinity;
    for (let i = 0; i < 400; i++) motion = stepRope(rope, p, q);
    const mid = rope.pts[Math.floor(rope.pts.length / 2)];
    expect(rope.pts[0]).toEqual(p);
    expect(rope.pts.at(-1)).toEqual(q);
    expect(mid.y).toBeGreaterThan(20); // barriga para baixo
    expect(motion).toBeLessThan(0.05); // parou de balançar
    expect(ropePath(rope.pts).startsWith('M0,0')).toBe(true);
  });

  it('pruneNodes remove o nó e as conexões que ficaram soltas', () => {
    const data = {
      nodes: [node({ id: 'a' }), node({ id: 'b', kind: 'task', taskId: 't-apagada' }), node({ id: 'c' })],
      edges: [
        { id: 'e1', from: 'a', to: 'b', kind: 'rope' as const },
        { id: 'e2', from: 'a', to: 'c', kind: 'line' as const },
      ],
    };
    const r = pruneNodes(data, (n) => n.kind !== 'task');
    expect(r.nodes.map((n) => n.id)).toEqual(['a', 'c']);
    expect(r.edges.map((e) => e.id)).toEqual(['e2']);
  });
});
