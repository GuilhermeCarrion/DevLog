'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Circle,
  GripVertical,
  Link2,
  ListTodo,
  Maximize2,
  Minimize2,
  Minus,
  MoveUpRight,
  RotateCw,
  Search,
  Spline,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ColorPicker, TAG_COLORS } from '@/components/ui/color-picker';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PRIORITY_LABEL, STATUS_LABEL } from '@/components/tasks/task-dialog';
import { DotField } from '@/components/ui/dot-field';
import { Input } from '@/components/ui/input';
import { useTasks } from '@/hooks/use-tasks';
import { api } from '@/lib/api';
import {
  edgeEnds,
  edgePath,
  makeRope,
  parseCanvas,
  pruneNodes,
  ropePath,
  stepRope,
  type Rope,
  type CanvasData,
  type CanvasEdge,
  type CanvasNode,
  type NodeKind,
} from '@/lib/canvas';
import type { Project, Task, TaskPriority } from '@/lib/types';
import { cn } from '@/lib/utils';

// ponytail: área fixa com scroll, sem pan/zoom; trocar por transform se faltar espaço
const BOARD_W = 3000;
const BOARD_H = 2000;
const CARD_W = 260;
const CARD_H = 132;
const TASK_W = 220;
const TASK_H = 92;

type Tool = 'select' | CanvasEdge['kind'];
type Selection = { type: 'node' | 'edge'; id: string } | null;

// Quadro de planejamento. Sem `projectId` = quadro central; com `projects`,
// cada projeto ativo aparece como card (e pode ser amarrado a outros).
export function CanvasBoard({
  projectId,
  projects,
  header,
}: {
  projectId?: string;
  projects?: Project[];
  header?: React.ReactNode; // card de resumo mostrado na ilha expandida
}) {
  const qs = projectId ? `?projectId=${projectId}` : '';
  const { data, isLoading } = useQuery({
    queryKey: ['canvas', projectId ?? 'central'],
    queryFn: () => api.get<{ data: string | null }>(`/canvas${qs}`),
    gcTime: 0, // sempre relê do servidor ao abrir (o estado vivo fica no Board)
  });
  // Tasks do projeto: alimentam o seletor e os cards de task (dados ao vivo)
  const { data: tasks } = useTasks(projectId ?? '');
  if (isLoading || !data || (projectId && !tasks)) {
    return <p className="text-sm text-muted-foreground">Carregando…</p>;
  }
  let initial = withProjects(parseCanvas(data.data), projects);
  if (tasks) {
    const ids = new Set(tasks.map((t) => t.id));
    initial = pruneNodes(initial, (n) => n.kind !== 'task' || ids.has(n.taskId!));
  }
  return (
    <Board
      initial={initial}
      qs={qs}
      projects={projects}
      tasks={tasks}
      header={header}
    />
  );
}

// Sincroniza os cards com os projetos ativos: cria os que faltam (em grade)
// e remove cards/conexões de projetos que saíram.
function withProjects(data: CanvasData, projects?: Project[]): CanvasData {
  if (!projects) return data;
  const active = projects.filter((p) => !p.archived);
  const ids = new Set(active.map((p) => p.id));
  const { nodes } = pruneNodes(data, (n) => n.kind !== 'project' || ids.has(n.projectId!));
  const have = new Set(nodes.map((n) => n.projectId));
  active
    .filter((p) => !have.has(p.id))
    .forEach((p, i) =>
      nodes.push({
        id: crypto.randomUUID(),
        kind: 'project',
        projectId: p.id,
        x: 40 + (i % 3) * (CARD_W + 60),
        y: 200 + Math.floor(i / 3) * (CARD_H + 80), // abaixo da posição inicial da ilha
        w: CARD_W,
        h: CARD_H,
        color: TAG_COLORS[0],
      }),
    );
  return pruneNodes({ nodes, edges: data.edges }, () => true);
}

function Board({
  initial,
  qs,
  projects,
  tasks,
  header,
}: {
  initial: CanvasData;
  qs: string;
  projects?: Project[];
  tasks?: Task[];
  header?: React.ReactNode;
}) {
  const [data, setData] = useState(initial);
  const [tool, setTool] = useState<Tool>('select');
  // Cor padrão (formas novas) e último tipo de conexão — lembrados no navegador
  const [paint, setPaint] = useStored(COLOR_KEY, TAG_COLORS[0]);
  const [connKind, setConnKind] = useStored<ConnKind>(CONN_KEY, 'rope');
  const [pending, setPending] = useState<string | null>(null); // 1ª ponta da conexão
  const [sel, setSel] = useState<Selection>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);

  // Salva com debounce; ao sair da tela, grava o que estiver pendente.
  const save = useMutation({
    mutationFn: (d: CanvasData) => api.put(`/canvas${qs}`, { data: JSON.stringify(d) }),
    onError: (e) => toast.error(`Não foi possível salvar o quadro: ${e.message}`),
  });
  const latest = useRef(data);
  const dirty = useRef(false);
  useEffect(() => {
    if (data === initial) return;
    latest.current = data;
    dirty.current = true;
    const t = setTimeout(() => {
      dirty.current = false;
      save.mutate(data);
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  useEffect(
    () => () => {
      if (dirty.current) save.mutate(latest.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const patch = (id: string, p: Partial<CanvasNode>) =>
    setData((d) => ({
      ...d,
      nodes: d.nodes.map((n) => (n.id === id ? { ...n, ...p } : n)),
    }));

  // Itens novos nascem no centro da área visível (a ilha fica nos cantos),
  // com uma variação pequena para não empilharem exatamente
  function spot(w: number, h: number) {
    const s = scroller.current;
    const jitter = () => (Math.random() - 0.5) * 60;
    return {
      x: Math.max(0, (s?.scrollLeft ?? 0) + (s?.clientWidth ?? 800) / 2 - w / 2 + jitter()),
      y: Math.max(0, (s?.scrollTop ?? 0) + (s?.clientHeight ?? 600) / 2 - h / 2 + jitter()),
    };
  }

  // Traz a task para o quadro; se já estiver, seleciona e rola até ela
  function addTask(task: Task) {
    const existing = data.nodes.find((n) => n.kind === 'task' && n.taskId === task.id);
    if (existing) {
      setSel({ type: 'node', id: existing.id });
      scroller.current?.scrollTo({ left: existing.x - 80, top: existing.y - 80, behavior: 'smooth' });
      return;
    }
    const node: CanvasNode = {
      id: crypto.randomUUID(),
      kind: 'task',
      taskId: task.id,
      ...spot(TASK_W, TASK_H),
      w: TASK_W,
      h: TASK_H,
      color: task.group?.color ?? EDGE_COLOR,
    };
    setData((d) => ({ ...d, nodes: [...d.nodes, node] }));
    setSel({ type: 'node', id: node.id });
  }

  function addNode(kind: NodeKind) {
    const w = 180;
    const h = kind === 'text' ? 44 : 90;
    const node: CanvasNode = {
      id: crypto.randomUUID(),
      kind,
      ...spot(w, h),
      w,
      h,
      color: paint,
      text: '',
    };
    setData((d) => ({ ...d, nodes: [...d.nodes, node] }));
    setSel({ type: 'node', id: node.id });
    setEditing(node.id);
  }

  function removeSelected() {
    if (!sel) return;
    setData((d) =>
      sel.type === 'edge'
        ? { ...d, edges: d.edges.filter((e) => e.id !== sel.id) }
        : {
            nodes: d.nodes.filter((n) => n.id !== sel.id),
            edges: d.edges.filter((e) => e.from !== sel.id && e.to !== sel.id),
          },
    );
    setSel(null);
  }

  function clickNode(id: string) {
    if (tool === 'select') return setSel({ type: 'node', id });
    if (!pending) return setPending(id);
    if (pending !== id) {
      const edge: CanvasEdge = { id: crypto.randomUUID(), from: pending, to: id, kind: tool };
      setData((d) => ({ ...d, edges: [...d.edges, edge] }));
    }
    setPending(null);
    setTool('select');
  }

  function pickTool(t: Tool) {
    setTool(t);
    setPending(null);
  }

  // Esc cancela o modo de ligar de qualquer lugar da tela (não só com foco no quadro)
  useEffect(() => {
    if (tool === 'select') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') pickTool('select');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tool]);

  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  const selNode = sel?.type === 'node' ? byId.get(sel.id) : undefined;
  const selEdge = sel?.type === 'edge' ? data.edges.find((e) => e.id === sel.id) : undefined;

  const patchEdge = (id: string, p: Partial<CanvasEdge>) =>
    setData((d) => ({ ...d, edges: d.edges.map((e) => (e.id === id ? { ...e, ...p } : e)) }));

  // Cor escolhida vira a padrão e pinta o que estiver selecionado
  function applyColor(color: string) {
    setPaint(color);
    if (selNode && selNode.kind !== 'project') patch(selNode.id, { color });
    if (selEdge) patchEdge(selEdge.id, { color });
  }

  // Ilha: escolher o tipo ativa o modo de ligar (escolher o ativo de novo cancela)
  function pickConnection(k: ConnKind) {
    setConnKind(k);
    pickTool(tool === k ? 'select' : k);
  }
  // card de projeto não pode ser apagado (ele volta sozinho enquanto o projeto existir)
  const canDelete = sel && selNode?.kind !== 'project';

  return (
    // ponytail: offsets fixos = sidebar (w-60, só lg+) e topbar (h-14); se o layout mudar, ajustar aqui
    <div className="fixed bottom-0 left-0 right-0 top-14 z-30 bg-background lg:left-60">
      <div
        ref={scroller}
        tabIndex={0}
        aria-label="Quadro de planejamento"
        onKeyDown={(e) => {
          if (e.key === 'Escape') pickTool('select');
          if ((e.key === 'Delete' || e.key === 'Backspace') && !editing && canDelete) {
            removeSelected();
          }
        }}
        className="h-full overflow-auto bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
      >
        <div
          className="dot-grid relative"
          style={{ width: BOARD_W, height: BOARD_H }}
          onPointerDown={(e) => {
            // clique no fundo: limpa a seleção e cancela o modo de ligar
            if (e.target === e.currentTarget) {
              setSel(null);
              pickTool('select');
            }
          }}
        >
          {/* Conexões por baixo das formas */}
          <svg
            width={BOARD_W}
            height={BOARD_H}
            className="pointer-events-none absolute inset-0"
          >
            <defs>
              <marker id="arrowhead" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
              </marker>
            </defs>
            {data.edges.map((e) => {
              const a = byId.get(e.from);
              const b = byId.get(e.to);
              if (!a || !b) return null;
              const active = sel?.type === 'edge' && sel.id === e.id;
              const select = () => setSel({ type: 'edge', id: e.id });
              if (e.kind === 'rope') {
                const { p, q } = edgeEnds(a, b);
                return (
                  <RopeEdge
                    key={e.id}
                    x1={p.x}
                    y1={p.y}
                    x2={q.x}
                    y2={q.y}
                    fallback={edgePath(a, b, 'rope')}
                    color={e.color}
                    active={active}
                    onSelect={select}
                  />
                );
              }
              const d = edgePath(a, b, e.kind);
              return (
                <g key={e.id}>
                  <path
                    d={d}
                    fill="none"
                    stroke={active ? 'var(--primary)' : (e.color ?? EDGE_COLOR)}
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    strokeDasharray={e.kind === 'line' ? '4 6' : undefined}
                    markerEnd={e.kind === 'arrow' ? 'url(#arrowhead)' : undefined}
                  />
                  {/* área de clique generosa */}
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={16}
                    className="pointer-events-auto cursor-pointer"
                    onPointerDown={select}
                  />
                </g>
              );
            })}
          </svg>

          {data.nodes.map((n) => {
            const project = n.kind === 'project' ? projects?.find((p) => p.id === n.projectId) : undefined;
            if (n.kind === 'project' && !project) return null;
            const task = n.kind === 'task' ? tasks?.find((t) => t.id === n.taskId) : undefined;
            if (n.kind === 'task' && !task) return null;
            const fixed = n.kind === 'project' || n.kind === 'task'; // tamanho/estilo próprios
            const selected = sel?.type === 'node' && sel.id === n.id;
            const isEditing = editing === n.id;
            return (
              <div
                key={n.id}
                onPointerDown={(e) => {
                  if (isEditing) return;
                  clickNode(n.id);
                  if (tool !== 'select') return;
                  // canto inferior direito = alça nativa de redimensionar
                  const r = e.currentTarget.getBoundingClientRect();
                  if (!fixed && e.clientX > r.right - 18 && e.clientY > r.bottom - 18) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = { id: n.id, dx: e.clientX - n.x, dy: e.clientY - n.y };
                }}
                onPointerMove={(e) => {
                  const g = drag.current;
                  if (g?.id !== n.id) return;
                  patch(n.id, {
                    x: Math.max(0, Math.min(BOARD_W - n.w, e.clientX - g.dx)),
                    y: Math.max(0, Math.min(BOARD_H - n.h, e.clientY - g.dy)),
                  });
                }}
                onPointerUp={(e) => {
                  drag.current = null;
                  // captura o tamanho após o resize nativo
                  const { offsetWidth: w, offsetHeight: h } = e.currentTarget;
                  if (w !== n.w || h !== n.h) patch(n.id, { w, h });
                }}
                onDoubleClick={() => !fixed && setEditing(n.id)}
                className={cn(
                  'absolute flex touch-none select-none items-center justify-center overflow-hidden text-sm',
                  n.kind === 'ellipse' ? 'rounded-[50%]' : 'rounded-md',
                  !fixed && 'resize',
                  n.kind !== 'text' && 'border',
                  tool === 'select' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair',
                  (selected || pending === n.id) && 'outline outline-2 outline-offset-2 outline-primary',
                )}
                style={{
                  left: n.x,
                  top: n.y,
                  width: n.w,
                  height: n.h,
                  minWidth: 60,
                  minHeight: 32,
                  ...(fixed
                    ? { background: 'var(--card)', borderColor: 'var(--border-strong)' }
                    : n.kind === 'text'
                      ? { color: n.color }
                      : { background: `color-mix(in srgb, ${n.color} 14%, var(--card))`, borderColor: `${n.color}99`, color: n.color }),
                }}
              >
                {project ? (
                  <ProjectCard project={project} />
                ) : task ? (
                  <TaskCard task={task} />
                ) : isEditing ? (
                  <textarea
                    autoFocus
                    aria-label="Texto da forma"
                    value={n.text ?? ''}
                    onChange={(e) => patch(n.id, { text: e.target.value })}
                    onBlur={() => setEditing(null)}
                    onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}
                    className="h-full w-full resize-none bg-transparent p-2 text-center font-medium outline-none"
                  />
                ) : (
                  <span className="whitespace-pre-wrap break-words p-2 text-center font-medium">
                    {n.text || (
                      <span className="opacity-50">Duplo clique para escrever</span>
                    )}
                  </span>
                )}
              </div>
            );
          })}

          {/* Atalhos sobre o item selecionado: conexão, cor e excluir */}
          {sel && tool === 'select' && !editing && (() => {
            let x: number;
            let y: number;
            let below = false;
            if (selNode) {
              x = selNode.x + selNode.w / 2;
              below = selNode.y < 56; // sem espaço acima → vai para baixo
              y = below ? selNode.y + selNode.h + 10 : selNode.y - 10;
            } else if (selEdge) {
              const a = byId.get(selEdge.from);
              const b = byId.get(selEdge.to);
              if (!a || !b) return null;
              const { p, q } = edgeEnds(a, b);
              x = (p.x + q.x) / 2;
              y = (p.y + q.y) / 2 - 14;
            } else return null;
            const noColor = selNode?.kind === 'project' || selNode?.kind === 'task';
            return (
              <div
                className="absolute z-20 flex items-center gap-1 rounded-md border border-border-strong bg-popover p-1 shadow-xl"
                style={{ left: x, top: y, transform: `translate(-50%, ${below ? '0' : '-100%'})` }}
              >
                <ConnectionMenu
                  compact
                  value={selEdge ? selEdge.kind : connKind}
                  label={selEdge ? 'Tipo da conexão' : 'Conectar a partir daqui'}
                  onPick={(k) => {
                    if (selEdge) return patchEdge(selEdge.id, { kind: k });
                    // começa a ligação a partir da forma selecionada
                    setConnKind(k);
                    setTool(k);
                    setPending(selNode!.id);
                  }}
                />
                {!noColor && (
                  <ColorMenu
                    compact
                    value={selNode?.color ?? selEdge?.color ?? EDGE_COLOR}
                    onPick={applyColor}
                  />
                )}
                {canDelete && (
                  <Button
                    size="icon"
                    variant="destructive"
                    aria-label="Excluir selecionado"
                    title="Excluir"
                    onClick={removeSelected}
                    className="size-8"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </div>
            );
          })()}
        </div>
      </div>
      <Island
        header={header}
        tools={[
          { label: 'Retângulo', icon: Square, onClick: () => addNode('rect') },
          { label: 'Elipse', icon: Circle, onClick: () => addNode('ellipse') },
          { label: 'Texto', icon: Type, onClick: () => addNode('text') },
        ]}
        hint={
          tool !== 'select'
            ? pending
              ? 'Clique na segunda forma'
              : 'Clique na primeira forma'
            : null
        }
        tasks={tasks}
        tasksOnBoard={new Set(data.nodes.map((n) => n.taskId).filter((id): id is string => !!id))}
        onTask={addTask}
        connKind={connKind}
        connActive={tool !== 'select'}
        onConnection={pickConnection}
        color={paint}
        onColor={applyColor}
      />
    </div>
  );
}

interface IslandTool {
  label: string;
  icon: typeof Link2;
  active?: boolean;
  onClick: () => void;
}

const ISLAND_KEY = 'devlog:canvas-island';
const COLOR_KEY = 'devlog:canvas-color';
const CONN_KEY = 'devlog:canvas-connection';
const EDGE_COLOR = '#8b8b93';

type ConnKind = CanvasEdge['kind'];
const CONN: Record<ConnKind, { label: string; icon: typeof Link2 }> = {
  line: { label: 'Linha', icon: Minus },
  arrow: { label: 'Seta', icon: MoveUpRight },
  rope: { label: 'Corda', icon: Spline },
};

// Valor de texto lembrado no navegador (localStorage pode não existir/falhar)
function useStored<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      return (localStorage.getItem(key) as T | null) ?? initial;
    } catch {
      return initial;
    }
  });
  function set(v: T) {
    setValue(v);
    try {
      localStorage.setItem(key, v);
    } catch {
      /* ignore */
    }
  }
  return [value, set];
}

const menuItem =
  'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 cursor-pointer';

// Botão que mostra o tipo de conexão escolhido; abre o menu só para escolher
function ConnectionMenu({
  value,
  onPick,
  label,
  compact,
  active,
  className,
}: {
  value: ConnKind;
  onPick: (k: ConnKind) => void;
  label: string;
  compact?: boolean;
  active?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const { icon: Icon, label: name } = CONN[value];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size={compact ? 'icon' : 'sm'}
          variant={active ? 'default' : 'outline'}
          aria-label={`${label}: ${name}`}
          title={`${label}: ${name}`}
          className={cn(compact && 'size-8', className)}
        >
          <Icon aria-hidden="true" />
          {!compact && (
            <>
              {name}
              <ChevronDown aria-hidden="true" className="opacity-60" />
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-40 p-1">
        {(Object.keys(CONN) as ConnKind[]).map((k) => {
          const { icon: I, label: l } = CONN[k];
          return (
            <button
              key={k}
              onClick={() => {
                onPick(k);
                setOpen(false);
              }}
              className={cn(menuItem, k === value && 'text-primary')}
            >
              <I aria-hidden="true" className="size-4" />
              {l}
              {k === value && <Check aria-hidden="true" className="ml-auto size-3.5" />}
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}

// Botão que mostra a cor atual; abre a paleta só para escolher
function ColorMenu({
  value,
  onPick,
  compact,
  className,
}: {
  value: string;
  onPick: (c: string) => void;
  compact?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size={compact ? 'icon' : 'sm'}
          variant="outline"
          aria-label="Cor"
          title="Cor (formas novas usam a última escolhida)"
          className={cn(compact && 'size-8', className)}
        >
          <span
            aria-hidden="true"
            className="size-4 rounded-full ring-1 ring-white/25"
            style={{ background: value }}
          />
          {!compact && (
            <>
              Cor
              <ChevronDown aria-hidden="true" className="opacity-60" />
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[11.25rem] p-2">
        <ColorPicker
          value={value}
          onChange={(c) => {
            onPick(c);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

// Corda com física: simula com Verlet e escreve o `d` direto no DOM a cada
// frame (sem re-render). Quando assenta, o loop dorme até uma ponta mexer.
// prefers-reduced-motion → curva estática.
function RopeEdge({
  x1,
  y1,
  x2,
  y2,
  fallback,
  color: edgeColor,
  active,
  onSelect,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  fallback: string;
  color?: string;
  active: boolean;
  onSelect: () => void;
}) {
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const rope = useRef<Rope | null>(null);
  const raf = useRef(0);

  useLayoutEffect(() => {
    const draw = (d: string) => paths.current.forEach((el) => el?.setAttribute('d', d));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(fallback);
      return;
    }
    const p = { x: x1, y: y1 };
    const q = { x: x2, y: y2 };
    rope.current ??= makeRope(p, q);
    cancelAnimationFrame(raf.current);
    let quiet = 0;
    const tick = () => {
      const motion = stepRope(rope.current!, p, q);
      draw(ropePath(rope.current!.pts));
      quiet = motion < 0.02 ? quiet + 1 : 0;
      if (quiet < 30) raf.current = requestAnimationFrame(tick);
    };
    tick();
  }, [x1, y1, x2, y2, fallback]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const color = active ? 'var(--primary)' : (edgeColor ?? EDGE_COLOR);
  // `d` só é escrito pelo efeito: se fosse prop, cada re-render do quadro
  // resetaria a corda para a curva estática.
  return (
    <g>
      <path ref={(el) => { paths.current[0] = el; }} fill="none" stroke={color} strokeWidth={3.5} strokeLinecap="round" />
      {/* trançado: traços escuros por cima do fio */}
      <path ref={(el) => { paths.current[1] = el; }} fill="none" stroke="#050506" strokeOpacity={0.55} strokeWidth={3.5} strokeDasharray="2 5" />
      <path
        ref={(el) => { paths.current[2] = el; }}
        fill="none"
        stroke="transparent"
        strokeWidth={16}
        className="pointer-events-auto cursor-pointer"
        onPointerDown={onSelect}
      />
    </g>
  );
}

// Ilha flutuante: arrastável pela alça, em pé ou deitada, e retrátil.
// Compacta = só as ferramentas (ícones); expandida = card de resumo + rótulos.
function Island({
  header,
  tools,
  hint,
  tasks,
  tasksOnBoard,
  onTask,
  connKind,
  connActive,
  onConnection,
  color,
  onColor,
}: {
  header?: React.ReactNode;
  tools: IslandTool[];
  hint: string | null;
  tasks?: Task[];
  tasksOnBoard: Set<string>;
  onTask: (t: Task) => void;
  connKind: ConnKind;
  connActive: boolean;
  onConnection: (k: ConnKind) => void;
  color: string;
  onColor: (c: string) => void;
}) {
  const [s, setS] = useState(() => {
    const base = { x: 16, y: 16, vertical: false, open: true };
    try {
      return { ...base, ...JSON.parse(localStorage.getItem(ISLAND_KEY) ?? '{}') } as typeof base;
    } catch {
      return base;
    }
  });
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const el = useRef<HTMLDivElement>(null);
  function update(p: Partial<typeof s>) {
    setS((prev) => {
      // nada mudou → mesmo objeto (evita re-render em cadeia a partir do fit)
      if (Object.entries(p).every(([k, v]) => prev[k as keyof typeof prev] === v)) return prev;
      const next = { ...prev, ...p };
      try {
        localStorage.setItem(ISLAND_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }
  // Reencaixa a ilha na área visível (depois de expandir/girar/soltar/abrir)
  function fit() {
    requestAnimationFrame(() => {
      const node = el.current;
      const area = node?.parentElement;
      if (!node || !area) return;
      const r = node.getBoundingClientRect();
      const a = area.getBoundingClientRect();
      const x = Math.max(0, Math.min(r.left - a.left, a.width - r.width));
      const y = Math.max(0, Math.min(r.top - a.top, a.height - r.height));
      // o arraste mexe direto no DOM: alinha o estilo mesmo se o estado não mudar
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
      update({ x, y });
    });
  }

  const iconBtn =
    'flex size-8 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 cursor-pointer';
  const toolCls = cn(s.open && s.vertical && 'justify-start', !s.open && 'size-8');

  return (
    <div
      ref={(node) => {
        // ao montar: posição salva pode não caber mais (janela menor)
        if (node && !el.current) fit();
        el.current = node;
      }}
      // Arrasta por qualquer área "vazia" da ilha (fora de botões/links).
      // Durante o arraste move direto no DOM (sem re-render nem localStorage a
      // cada pixel); o estado só é gravado ao soltar.
      onPointerDown={(e) => {
        const t = e.target as HTMLElement;
        if (!e.currentTarget.contains(t) || t.closest('button, a, input, textarea')) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        grab.current = { dx: e.clientX - s.x, dy: e.clientY - s.y };
      }}
      onPointerMove={(e) => {
        if (!grab.current) return;
        e.currentTarget.style.left = `${e.clientX - grab.current.dx}px`;
        e.currentTarget.style.top = `${e.clientY - grab.current.dy}px`;
      }}
      onPointerUp={() => {
        if (!grab.current) return;
        grab.current = null;
        fit(); // lê a posição final do DOM, encaixa na área e salva
      }}
      className={cn(
        'frame absolute z-10 flex max-h-[calc(100%-1rem)] max-w-[calc(100%-1rem)] cursor-grab touch-none select-none gap-2 overflow-auto rounded-md border border-border-strong bg-popover p-2 shadow-2xl active:cursor-grabbing',
        !s.open && !s.vertical ? 'flex-row items-center' : 'flex-col',
      )}
      style={{ left: s.x, top: s.y }}
    >
      <div className={cn('flex gap-1', s.vertical && !s.open ? 'flex-col' : 'items-center')}>
        <span aria-hidden="true" title="Arraste para mover" className="flex size-8 shrink-0 items-center justify-center text-muted-foreground/60">
          <GripVertical className="size-4" />
        </span>
        <button
          aria-label={s.vertical ? 'Deitar ilha' : 'Colocar ilha em pé'}
          title={s.vertical ? 'Deitar' : 'Em pé'}
          className={iconBtn}
          onClick={() => {
            update({ vertical: !s.vertical });
            fit();
          }}
        >
          <RotateCw aria-hidden="true" className="size-4" />
        </button>
        <button
          aria-label={s.open ? 'Compactar ilha' : 'Expandir ilha'}
          aria-expanded={s.open}
          title={s.open ? 'Compactar' : 'Expandir'}
          className={iconBtn}
          onClick={() => {
            update({ open: !s.open });
            fit();
          }}
        >
          {s.open ? (
            <Minimize2 aria-hidden="true" className="size-4" />
          ) : (
            <Maximize2 aria-hidden="true" className="size-4" />
          )}
        </button>
      </div>

      {/* Expandida: resumo em cima, ferramentas embaixo. w-0+min-w-full = o
          texto não alarga a ilha; quem define a largura é a fileira de botões */}
      <div className="flex flex-col gap-2">
        {s.open && header && (
          <div className={s.vertical ? 'w-64 max-w-full' : 'w-0 min-w-full'}>{header}</div>
        )}

        <div className={cn('flex gap-1.5', s.vertical ? 'flex-col' : 'flex-row flex-wrap items-center')}>
          {tools.map(({ label, icon: Icon, active, onClick }) => (
            <Button
              key={label}
              size={s.open ? 'sm' : 'icon'}
              variant={active ? 'default' : 'outline'}
              aria-pressed={active}
              aria-label={label}
              title={label}
              onClick={onClick}
              className={toolCls}
            >
              <Icon aria-hidden="true" />
              {s.open && label}
            </Button>
          ))}
          {tasks && (
            <TaskPicker
              compact={!s.open}
              tasks={tasks}
              onBoard={tasksOnBoard}
              onPick={onTask}
              className={toolCls}
            />
          )}
          <ConnectionMenu
            compact={!s.open}
            value={connKind}
            active={connActive}
            label="Conexão"
            onPick={onConnection}
            className={toolCls}
          />
          <ColorMenu compact={!s.open} value={color} onPick={onColor} className={toolCls} />
        </div>
      </div>

      {hint && <p className="label-mono text-primary">{hint}</p>}
      {s.open && (
        <p className="w-0 min-w-full text-[11px] leading-relaxed text-muted-foreground">
          Arraste para mover · canto inferior direito redimensiona · duplo clique edita ·
          Delete apaga · salva sozinho
        </p>
      )}
    </div>
  );
}

const PRIORITY_COLOR: Record<TaskPriority, string> = {
  ALTA: '#f87171',
  MEDIA: '#fbbf24',
  BAIXA: '#9aa0aa',
};

// Busca as tasks do projeto e traz a escolhida para o quadro
function TaskPicker({
  tasks,
  onBoard,
  onPick,
  compact,
  className,
}: {
  tasks: Task[];
  onBoard: Set<string>;
  onPick: (t: Task) => void;
  compact?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const term = q.trim().toLowerCase();
  // as que ainda não estão no quadro vêm primeiro
  const list = tasks
    .filter((t) => t.title.toLowerCase().includes(term))
    .sort((a, b) => Number(onBoard.has(a.id)) - Number(onBoard.has(b.id)));
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQ('');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          size={compact ? 'icon' : 'sm'}
          variant="outline"
          aria-label="Trazer task"
          title="Trazer task do projeto"
          className={cn(compact && 'size-8', className)}
        >
          <ListTodo aria-hidden="true" />
          {!compact && 'Task'}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        <div className="relative mb-2">
          <Search
            aria-hidden="true"
            className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            autoFocus // abre para digitar: único campo do popover
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar task…"
            aria-label="Buscar task"
            className="h-8 pl-8"
          />
        </div>
        <div className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
          {!list.length && (
            <p className="py-4 text-center text-xs text-muted-foreground">
              {tasks.length ? 'Nenhuma task encontrada.' : 'Nenhuma task neste projeto.'}
            </p>
          )}
          {list.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                onPick(t);
                setOpen(false);
                setQ('');
              }}
              className={cn(menuItem, 'text-left')}
            >
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ background: t.group?.color ?? EDGE_COLOR }}
              />
              <span
                className={cn(
                  'min-w-0 flex-1 truncate',
                  t.status === 'CONCLUIDO' && 'text-muted-foreground line-through',
                )}
              >
                {t.title}
              </span>
              {onBoard.has(t.id) && (
                <span className="shrink-0 text-[10px] text-muted-foreground">no quadro</span>
              )}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// Card de task: mais simples que o de projeto e diferente das formas —
// faixa na cor do grupo, rótulo "TASK", título, prioridade, status e progresso.
function TaskCard({ task }: { task: Task }) {
  const done = task.status === 'CONCLUIDO';
  return (
    <div className="flex h-full w-full text-foreground">
      <span
        aria-hidden="true"
        className="w-1 shrink-0"
        style={{ background: task.group?.color ?? EDGE_COLOR }}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1 px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          <span className="label-mono text-[9px]">Task</span>
          <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted-foreground">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full"
              style={{ background: PRIORITY_COLOR[task.priority] }}
            />
            {PRIORITY_LABEL[task.priority]}
          </span>
        </div>
        <p
          className={cn(
            'line-clamp-2 text-xs font-medium leading-snug',
            done && 'text-muted-foreground line-through',
          )}
        >
          {task.title}
        </p>
        <div className="mt-auto flex items-center gap-2">
          <span className="shrink-0 text-[10px] text-muted-foreground">
            {STATUS_LABEL[task.status]}
          </span>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-secondary">
            <div className="h-full bg-primary" style={{ width: `${task.progress}%` }} />
          </div>
          <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
            {task.progress}%
          </span>
        </div>
      </div>
    </div>
  );
}

// Mesmo visual do cabeçalho do projeto: pontos animados, tags e contadores
function ProjectCard({ project }: { project: Project }) {
  return (
    <div className="frame relative isolate flex h-full w-full flex-col gap-2 p-4 text-foreground">
      <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 w-2/3 [mask-image:linear-gradient(to_left,black,transparent)]">
        <DotField cell={7} coverage={0.36} speed={0.8} />
      </div>
      <div className="flex items-start justify-between gap-2">
        <span className="line-clamp-2 font-semibold leading-tight tracking-tight">{project.name}</span>
        <Link
          href={`/projetos/${project.id}`}
          aria-label={`Abrir ${project.name}`}
          title="Abrir projeto"
          onPointerDown={(e) => e.stopPropagation()}
          className="rounded-sm p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <div className="flex flex-wrap gap-1">
        {project.tags?.slice(0, 3).map((tag) => (
          <span
            key={tag.id}
            className="inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium"
            style={{ background: `${tag.color}1a`, borderColor: `${tag.color}4d`, color: tag.color }}
          >
            <span aria-hidden="true" className="size-1.5" style={{ background: tag.color }} />
            {tag.name}
          </span>
        ))}
      </div>
      <span className="mt-auto font-mono text-[10px] tabular-nums text-muted-foreground">
        {project._count?.tasks ?? 0} tasks · {project._count?.sessions ?? 0} sessões ·{' '}
        {project._count?.notes ?? 0} notas
      </span>
    </div>
  );
}
