'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import type { User } from '@/lib/types';

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () => api.get<User>('/auth/me'),
    retry: false,
  });
}

// O login só vale se o navegador guardou o cookie de sessão: confirma em
// /auth/me. Sem isso, um cookie bloqueado (Safari/iPhone com a API em outro
// domínio) parecia logado, mas todo dado voltava 401 e as telas ficavam vazias.
async function confirmSession(): Promise<User> {
  try {
    return await api.get<User>('/auth/me');
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      throw new Error(
        'Login aceito, mas o navegador não guardou a sessão (cookie bloqueado). ' +
          'Isso acontece no Safari/iPhone quando a API está em outro domínio.',
      );
    }
    throw e;
  }
}

export function useLogin() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { email: string; password: string }) => {
      await api.post<User>('/auth/login', data);
      return confirmSession();
    },
    // Popula o cache do ['me'] com o usuário confirmado: sem isso, o AuthGate
    // leria o 401 cacheado da tela de login e redirecionaria de volta.
    onSuccess: (user) => {
      queryClient.setQueryData(['me'], user);
      router.push('/');
    },
  });
}

export function useRegister() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string; email: string; password: string }) => {
      await api.post<User>('/auth/register', data);
      return confirmSession();
    },
    onSuccess: (user) => {
      queryClient.setQueryData(['me'], user);
      router.push('/');
    },
  });
}

export interface UpdateMeInput {
  name?: string;
  email?: string;
  currentPassword?: string;
  newPassword?: string;
}

export function useUpdateMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateMeInput) => api.patch<User>('/auth/me', data),
    // Atualiza o cache da sessão na hora (sidebar/AuthGate refletem o novo nome)
    onSuccess: (user) => queryClient.setQueryData(['me'], user),
  });
}

export function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/auth/logout'),
    onSuccess: () => {
      queryClient.clear(); // limpa cache — dados do usuário não vazam pra próxima sessão
      router.push('/login');
    },
  });
}
