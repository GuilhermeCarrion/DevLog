'use client';

import { Pause, Play, Square, Timer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FinishSessionDialog } from '@/components/sessions/finish-session-dialog';
import { TaskSelectList } from '@/components/tasks/task-select-list';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import {
  useActiveSession,
  useCapture,
  usePauseSession,
  useResumeSession,
  useUpdateSession,
} from '@/hooks/use-sessions';
import { useTasks } from '@/hooks/use-tasks';
import { formatSeconds } from '@/lib/format';
import { sessionElapsedSeconds, type WorkSession } from '@/lib/types';
import { cn } from '@/lib/utils';

// Badge fixo do timer: aparece em qualquer tela enquanto há sessão ativa.
// Clicar abre a captura rápida (texto vai CONCATENANDO em notes/commits).
export function ActiveSessionBadge() {
  const { data: active } = useActiveSession();
  const capture = useCapture();
  const pause = usePauseSession();
  const resume = useResumeSession();
  const [notes, setNotes] = useState('');
  const [commits, setCommits] = useState('');
  const [finishOpen, setFinishOpen] = useState(false);

  // O cronômetro só corre enquanto há segmento em andamento (runningSince).
  // Pausada = tempo congelado (não precisa de tick).
  const running = Boolean(active?.runningSince);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  if (!active?.startedAt) return null;

  const elapsed = formatSeconds(sessionElapsedSeconds(active, now));

  function handleCapture() {
    if (!notes.trim() && !commits.trim()) return;
    capture.mutate(
      {
        id: active!.id,
        notes: notes.trim() || undefined,
        commits: commits.trim() || undefined,
      },
      {
        onSuccess: () => {
          setNotes('');
          setCommits('');
          toast.success('Capturado!');
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <button
              aria-label={`Sessão ${running ? 'em andamento' : 'pausada'}: ${elapsed} em ${active.project.name}`}
              className={cn(
                'flex min-w-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer',
                running
                  ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/20'
                  : 'border-border bg-secondary text-muted-foreground hover:bg-accent',
              )}
            >
              <Timer className={cn('size-4', running && 'animate-pulse')} />
              <span className="font-mono">{elapsed}</span>
              {!running && <span className="hidden text-xs sm:inline">(pausada)</span>}
              <span className="hidden max-w-32 truncate text-xs opacity-80 sm:inline">
                {active.project.name}
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-[min(24rem,calc(100vw-1rem))]">
            <SessionTasksPicker session={active} />
            <p className="mb-2 text-sm font-medium">Captura rápida</p>
            <div className="flex flex-col gap-2">
              <Textarea
                placeholder="O que está acontecendo? (vai para as notas da sessão)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
              />
              <Textarea
                placeholder="Commits (um por linha: hash - descrição)"
                value={commits}
                onChange={(e) => setCommits(e.target.value)}
                rows={2}
                className="font-mono text-xs"
              />
              <Button
                size="sm"
                onClick={handleCapture}
                disabled={capture.isPending || (!notes.trim() && !commits.trim())}
              >
                Capturar
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        {running ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => pause.mutate(active.id, { onError: (e) => toast.error(e.message) })}
            disabled={pause.isPending}
            title="Pausar (para o cronômetro, continua a mesma sessão)"
            aria-label="Pausar sessão"
            className="max-sm:px-2"
          >
            <Pause aria-hidden="true" className="size-3" />
            <span className="hidden sm:inline">Pausar</span>
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={() => resume.mutate(active.id, { onError: (e) => toast.error(e.message) })}
            disabled={resume.isPending}
            title="Retomar a sessão"
            aria-label="Retomar sessão"
            className="max-sm:px-2"
          >
            <Play aria-hidden="true" className="size-3" />
            <span className="hidden sm:inline">Retomar</span>
          </Button>
        )}

        <Button
          variant="destructive"
          size="sm"
          onClick={() => setFinishOpen(true)}
          title="Encerrar sessão"
          aria-label="Encerrar sessão"
          className="max-sm:px-2"
        >
          <Square aria-hidden="true" className="size-3" />
          <span className="hidden sm:inline">Encerrar</span>
        </Button>
      </div>

      <FinishSessionDialog
        session={active}
        open={finishOpen}
        onOpenChange={setFinishOpen}
      />
    </>
  );
}

// Tasks da sessão em andamento — marcar/desmarcar salva na hora (o encerrar
// já vem pré-preenchido com elas). Monta só com o popover aberto.
function SessionTasksPicker({ session }: { session: WorkSession }) {
  const { data: tasks } = useTasks(session.projectId);
  const update = useUpdateSession();
  const [selected, setSelected] = useState(() => session.tasks.map((t) => t.id));

  if (!tasks?.length) return null;

  function toggle(id: string) {
    const next = selected.includes(id)
      ? selected.filter((t) => t !== id)
      : [...selected, id];
    setSelected(next);
    update.mutate(
      { id: session.id, taskIds: next },
      { onError: (e) => toast.error(e.message) },
    );
  }

  return (
    <div className="mb-3 flex flex-col gap-1.5 border-b border-border pb-3">
      <p className="text-sm font-medium">Tasks da sessão</p>
      <TaskSelectList tasks={tasks} selectedIds={selected} onToggle={toggle} />
    </div>
  );
}
