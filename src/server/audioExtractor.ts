import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { Response as ExpressResponse } from 'express';

const TRANSCODE_DIR = path.resolve('/tmp/fetchstream-transcode');

export async function transcodeStreamToMp3(
  input: NodeJS.ReadableStream | string,
  outputFilename: string,
  res: ExpressResponse,
  signal?: AbortSignal
): Promise<void> {
  await fs.mkdir(TRANSCODE_DIR, { recursive: true });
  const tempId = crypto.randomUUID();
  const tempMp3Path = path.resolve(TRANSCODE_DIR, `${tempId}.mp3`);
  if (!tempMp3Path.startsWith(TRANSCODE_DIR + path.sep)) {
    throw new Error('Invalid transcode path');
  }

  const cleanup = async () => {
    await fs.unlink(tempMp3Path).catch(() => {});
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const inputArg = typeof input === 'string' ? input : 'pipe:0';
      const args = [
        '-y',
        '-i',
        inputArg,
        '-vn',
        '-acodec',
        'libmp3lame',
        '-ab',
        '192k',
        '-f',
        'mp3',
        tempMp3Path,
      ];

      const child = spawn('ffmpeg', args, {
        shell: false,
        stdio: [typeof input === 'string' ? 'ignore' : 'pipe', 'ignore', 'pipe'],
      });

      let stderr = '';
      child.stderr?.on('data', (chunk) => {
        stderr += String(chunk);
      });

      const onAbort = () => {
        child.kill('SIGTERM');
        reject(new Error('Download cancelled'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      if (typeof input !== 'string' && child.stdin) {
        input.on('error', (err) => {
          child.kill('SIGTERM');
          reject(err);
        });
        child.stdin.on('error', () => {});
        input.pipe(child.stdin);
      }

      child.on('error', (err) => {
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      });

      child.on('close', (code) => {
        signal?.removeEventListener('abort', onAbort);
        if (code === 0) resolve();
        else reject(new Error(`Audio extraction failed: ${stderr.slice(-240)}`));
      });
    });

    const stat = await fs.stat(tempMp3Path);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${outputFilename.replace(/"/g, '_')}"`
    );

    const fileHandle = await fs.open(tempMp3Path, 'r');
    const stream = fileHandle.createReadStream();
    await new Promise<void>((resolve, reject) => {
      stream.on('error', reject);
      res.on('close', () => {
        stream.destroy();
        resolve();
      });
      stream.on('end', resolve);
      stream.pipe(res);
    });
  } finally {
    await cleanup();
  }
}

export function webStreamToNodeReadable(body: ReadableStream<Uint8Array>): NodeJS.ReadableStream {
  return Readable.fromWeb(body as Parameters<typeof Readable.fromWeb>[0]);
}
