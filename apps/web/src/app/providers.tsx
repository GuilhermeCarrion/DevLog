'use client';

import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { useState } from 'react';
import { Toaster } from 'sonner';
import { ConfirmProvider } from '@/components/ui/confirm-dialog';
import { ApiError } from '@/lib/api';

const isUnauthorized = (e: unknown) => e instanceof ApiError && e.status === 401;

export function Providers({ children }: { children: React.ReactNode }) {
  // useState garante um QueryClient por montagem (não recriado a cada render)
  const [queryClient] = useState(() => {
    // Sessão perdida no meio do uso (expirou ou cookie bloqueado): em vez de
    // mostrar telas vazias, revalida o /auth/me — o AuthGate leva pro login.
    const onError = (e: unknown, key?: readonly unknown[]) => {
      // Só quando havia alguém logado: na tela de login (senha errada) a
      // revalidação remontava o formulário e apagava a mensagem de erro.
      if (isUnauthorized(e) && key?.[0] !== 'me' && client.getQueryData(['me'])) {
        client.invalidateQueries({ queryKey: ['me'] });
      }
    };
    const client: QueryClient = new QueryClient({
      queryCache: new QueryCache({ onError: (e, q) => onError(e, q.queryKey) }),
      mutationCache: new MutationCache({ onError: (e) => onError(e) }),
      defaultOptions: {
        queries: {
          staleTime: 30_000,
          // 401 não melhora tentando de novo
          retry: (count, e) => !isUnauthorized(e) && count < 1,
          refetchOnWindowFocus: false,
        },
      },
    });
    return client;
  });

  return (
    <QueryClientProvider client={queryClient}>
      <ConfirmProvider>{children}</ConfirmProvider>
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: 'var(--popover)',
            border: '1px solid var(--border)',
            color: 'var(--foreground)',
          },
        }}
      />
    </QueryClientProvider>
  );
}
