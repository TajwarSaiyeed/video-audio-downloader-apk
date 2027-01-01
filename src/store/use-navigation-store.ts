import { create } from 'zustand';
import type { AppTab } from '@/types/media';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'neutral' | 'success' | 'error';
}

interface NavigationState {
  activeTab: AppTab;
  pendingSharedUrl: string | null;
  exitDialogOpen: boolean;
  scrollTopTick: Record<AppTab, number>;
  homeScrollY: number;
  quickPasteTick: number;
  toast: ToastMessage | null;
  setTab: (tab: AppTab) => void;
  triggerScrollTop: (tab: AppTab) => void;
  setHomeScrollY: (y: number) => void;
  triggerQuickPaste: () => void;
  setExitDialogOpen: (open: boolean) => void;
  setPendingSharedUrl: (url: string | null) => void;
  showToast: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
  clearToast: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useNavigationStore = create<NavigationState>((set) => ({
  activeTab: 'home',
  pendingSharedUrl: null,
  exitDialogOpen: false,
  scrollTopTick: { home: 0, downloads: 0, settings: 0 },
  homeScrollY: 0,
  quickPasteTick: 0,
  toast: null,

  setTab: (activeTab) => set({ activeTab }),

  triggerScrollTop: (tab) =>
    set((state) => ({
      scrollTopTick: {
        ...state.scrollTopTick,
        [tab]: state.scrollTopTick[tab] + 1,
      },
    })),

  setHomeScrollY: (homeScrollY) => set({ homeScrollY }),

  triggerQuickPaste: () =>
    set((state) => ({
      activeTab: 'home',
      quickPasteTick: state.quickPasteTick + 1,
      scrollTopTick: {
        ...state.scrollTopTick,
        home: state.scrollTopTick.home + 1,
      },
    })),

  setExitDialogOpen: (exitDialogOpen) => set({ exitDialogOpen }),

  setPendingSharedUrl: (pendingSharedUrl) =>
    set((state) => ({
      pendingSharedUrl,
      activeTab: pendingSharedUrl ? 'home' : state.activeTab,
    })),

  showToast: (text, tone = 'neutral') => {
    if (toastTimer) clearTimeout(toastTimer);
    const id = Date.now();
    set({ toast: { id, text, tone } });
    toastTimer = setTimeout(() => {
      set((state) => (state.toast?.id === id ? { toast: null } : state));
    }, 3000);
  },

  clearToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },
}));
