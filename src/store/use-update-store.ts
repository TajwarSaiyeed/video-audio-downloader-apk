import { create } from 'zustand';
import {
  type AppUpdateInfo,
  checkLatestGitHubRelease,
  dismissUpdateTag,
  markUpdateNotified,
} from '@/services/app-update-service';
import { notifyNativeAppUpdate } from '@/services/ytdlp-service';

interface UpdateStoreState {
  availableUpdate: AppUpdateInfo | null;
  checking: boolean;
  lastCheckedTag: string | null;
  checkForUpdate: (force?: boolean) => Promise<'available' | 'up_to_date' | 'error'>;
  dismissUpdate: () => void;
}

export const useUpdateStore = create<UpdateStoreState>((set, get) => ({
  availableUpdate: null,
  checking: false,
  lastCheckedTag: null,

  checkForUpdate: async (force = false) => {
    if (get().checking) return 'up_to_date';
    set({ checking: true });

    try {
      const { update, latestTag } = await checkLatestGitHubRelease(force);
      set({
        availableUpdate: update,
        lastCheckedTag: latestTag,
        checking: false,
      });

      if (update) {
        if (!force) {
          const shouldNotify = await markUpdateNotified(update.tagName);
          if (shouldNotify) {
            void notifyNativeAppUpdate(update.tagName, update.downloadUrl);
          }
        }
        return 'available';
      }

      return 'up_to_date';
    } catch {
      set({ checking: false });
      return 'error';
    }
  },

  dismissUpdate: () => {
    const current = get().availableUpdate;
    set({ availableUpdate: null });
    if (current) {
      void dismissUpdateTag(current.tagName);
    }
  },
}));
