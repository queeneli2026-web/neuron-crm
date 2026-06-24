import { create } from 'zustand';
import type { MeResponse, AuthSession } from '@neuroncrm/types';
import { api } from './api';

interface AuthState {
  me: MeResponse | null;
  status: 'idle' | 'loading' | 'ready' | 'unauthenticated';
  setSession(session: AuthSession): void;
  loadMe(): Promise<void>;
  clear(): void;
}

export const useAuth = create<AuthState>((set) => ({
  me: null,
  status: 'idle',
  setSession: (session) => {
    api.tokens.setTokens(session);
    void useAuth.getState().loadMe();
  },
  loadMe: async () => {
    set({ status: 'loading' });
    try {
      const me = await api.me();
      set({ me, status: 'ready' });
    } catch {
      set({ me: null, status: 'unauthenticated' });
    }
  },
  clear: () => {
    api.tokens.clear();
    set({ me: null, status: 'unauthenticated' });
  },
}));
