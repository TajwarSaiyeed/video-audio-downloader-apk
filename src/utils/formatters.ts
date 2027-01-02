import type { MediaInfoResult, MediaPlatform, UrlAnalysis } from '@modules/ytdlp-bridge';
import type { DownloadPreset, DownloadPresetId, OfflineFormatOption } from '@/types/media';

const TRACKING_PARAMS = new Set([
  'si',
  'igsh',
  'igshid',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'feature',
  'pp',
  'ref_src',
  'ref_url',
  's',
  'is_from_webapp',
  'sender_device',
  'web_id',
]);

export const OFFLINE_PRESETS: ReadonlyArray<DownloadPreset> = [
  {
    id: 'video_360',
    mode: 'video',
    label: '360p Saver',
    shortLabel: '360p',
    subtitle: 'Smallest offline MP4 · data saver',
    maxHeight: 360,
    formatSelector:
      'bv*[height<=360][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=360][ext=mp4]+ba[ext=m4a]/bv*[height<=360]+ba/b[height<=360]/bv*+ba/b/ba',
    sortSpec: 'res:360,vcodec:h264,acodec:aac,ext:mp4:m4a',
    audioFormat: 'm4a',
    audioBitrate: '128K',
    approxBytesPerMin: 4_200_000,
  },
  {
    id: 'video_480',
    mode: 'video',
    label: '480p Compact',
    shortLabel: '480p',
    subtitle: 'Best size & clarity for phone screens',
    maxHeight: 480,
    formatSelector:
      'bv*[height<=480][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=480][ext=mp4]+ba[ext=m4a]/bv*[height<=480]+ba/b[height<=480]/bv*+ba/b/ba',
    sortSpec: 'res:480,vcodec:h264,acodec:aac,ext:mp4:m4a',
    audioFormat: 'm4a',
    audioBitrate: '128K',
    recommendedOffline: true,
    approxBytesPerMin: 7_500_000,
  },
  {
    id: 'video_720',
    mode: 'video',
    label: '720p HD',
    shortLabel: '720p',
    subtitle: 'Crisp HD H.264 MP4',
    maxHeight: 720,
    formatSelector:
      'bv*[height<=720][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=720][ext=mp4]+ba[ext=m4a]/bv*[height<=720]+ba/b[height<=720]/bv*+ba/b/ba',
    sortSpec: 'res:720,vcodec:h264,acodec:aac,ext:mp4:m4a',
    audioFormat: 'm4a',
    audioBitrate: '128K',
    approxBytesPerMin: 14_500_000,
  },
  {
    id: 'video_1080',
    mode: 'video',
    label: '1080p Full HD',
    shortLabel: '1080p',
    subtitle: 'Maximum clarity MP4',
    maxHeight: 1080,
    formatSelector:
      'bv*[height<=1080][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/bv*+ba/b/ba',
    sortSpec: 'res:1080,vcodec:h264,acodec:aac,ext:mp4:m4a',
    audioFormat: 'm4a',
    audioBitrate: '192K',
    approxBytesPerMin: 26_000_000,
  },
  {
    id: 'audio_mp3_128',
    mode: 'audio',
    label: 'MP3 Compact',
    shortLabel: 'MP3 128k',
    subtitle: 'Universal offline audio · ~1 MB/min',
    formatSelector: 'bestaudio[ext=m4a]/bestaudio/ba/b',
    sortSpec: 'abr,acodec:aac,ext:m4a',
    audioFormat: 'mp3',
    audioBitrate: '128K',
    recommendedOffline: true,
    approxBytesPerMin: 980_000,
  },
  {
    id: 'audio_m4a_128',
    mode: 'audio',
    label: 'M4A Native',
    shortLabel: 'M4A 128k',
    subtitle: 'Fastest extract · native AAC audio',
    formatSelector: 'bestaudio[ext=m4a]/bestaudio/ba/b',
    sortSpec: 'abr,acodec:aac,ext:m4a',
    audioFormat: 'm4a',
    audioBitrate: '128K',
    approxBytesPerMin: 960_000,
  },
  {
    id: 'audio_mp3_320',
    mode: 'audio',
    label: 'MP3 Studio',
    shortLabel: 'MP3 320k',
    subtitle: 'High-bitrate offline audio',
    formatSelector: 'bestaudio/ba/b',
    sortSpec: 'abr',
    audioFormat: 'mp3',
    audioBitrate: '320K',
    approxBytesPerMin: 2_400_000,
  },
];

export function getPresetById(id: DownloadPresetId): DownloadPreset {
  return OFFLINE_PRESETS.find((p) => p.id === id) ?? OFFLINE_PRESETS[1];
}

export function getPresetsByMode(mode: 'video' | 'audio'): DownloadPreset[] {
  return OFFLINE_PRESETS.filter((p) => p.mode === mode);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  const decimals = idx >= 2 ? 1 : 0;
  return `${value.toFixed(decimals)} ${units[idx]}`;
}

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00';
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`;
  }
  return `${mins}:${pad(secs)}`;
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds < 60) return `${Math.round(seconds)}s left`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return `${mins}m ${String(rem).padStart(2, '0')}s left`;
}

export function formatDateGroup(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfItem = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfItem) / 86_400_000);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

export function platformLabel(platform: MediaPlatform): string {
  switch (platform) {
    case 'youtube':
      return 'YouTube';
    case 'instagram':
      return 'Instagram';
    case 'tiktok':
      return 'TikTok';
    case 'facebook':
      return 'Facebook';
    case 'x':
      return 'X';
    case 'vimeo':
      return 'Vimeo';
    case 'reddit':
      return 'Reddit';
    case 'soundcloud':
      return 'SoundCloud';
    case 'pinterest':
      return 'Pinterest';
    default:
      return 'Web Media';
  }
}

function classifyHost(host: string): MediaPlatform {
  const h = host.replace(/^(www\.|m\.)/, '').toLowerCase();
  if (h === 'youtu.be' || h.endsWith('youtube.com') || h.endsWith('youtube-nocookie.com')) {
    return 'youtube';
  }
  if (h.endsWith('instagram.com') || h === 'instagr.am') return 'instagram';
  if (h.endsWith('tiktok.com')) return 'tiktok';
  if (h.endsWith('facebook.com') || h === 'fb.watch' || h === 'fb.com') return 'facebook';
  if (h === 'x.com' || h.endsWith('twitter.com') || h === 't.co') return 'x';
  if (h.endsWith('vimeo.com')) return 'vimeo';
  if (h.endsWith('reddit.com') || h === 'redd.it' || h === 'v.redd.it') return 'reddit';
  if (h.endsWith('soundcloud.com')) return 'soundcloud';
  if (h.endsWith('pinterest.com') || h === 'pin.it') return 'pinterest';
  return 'other';
}

export function analyzeUrlClient(raw: string, stripTrackers = true): UrlAnalysis {
  const tokens = raw.split(/\s+/);
  const candidate = tokens
    .map((t) => t.replace(/^["'([<,;]+|["')\]>,;.]+$/g, ''))
    .find((t) => t.startsWith('https://') || t.startsWith('http://'));

  if (!candidate) {
    return {
      valid: false,
      cleanedUrl: raw.trim(),
      platform: 'unknown',
      host: '',
      strippedParams: 0,
    };
  }

  try {
    const parsed = new URL(candidate);
    let stripped = 0;
    if (stripTrackers) {
      const toDelete: string[] = [];
      parsed.searchParams.forEach((_value, key) => {
        const lower = key.toLowerCase();
        if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) {
          toDelete.push(key);
        }
      });
      for (const key of toDelete) {
        parsed.searchParams.delete(key);
        stripped += 1;
      }
    }

    return {
      valid: true,
      cleanedUrl: parsed.toString(),
      platform: classifyHost(parsed.hostname),
      host: parsed.hostname.toLowerCase(),
      strippedParams: stripped,
    };
  } catch {
    return {
      valid: false,
      cleanedUrl: raw.trim(),
      platform: 'unknown',
      host: '',
      strippedParams: 0,
    };
  }
}

export function buildFormatOptionsFromInfo(info: MediaInfoResult): OfflineFormatOption[] {
  const durationMinutes = Math.max(0.25, (info.duration || 60) / 60);
  const audioFormats = info.formats.filter(
    (f) => f.vcodec === 'none' && f.acodec !== 'none' && f.filesize > 0
  );
  const baseAudioBytes =
    audioFormats.length > 0
      ? Math.min(...audioFormats.map((f) => f.filesize))
      : Math.round(durationMinutes * 980_000);

  return OFFLINE_PRESETS.map((preset) => {
    if (preset.mode === 'audio') {
      const bitrateFactor = preset.id === 'audio_mp3_320' ? 2.4 : 1;
      const estimatedBytes = Math.max(
        180_000,
        Math.round(
          audioFormats.length > 0 && preset.id !== 'audio_mp3_320'
            ? baseAudioBytes
            : durationMinutes * preset.approxBytesPerMin * (bitrateFactor === 1 ? 1 : 1)
        )
      );
      return {
        preset,
        estimatedBytes,
        estimatedLabel: `~${formatBytes(estimatedBytes)}`,
        available: true,
      };
    }

    const maxH = preset.maxHeight ?? 480;
    const matchingVideos = info.formats.filter(
      (f) => f.height > 0 && f.height <= maxH && f.vcodec !== 'none'
    );

    const bestMatch = matchingVideos.sort((a, b) => {
      const scoreA = a.height * 10 + (a.vcodec.startsWith('avc') ? 5 : 0);
      const scoreB = b.height * 10 + (b.vcodec.startsWith('avc') ? 5 : 0);
      return scoreB - scoreA;
    })[0];

    let estimatedBytes = Math.round(durationMinutes * preset.approxBytesPerMin);
    if (bestMatch) {
      if (bestMatch.filesize > 0) {
        const needsAudioMux = bestMatch.acodec === 'none';
        estimatedBytes = bestMatch.filesize + (needsAudioMux ? baseAudioBytes : 0);
      } else if (bestMatch.tbr > 0 && info.duration > 0) {
        estimatedBytes = Math.round(((bestMatch.tbr * 1000) / 8) * info.duration);
      }
    }

    return {
      preset,
      estimatedBytes,
      estimatedLabel: `~${formatBytes(estimatedBytes)}`,
      available: matchingVideos.length > 0 || info.formats.length === 0,
    };
  });
}
