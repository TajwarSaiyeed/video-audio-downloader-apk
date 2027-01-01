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
  toast: ToastMessage | null;
  setTab: (tab: AppTab) => void;
  setPendingSharedUrl: (url: string | null) => void;
  showToast: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
  clearToast: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useNavigationStore = create<NavigationState>((set) => ({
  activeTab: 'home',
  pendingSharedUrl: null,
  toast: null,

  setTab: (activeTab) => set({ activeTab }),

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
