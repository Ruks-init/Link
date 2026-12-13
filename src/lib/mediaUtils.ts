import type { MediaCategory } from './types.ts';

const VIDEO_EXTENSIONS = new Set([
  'mp4',
  'webm',
  'mov',
  'm4v',
  'mkv',
  'avi',
  'flv',
  'wmv',
  'ts',
  'm3u8',
  'ogv',
]);

const MOVIE_ONLY_EXTENSIONS = new Set(['mkv', 'avi']);

const MUSIC_EXTENSIONS = new Set([
  'mp3',
  'flac',
  'wav',
  'aac',
  'ogg',
  'm4a',
  'opus',
  'wma',
  'aiff',
  'alac',
]);

const FILE_EXTENSIONS = new Set([
  'pdf',
  'zip',
  'rar',
  '7z',
  'tar',
  'gz',
  'bz2',
  'xz',
  'dmg',
  'iso',
  'exe',
  'msi',
  'apk',
  'deb',
  'rpm',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'csv',
  'json',
  'txt',
  'epub',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'svg',
  'gif',
]);

const MIME_TO_EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-matroska': 'mkv',
  'video/x-msvideo': 'avi',
  'video/ogg': 'ogv',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/flac': 'flac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/webm': 'webm',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/x-tar': 'tar',
  'application/gzip': 'gz',
  'application/x-7z-compressed': '7z',
  'application/x-rar-compressed': 'rar',
  'application/octet-stream': 'bin',
  'application/json': 'json',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const MOVIE_HINT_PATTERN =
  /(?:1080p|2160p|4k|uhd|bluray|blu-ray|bdrip|hdrip|web-dl|webrip|dvdrip|movie|feature|film|cinema|trailer)/i;

const LARGE_MOVIE_THRESHOLD_BYTES = 150 * 1024 * 1024; // 150 MB

export function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    return trimmed;
  }
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?)/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[\r\n\0]/g, '')
    .replace(/[/\\?%*:|"<>]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .trim();

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return 'download';
  }
  return cleaned.slice(0, 180);
}

export function parseContentDispositionFilename(header: string | null | undefined): string | null {
  if (!header) return null;
  // Match RFC 5987 filename*=UTF-8''...
  const starMatch = /filename\*\s*=\s*(?:UTF-8''|utf-8'')?([^;\r\n]+)/i.exec(header);
  if (starMatch?.[1]) {
    try {
      return sanitizeFilename(decodeURIComponent(starMatch[1].replace(/^["']|["']$/g, '')));
    } catch {
      return sanitizeFilename(starMatch[1].replace(/^["']|["']$/g, ''));
    }
  }
  const regularMatch = /filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\r\n]+)/i.exec(header);
  const raw = regularMatch?.[1] ?? regularMatch?.[2];
  if (raw) {
    return sanitizeFilename(raw.trim());
  }
  return null;
}

export function extractExtension(filename: string, mimeType?: string | null): string {
  const cleanName = filename.split('?')[0].split('#')[0];
  const lastDot = cleanName.lastIndexOf('.');
  if (lastDot > 0 && lastDot < cleanName.length - 1) {
    const ext = cleanName.slice(lastDot + 1).toLowerCase();
    if (/^[a-z0-9]{1,8}$/.test(ext)) {
      return ext;
    }
  }
  if (mimeType) {
    const normalizedMime = mimeType.split(';')[0].trim().toLowerCase();
    if (MIME_TO_EXT[normalizedMime]) {
      return MIME_TO_EXT[normalizedMime];
    }
  }
  return 'bin';
}

export function inferFilename(
  urlStr: string,
  contentDisposition?: string | null,
  mimeType?: string | null
): string {
  const fromHeader = parseContentDispositionFilename(contentDisposition);
  if (fromHeader) {
    return fromHeader;
  }
  try {
    const parsed = new URL(urlStr);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const lastSegment = segments[segments.length - 1];
    if (lastSegment) {
      let decoded = lastSegment;
      try {
        decoded = decodeURIComponent(lastSegment);
      } catch {
        decoded = lastSegment;
      }
      const sanitized = sanitizeFilename(decoded);
      if (sanitized.includes('.')) {
        return sanitized;
      }
      const ext = extractExtension('', mimeType);
      return `${sanitized}.${ext}`;
    }
  } catch {
    // Fallback below
  }
  const ext = extractExtension('', mimeType);
  return `web-download.${ext}`;
}

export function classifyMediaCategory(
  mimeType: string | null | undefined,
  filename: string,
  contentLength?: number | null
): MediaCategory {
  const ext = extractExtension(filename, mimeType);
  const mime = (mimeType ?? '').split(';')[0].trim().toLowerCase();

  if (MUSIC_EXTENSIONS.has(ext) || mime.startsWith('audio/')) {
    return 'music';
  }

  if (VIDEO_EXTENSIONS.has(ext) || mime.startsWith('video/')) {
    if (
      MOVIE_ONLY_EXTENSIONS.has(ext) ||
      MOVIE_HINT_PATTERN.test(filename) ||
      (typeof contentLength === 'number' && contentLength >= LARGE_MOVIE_THRESHOLD_BYTES)
    ) {
      return 'movie';
    }
    return 'video';
  }

  if (FILE_EXTENSIONS.has(ext)) {
    return 'file';
  }

  return 'file';
}

export function supportsAudioExtraction(
  category: MediaCategory,
  extension: string,
  mimeType?: string | null
): boolean {
  if (category === 'video' || category === 'movie') return true;
  if (VIDEO_EXTENSIONS.has(extension)) return true;
  return Boolean(mimeType?.toLowerCase().startsWith('video/'));
}

export function isDownloadableFileExtension(ext: string): boolean {
  return VIDEO_EXTENSIONS.has(ext) || MUSIC_EXTENSIONS.has(ext) || FILE_EXTENSIONS.has(ext);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return 'Unknown size';
  }
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 B/s';
  return `${formatBytes(bytesPerSec)}/s`;
}

export function formatEta(remainingBytes: number, bytesPerSec: number): string {
  if (!Number.isFinite(remainingBytes) || !Number.isFinite(bytesPerSec) || bytesPerSec <= 0) {
    return '—';
  }
  const seconds = Math.ceil(remainingBytes / bytesPerSec);
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function parseBatchUrls(rawText: string): string[] {
  const tokens = rawText
    .split(/[\s,]+/)
    .map((token) => normalizeUrlInput(token))
    .filter((token) => isValidHttpUrl(token));
  return Array.from(new Set(tokens));
}

export function replaceExtension(filename: string, nextExt: string): string {
  const cleanExt = nextExt.replace(/^\./, '');
  const idx = filename.lastIndexOf('.');
  if (idx > 0) {
    return `${filename.slice(0, idx)}.${cleanExt}`;
  }
  return `${filename}.${cleanExt}`;
}
