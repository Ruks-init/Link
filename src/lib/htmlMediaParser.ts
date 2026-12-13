import type { DiscoveredMediaLink } from './types.ts';
import {
  classifyMediaCategory,
  extractExtension,
  inferFilename,
  isDownloadableFileExtension,
  isValidHttpUrl,
  supportsAudioExtraction,
} from './mediaUtils.ts';

export interface ParsedHtmlMediaResult {
  pageTitle: string;
  previewImageUrl: string | null;
  links: DiscoveredMediaLink[];
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAttr(tag: string, attrName: string): string | null {
  const regex = new RegExp(
    `\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    'i'
  );
  const match = regex.exec(tag);
  const val = match?.[1] ?? match?.[2] ?? match?.[3];
  return val ? decodeHtmlEntities(val) : null;
}

function resolveSafeHttpUrl(rawHref: string | null, baseUrl: string): string | null {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  if (!trimmed || /^(javascript|data|mailto|tel|blob):/i.test(trimmed)) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, baseUrl).toString();
    return isValidHttpUrl(resolved) ? resolved : null;
  } catch {
    return null;
  }
}

export function extractMediaFromHtml(html: string, baseUrl: string): ParsedHtmlMediaResult {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const rawPageTitle = titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1]) : '';

  let ogTitle: string | null = null;
  let previewImageUrl: string | null = null;

  const seenUrls = new Set<string>();
  const links: DiscoveredMediaLink[] = [];

  const pushCandidate = (
    rawUrl: string | null,
    sourceKind: DiscoveredMediaLink['sourceKind'],
    hintTitle?: string | null,
    hintMime?: string | null
  ) => {
    const resolved = resolveSafeHttpUrl(rawUrl, baseUrl);
    if (!resolved || seenUrls.has(resolved)) return;

    const filename = inferFilename(resolved, null, hintMime);
    const extension = extractExtension(filename, hintMime);

    if (sourceKind === 'anchor' && !isDownloadableFileExtension(extension)) {
      return;
    }

    seenUrls.add(resolved);
    const category = classifyMediaCategory(hintMime ?? null, filename, null);

    links.push({
      id: `${sourceKind}-${links.length + 1}`,
      url: resolved,
      title: (hintTitle && hintTitle.trim()) || filename,
      filename,
      extension,
      mimeType: hintMime ?? null,
      category,
      sizeBytes: null,
      supportsAudioExtract: supportsAudioExtraction(category, extension, hintMime),
      sourceKind,
    });
  };

  // 1. Parse <meta> tags for OpenGraph / Twitter media
  const metaRegex = /<meta\b[^>]*>/gi;
  let metaMatch: RegExpExecArray | null;
  while ((metaMatch = metaRegex.exec(html)) !== null) {
    const tag = metaMatch[0];
    const prop = (extractAttr(tag, 'property') ?? extractAttr(tag, 'name') ?? '').toLowerCase();
    const content = extractAttr(tag, 'content');
    if (!content) continue;

    if (prop === 'og:title' && !ogTitle) {
      ogTitle = content;
    } else if ((prop === 'og:image' || prop === 'twitter:image') && !previewImageUrl) {
      previewImageUrl = resolveSafeHttpUrl(content, baseUrl);
    } else if (
      prop === 'og:video' ||
      prop === 'og:video:url' ||
      prop === 'og:video:secure_url' ||
      prop === 'twitter:player:stream'
    ) {
      pushCandidate(content, 'opengraph', ogTitle ?? rawPageTitle, 'video/mp4');
    } else if (prop === 'og:audio' || prop === 'og:audio:url' || prop === 'og:audio:secure_url') {
      pushCandidate(content, 'opengraph', ogTitle ?? rawPageTitle, 'audio/mpeg');
    }
  }

  // 2. Parse <video> and <audio> tags + inner <source> tags
  const mediaElementRegex = /<(video|audio)\b([^>]*)>([\s\S]*?)<\/\1>|<(video|audio)\b([^>]*)\/?>/gi;
  let mediaMatch: RegExpExecArray | null;
  while ((mediaMatch = mediaElementRegex.exec(html)) !== null) {
    const tagName = (mediaMatch[1] ?? mediaMatch[4] ?? '').toLowerCase();
    const attrs = mediaMatch[2] ?? mediaMatch[5] ?? '';
    const inner = mediaMatch[3] ?? '';
    const sourceKind = tagName === 'video' ? 'video-tag' : 'audio-tag';
    const defaultMime = tagName === 'video' ? 'video/mp4' : 'audio/mpeg';

    const directSrc = extractAttr(`<${tagName} ${attrs}>`, 'src');
    const titleAttr = extractAttr(`<${tagName} ${attrs}>`, 'title');
    if (directSrc) {
      pushCandidate(directSrc, sourceKind, titleAttr ?? ogTitle ?? rawPageTitle, defaultMime);
    }

    const sourceRegex = /<source\b[^>]*>/gi;
    let sourceMatch: RegExpExecArray | null;
    while ((sourceMatch = sourceRegex.exec(inner)) !== null) {
      const src = extractAttr(sourceMatch[0], 'src');
      const type = extractAttr(sourceMatch[0], 'type');
      pushCandidate(src, sourceKind, titleAttr ?? ogTitle ?? rawPageTitle, type ?? defaultMime);
    }
  }

  // 3. Parse standalone <source> tags not caught inside matched block
  const standaloneSourceRegex = /<source\b[^>]*>/gi;
  let standaloneMatch: RegExpExecArray | null;
  while ((standaloneMatch = standaloneSourceRegex.exec(html)) !== null) {
    const src = extractAttr(standaloneMatch[0], 'src');
    const type = extractAttr(standaloneMatch[0], 'type');
    if (src) {
      const kind = type?.startsWith('audio/') ? 'audio-tag' : 'video-tag';
      pushCandidate(src, kind, ogTitle ?? rawPageTitle, type);
    }
  }

  // 4. Parse <a href="..."> links pointing directly to downloadable media/files
  const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let anchorMatch: RegExpExecArray | null;
  while ((anchorMatch = anchorRegex.exec(html)) !== null) {
    const attrs = anchorMatch[1] ?? '';
    const innerText = decodeHtmlEntities((anchorMatch[2] ?? '').replace(/<[^>]+>/g, ''));
    const href = extractAttr(`<a ${attrs}>`, 'href');
    const titleAttr = extractAttr(`<a ${attrs}>`, 'title') ?? extractAttr(`<a ${attrs}>`, 'download');
    const label = innerText && innerText.length <= 120 ? innerText : titleAttr;
    pushCandidate(href, 'anchor', label);
  }

  return {
    pageTitle: ogTitle || rawPageTitle || new URL(baseUrl).hostname,
    previewImageUrl,
    links: links.slice(0, 40),
  };
}
