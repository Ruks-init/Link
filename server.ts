import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createServer as createViteServer } from 'vite';
import { extractMediaFromHtml } from './src/lib/htmlMediaParser.ts';
import {
  classifyMediaCategory,
  extractExtension,
  inferFilename,
  normalizeUrlInput,
  replaceExtension,
  sanitizeFilename,
  supportsAudioExtraction,
} from './src/lib/mediaUtils.ts';
import type { DiscoveredMediaLink, InspectResponse } from './src/lib/types.ts';
import { transcodeStreamToMp3, webStreamToNodeReadable } from './src/server/audioExtractor.ts';
import {
  getSampleFile,
  inspectSamplePreset,
  SAMPLE_PRESETS,
} from './src/server/sampleGenerator.ts';
import {
  ensureCinemaVideoFile,
  listCinemaCatalog,
} from './src/server/cinemaCatalog.ts';
import { safeFetchWithRedirects } from './src/server/urlSecurity.ts';

const PORT = Number(process.env.PORT || 3000);
const MAX_HTML_INSPECT_BYTES = 2 * 1024 * 1024; // 2 MB

async function readTextLimited(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(chunks.reduce((acc, c) => acc + c.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

async function probeLinkSize(url: string): Promise<{ sizeBytes: number | null; mimeType: string | null }> {
  try {
    const { response } = await safeFetchWithRedirects(url, {
      method: 'HEAD',
      signal: AbortSignal.timeout(4500),
    });
    await response.body?.cancel().catch(() => {});
    if (!response.ok) return { sizeBytes: null, mimeType: null };
    const lenHeader = response.headers.get('content-length');
    const sizeBytes = lenHeader && /^\d+$/.test(lenHeader) ? Number(lenHeader) : null;
    const mimeType = response.headers.get('content-type');
    return { sizeBytes, mimeType };
  } catch {
    return { sizeBytes: null, mimeType: null };
  }
}

async function serveFileWithRange(
  req: express.Request,
  res: express.Response,
  filePath: string,
  sizeBytes: number,
  mimeType: string
) {
  const rangeHeader = req.headers.range;
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', mimeType);

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), sizeBytes - 1) : sizeBytes - 1;
      if (start >= sizeBytes || start > end || Number.isNaN(start) || Number.isNaN(end)) {
        res.status(416).setHeader('Content-Range', `bytes */${sizeBytes}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${sizeBytes}`);
      res.setHeader('Content-Length', String(end - start + 1));
      await pipeline(fs.createReadStream(filePath, { start, end }), res).catch(() => {});
      return;
    }
  }

  res.setHeader('Content-Length', String(sizeBytes));
  await pipeline(fs.createReadStream(filePath), res).catch(() => {});
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/samples', (_req, res) => {
    res.json({ samples: SAMPLE_PRESETS });
  });

  app.post('/api/samples/:id/inspect', async (req, res) => {
    try {
      const inspection = await inspectSamplePreset(req.params.id);
      if (!inspection) {
        return res.status(404).json({ error: 'Sample preset not found.' });
      }
      return res.json(inspection);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not prepare sample link.';
      return res.status(500).json({ error: message });
    }
  });

  app.get('/api/samples/:id/download', async (req, res) => {
    const controller = new AbortController();
    req.on('close', () => controller.abort());

    try {
      const sample = await getSampleFile(req.params.id);
      if (!sample) {
        return res.status(404).json({ error: 'Sample preset not found.' });
      }
      const convert = req.query.convert === 'mp3';
      const baseName = sanitizeFilename(
        typeof req.query.filename === 'string' && req.query.filename.trim()
          ? req.query.filename
          : sample.preset.filename
      );

      if (convert && (sample.preset.category === 'video' || sample.preset.category === 'movie')) {
        const mp3Name = replaceExtension(baseName, 'mp3');
        await transcodeStreamToMp3(sample.filePath, mp3Name, res, controller.signal);
        return;
      }

      res.setHeader('Content-Type', sample.preset.mimeType);
      res.setHeader('Content-Length', String(sample.sizeBytes));
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}"`);
      res.setHeader('Accept-Ranges', 'bytes');

      await pipeline(fs.createReadStream(sample.filePath), res);
    } catch (err) {
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Sample download failed.';
        res.status(500).json({ error: message });
      }
    }
  });

  app.get('/api/samples/:id/stream', async (req, res) => {
    try {
      const sample = await getSampleFile(req.params.id);
      if (!sample) {
        return res.status(404).json({ error: 'Sample preset not found.' });
      }
      await serveFileWithRange(req, res, sample.filePath, sample.sizeBytes, sample.preset.mimeType);
    } catch (err) {
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Stream failed.';
        res.status(500).json({ error: message });
      }
    }
  });

  app.get('/api/catalog', (_req, res) => {
    res.json({ items: listCinemaCatalog() });
  });

  app.get('/api/catalog/:id/stream', async (req, res) => {
    try {
      const episodeId = typeof req.query.episode === 'string' ? req.query.episode : undefined;
      const entry = await ensureCinemaVideoFile(req.params.id, episodeId);
      if (!entry) {
        return res.status(404).json({ error: 'Title or episode not found.' });
      }
      await serveFileWithRange(req, res, entry.filePath, entry.sizeBytes, 'video/mp4');
    } catch (err) {
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Video stream failed.';
        res.status(500).json({ error: message });
      }
    }
  });

  app.get('/api/catalog/:id/download', async (req, res) => {
    const controller = new AbortController();
    req.on('close', () => controller.abort());

    try {
      const episodeId = typeof req.query.episode === 'string' ? req.query.episode : undefined;
      const entry = await ensureCinemaVideoFile(req.params.id, episodeId);
      if (!entry) {
        return res.status(404).json({ error: 'Title or episode not found.' });
      }

      const convert = req.query.convert === 'mp3';
      const baseName = sanitizeFilename(
        typeof req.query.filename === 'string' && req.query.filename.trim()
          ? req.query.filename
          : entry.filename
      );

      if (convert) {
        const mp3Name = replaceExtension(baseName, 'mp3');
        await transcodeStreamToMp3(entry.filePath, mp3Name, res, controller.signal);
        return;
      }

      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Length', String(entry.sizeBytes));
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}"`);
      res.setHeader('Accept-Ranges', 'bytes');
      await pipeline(fs.createReadStream(entry.filePath), res);
    } catch (err) {
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Catalog download failed.';
        res.status(500).json({ error: message });
      }
    }
  });

  app.get('/api/stream', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? normalizeUrlInput(req.query.url) : '';
    if (!rawUrl) {
      return res.status(400).json({ error: 'Missing stream URL.' });
    }

    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const headers: Record<string, string> = {};
      if (typeof req.headers.range === 'string') {
        headers.Range = req.headers.range;
      }

      const { response } = await safeFetchWithRedirects(rawUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        await response.body?.cancel().catch(() => {});
        return res
          .status(400)
          .json({ error: `Remote stream returned HTTP ${response.status}.` });
      }

      res.status(response.status);
      const contentType = response.headers.get('content-type') ?? 'video/mp4';
      res.setHeader('Content-Type', contentType);
      const contentLength = response.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = response.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const acceptRanges = response.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

      const nodeStream = webStreamToNodeReadable(response.body);
      await pipeline(nodeStream, res);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Stream playback failed.';
        res.status(400).json({ error: message });
      } else {
        res.end();
      }
    }
  });

  app.post('/api/inspect', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? normalizeUrlInput(req.body.url) : '';
    if (!rawUrl) {
      return res.status(400).json({ error: 'Please paste a web URL to inspect.' });
    }

    try {
      let response: Response;
      let finalUrl: string;
      let usedGet = false;

      try {
        const headResult = await safeFetchWithRedirects(rawUrl, {
          method: 'HEAD',
          signal: AbortSignal.timeout(12000),
        });
        response = headResult.response;
        finalUrl = headResult.finalUrl;

        // Many media servers return 405/403/501 for HEAD or omit Content-Type; fallback to ranged GET
        if (response.status === 405 || response.status === 501 || response.status === 403) {
          await response.body?.cancel().catch(() => {});
          const getResult = await safeFetchWithRedirects(rawUrl, {
            method: 'GET',
            headers: { Range: 'bytes=0-65535' },
            signal: AbortSignal.timeout(15000),
          });
          response = getResult.response;
          finalUrl = getResult.finalUrl;
          usedGet = true;
        }
      } catch (headErr) {
        // Retry once with GET if HEAD failed cleanly on transport/server quirk
        if (headErr instanceof Error && /address|private|local|valid|http|credentials/i.test(headErr.message)) {
          throw headErr;
        }
        const getResult = await safeFetchWithRedirects(rawUrl, {
          method: 'GET',
          signal: AbortSignal.timeout(15000),
        });
        response = getResult.response;
        finalUrl = getResult.finalUrl;
        usedGet = true;
      }

      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        return res
          .status(400)
          .json({ error: `Remote server responded with HTTP ${response.status}.` });
      }

      const contentTypeHeader = response.headers.get('content-type');
      const normalizedMime = contentTypeHeader?.split(';')[0].trim().toLowerCase() ?? '';
      const isHtml = normalizedMime === 'text/html' || normalizedMime === 'application/xhtml+xml';

      if (isHtml) {
        let htmlText = '';
        if (usedGet) {
          htmlText = await readTextLimited(response, MAX_HTML_INSPECT_BYTES);
        } else {
          await response.body?.cancel().catch(() => {});
          const pageFetch = await safeFetchWithRedirects(finalUrl, {
            method: 'GET',
            signal: AbortSignal.timeout(15000),
          });
          if (!pageFetch.response.ok) {
            await pageFetch.response.body?.cancel().catch(() => {});
            return res.status(400).json({
              error: `Could not read webpage (HTTP ${pageFetch.response.status}).`,
            });
          }
          finalUrl = pageFetch.finalUrl;
          htmlText = await readTextLimited(pageFetch.response, MAX_HTML_INSPECT_BYTES);
        }

        const parsed = extractMediaFromHtml(htmlText, finalUrl);
        if (parsed.links.length === 0) {
          return res.status(404).json({
            error:
              'No direct video, audio, or file download links were found on that webpage. Try pasting a direct media URL (e.g. .mp4, .mp3, .zip, .pdf).',
          });
        }

        // Probe size/mime for top 5 links in parallel with a short timeout
        const enrichedLinks = await Promise.all(
          parsed.links.map(async (link, idx) => {
            if (idx >= 5) return link;
            const probe = await probeLinkSize(link.url);
            const mimeType = probe.mimeType ?? link.mimeType;
            const sizeBytes = probe.sizeBytes ?? link.sizeBytes;
            const category = classifyMediaCategory(mimeType, link.filename, sizeBytes);
            return {
              ...link,
              mimeType,
              sizeBytes,
              category,
              supportsAudioExtract: supportsAudioExtraction(category, link.extension, mimeType),
            };
          })
        );

        const payload: InspectResponse = {
          kind: 'webpage',
          inputUrl: rawUrl,
          resolvedUrl: finalUrl,
          host: new URL(finalUrl).hostname,
          pageTitle: parsed.pageTitle,
          previewImageUrl: parsed.previewImageUrl,
          primaryItem: enrichedLinks[0] ?? null,
          discoveredItems: enrichedLinks,
        };
        return res.json(payload);
      }

      // Direct file/media URL
      await response.body?.cancel().catch(() => {});
      const contentDisposition = response.headers.get('content-disposition');
      const contentRange = response.headers.get('content-range');
      const contentLengthHeader = response.headers.get('content-length');

      let sizeBytes: number | null = null;
      if (contentRange) {
        const totalMatch = /\/(\d+)$/.exec(contentRange);
        if (totalMatch?.[1]) {
          sizeBytes = Number(totalMatch[1]);
        }
      }
      if (sizeBytes === null && contentLengthHeader && /^\d+$/.test(contentLengthHeader)) {
        sizeBytes = Number(contentLengthHeader);
      }

      const filename = inferFilename(finalUrl, contentDisposition, normalizedMime);
      const extension = extractExtension(filename, normalizedMime);
      const category = classifyMediaCategory(normalizedMime, filename, sizeBytes);
      const host = new URL(finalUrl).hostname;

      const directItem: DiscoveredMediaLink = {
        id: 'direct-1',
        url: finalUrl,
        title: filename,
        filename,
        extension,
        mimeType: normalizedMime || null,
        category,
        sizeBytes,
        supportsAudioExtract: supportsAudioExtraction(category, extension, normalizedMime),
        sourceKind: 'direct',
      };

      const payload: InspectResponse = {
        kind: 'direct',
        inputUrl: rawUrl,
        resolvedUrl: finalUrl,
        host,
        pageTitle: filename,
        previewImageUrl: null,
        primaryItem: directItem,
        discoveredItems: [directItem],
      };
      return res.json(payload);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to inspect this web link.';
      return res.status(400).json({ error: message });
    }
  });

  app.get('/api/download', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? normalizeUrlInput(req.query.url) : '';
    if (!rawUrl) {
      return res.status(400).json({ error: 'Missing download URL.' });
    }

    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    try {
      const { response, finalUrl } = await safeFetchWithRedirects(rawUrl, {
        method: 'GET',
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        await response.body?.cancel().catch(() => {});
        return res
          .status(400)
          .json({ error: `Remote server returned HTTP ${response.status}.` });
      }

      const contentType = response.headers.get('content-type') ?? 'application/octet-stream';
      const contentDisposition = response.headers.get('content-disposition');
      const requestedFilename =
        typeof req.query.filename === 'string' && req.query.filename.trim()
          ? sanitizeFilename(req.query.filename)
          : inferFilename(finalUrl, contentDisposition, contentType);

      const convertToMp3 = req.query.convert === 'mp3';
      if (convertToMp3) {
        const mp3Filename = replaceExtension(requestedFilename, 'mp3');
        const readable = webStreamToNodeReadable(response.body);
        await transcodeStreamToMp3(readable, mp3Filename, res, controller.signal);
        return;
      }

      const contentLength = response.headers.get('content-length');
      res.setHeader('Content-Type', contentType);
      if (contentLength && /^\d+$/.test(contentLength)) {
        res.setHeader('Content-Length', contentLength);
      }
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${requestedFilename.replace(/"/g, '_')}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const nodeStream = webStreamToNodeReadable(response.body);
      await pipeline(nodeStream, res);
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Direct download failed.';
        res.status(400).json({ error: message });
      } else {
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FetchStream server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
