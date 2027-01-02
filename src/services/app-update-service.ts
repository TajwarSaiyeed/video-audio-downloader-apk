import AsyncStorage from '@react-native-async-storage/async-storage';

export const CURRENT_RELEASE_TAG = process.env.EXPO_PUBLIC_RELEASE_TAG || 'dev';

const RELEASE_API_URL =
  'https://api.github.com/repos/TajwarSaiyeed/video-audio-downloader-apk/releases/latest';
const CHECK_THROTTLE_MS = 6 * 60 * 60 * 1000;

const UPDATE_CHECKED_AT_KEY = '@vidsave_update_checked_at';
const UPDATE_CACHED_KEY = '@vidsave_update_cached';
const UPDATE_DISMISSED_TAG_KEY = '@vidsave_update_dismissed_tag';
const UPDATE_NOTIFIED_TAG_KEY = '@vidsave_update_notified_tag';

export interface AppUpdateInfo {
  tagName: string;
  name: string;
  downloadUrl: string;
  releaseUrl: string;
  sizeBytes: number;
  publishedAt: string;
}

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  html_url?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

function parseCachedUpdate(raw: string | null): AppUpdateInfo | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AppUpdateInfo>;
    if (!parsed.tagName || !parsed.downloadUrl) return null;
    return {
      tagName: parsed.tagName,
      name: parsed.name || parsed.tagName,
      downloadUrl: parsed.downloadUrl,
      releaseUrl: parsed.releaseUrl || parsed.downloadUrl,
      sizeBytes: typeof parsed.sizeBytes === 'number' ? parsed.sizeBytes : 0,
      publishedAt: parsed.publishedAt || '',
    };
  } catch {
    return null;
  }
}

export async function checkLatestGitHubRelease(force = false): Promise<{
  update: AppUpdateInfo | null;
  latestTag: string | null;
}> {
  const dismissedTag = (await AsyncStorage.getItem(UPDATE_DISMISSED_TAG_KEY)) || '';

  if (!force) {
    const [lastCheckedRaw, cachedRaw] = await Promise.all([
      AsyncStorage.getItem(UPDATE_CHECKED_AT_KEY),
      AsyncStorage.getItem(UPDATE_CACHED_KEY),
    ]);
    const lastCheckedAt = Number(lastCheckedRaw || '0');
    const isFresh =
      Number.isFinite(lastCheckedAt) &&
      lastCheckedAt > 0 &&
      Date.now() - lastCheckedAt < CHECK_THROTTLE_MS;

    if (isFresh) {
      const cached = parseCachedUpdate(cachedRaw);
      const isAvailable =
        cached !== null &&
        CURRENT_RELEASE_TAG !== 'dev' &&
        cached.tagName !== CURRENT_RELEASE_TAG &&
        cached.tagName !== dismissedTag;
      return {
        update: isAvailable ? cached : null,
        latestTag: cached?.tagName ?? null,
      };
    }
  }

  const response = await fetch(RELEASE_API_URL, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!response.ok) {
    throw new Error(`GitHub release check failed (${response.status})`);
  }

  const data = (await response.json()) as GitHubReleaseResponse;
  const latestTag = (data.tag_name || '').trim();
  const releaseUrl = (data.html_url || '').trim();
  const apkAsset = data.assets?.find((asset) => asset.name?.toLowerCase() === 'vidsave.apk');
  const downloadUrl = (apkAsset?.browser_download_url || releaseUrl).trim();

  await AsyncStorage.setItem(UPDATE_CHECKED_AT_KEY, String(Date.now()));

  if (!latestTag || !downloadUrl) {
    await AsyncStorage.removeItem(UPDATE_CACHED_KEY);
    return { update: null, latestTag: latestTag || null };
  }

  const info: AppUpdateInfo = {
    tagName: latestTag,
    name: (data.name || latestTag).trim(),
    downloadUrl,
    releaseUrl: releaseUrl || downloadUrl,
    sizeBytes: typeof apkAsset?.size === 'number' ? apkAsset.size : 0,
    publishedAt: (data.published_at || '').trim(),
  };

  await AsyncStorage.setItem(UPDATE_CACHED_KEY, JSON.stringify(info));

  const isAvailable =
    CURRENT_RELEASE_TAG !== 'dev' &&
    latestTag !== CURRENT_RELEASE_TAG &&
    (force || latestTag !== dismissedTag);

  return {
    update: isAvailable ? info : null,
    latestTag,
  };
}

export async function dismissUpdateTag(tagName: string): Promise<void> {
  await AsyncStorage.setItem(UPDATE_DISMISSED_TAG_KEY, tagName);
}

export async function markUpdateNotified(tagName: string): Promise<boolean> {
  const prev = await AsyncStorage.getItem(UPDATE_NOTIFIED_TAG_KEY);
  if (prev === tagName) return false;
  await AsyncStorage.setItem(UPDATE_NOTIFIED_TAG_KEY, tagName);
  return true;
}
