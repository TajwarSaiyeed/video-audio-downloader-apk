import { create } from 'zustand';
import type { DownloadRecord } from '@/types/media';

interface PlayerState {
  activeVideo: DownloadRecord | null;
  activeAudio: DownloadRecord | null;
  audioExpanded: boolean;
  openVideo: (record: DownloadRecord) => void;
  closeVideo: () => void;
  openAudio: (record: DownloadRecord) => void;
  setAudioExpanded: (expanded: boolean) => void;
  closeAudio: () => void;
}

export const usePlayerStore = create<PlayerState>((set) => ({
  activeVideo: null,
  activeAudio: null,
  audioExpanded: false,

  openVideo: (record) =>
    set({
      activeVideo: record,
      activeAudio: null,
      audioExpanded: false,
    }),

  closeVideo: () => set({ activeVideo: null }),

  openAudio: (record) =>
    set({
      activeAudio: record,
      activeVideo: null,
    }),

  setAudioExpanded: (audioExpanded) => set({ audioExpanded }),

  closeAudio: () =>
    set({
      activeAudio: null,
      audioExpanded: false,
    }),
}));
