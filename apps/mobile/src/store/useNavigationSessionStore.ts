import { create } from 'zustand';

/**
 * The navigation session is a state machine, not server state (see docs/ARCHITECTURE.md §3),
 * so it lives in Zustand rather than TanStack Query. Phase 5 fills this in with the real
 * off-route detection and rerouting states; this is the scaffold later phases build on.
 */
export type NavigationSessionStatus = 'idle' | 'active' | 'paused';

interface NavigationSessionState {
  status: NavigationSessionStatus;
  start: () => void;
  pause: () => void;
  stop: () => void;
}

export const useNavigationSessionStore = create<NavigationSessionState>((set) => ({
  status: 'idle',
  start: () => set({ status: 'active' }),
  pause: () => set({ status: 'paused' }),
  stop: () => set({ status: 'idle' }),
}));
