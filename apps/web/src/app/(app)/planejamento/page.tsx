'use client';

import { CanvasBoard } from '@/components/canvas/canvas-board';
import { useProjects } from '@/hooks/use-projects';

// O quadro ocupa a área de conteúdo inteira; o "cabeçalho" da tela mora na
// ilha flutuante (visível quando expandida).
export default function PlanejamentoPage() {
  const { data: projects } = useProjects();
  if (!projects) {
    return <p className="text-sm text-muted-foreground">Carregando…</p>;
  }
  return (
    <CanvasBoard
      projects={projects}
      header={
        <div className="flex flex-col gap-1.5 p-1">
          <p className="label-mono flex items-center gap-2">
            <span aria-hidden="true" className="size-1.5 bg-primary" />
            08 · Planejamento
          </p>
          <h1 className="text-xl font-semibold leading-tight tracking-tight">
            Planejamento
            <span className="serif-accent ml-1.5 text-[1.15em] text-foreground/80">geral.</span>
          </h1>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Seus projetos num quadro só: amarre os que se relacionam e anote ao redor.
          </p>
        </div>
      }
    />
  );
}
