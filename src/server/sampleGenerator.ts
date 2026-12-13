import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { InspectResponse, SamplePreset } from '../lib/types.ts';

const SAMPLES_DIR = path.resolve('/tmp/fetchstream-samples');

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: 'ocean-reel',
    label: 'Sample Video (MP4)',
    title: 'Ocean Horizon Studio Reel',
    filename: 'ocean-horizon-reel.mp4',
    extension: 'mp4',
    category: 'video',
    mimeType: 'video/mp4',
    description: '1080p HD test clip with stereo audio track (supports MP3 extraction)',
    displayUrl: 'sample://ocean-horizon-reel.mp4',
  },
  {
    id: 'midnight-cinema',
    label: 'Sample Movie (MP4)',
    title: 'Midnight Cinema 4K Feature Preview',
    filename: 'midnight-cinema-1080p-feature.mp4',
    extension: 'mp4',
    category: 'movie',
    mimeType: 'video/mp4',
    description: 'Widescreen cinema master preview with ambient score',
    displayUrl: 'sample://midnight-cinema-1080p-feature.mp4',
  },
  {
    id: 'ambient-pulse',
    label: 'Sample Music (MP3)',
    title: 'Ambient Pulse — Studio Master',
    filename: 'ambient-pulse-master.mp3',
    extension: 'mp3',
    category: 'music',
    mimeType: 'audio/mpeg',
    description: '320 kbps harmonic synth audio track',
    displayUrl: 'sample://ambient-pulse-master.mp3',
  },
  {
    id: 'media-kit',
    label: 'Sample Archive (ZIP)',
    title: 'Creator Media Kit & Manifest',
    filename: 'creator-media-kit.zip',
    extension: 'zip',
    category: 'file',
    mimeType: 'application/zip',
    description: 'Compressed archive bundle containing release notes and JSON manifest',
    displayUrl: 'sample://creator-media-kit.zip',
  },
];

const PRESET_MAP = new Map(SAMPLE_PRESETS.map((preset) => [preset.id, preset]));

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { shell: false, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(-300)}`));
    });
  });
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoredZip(entries: { name: string; data: Buffer }[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, entry.data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + size;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

async function ensureSampleFile(preset: SamplePreset): Promise<string> {
  await fs.mkdir(SAMPLES_DIR, { recursive: true });
  const targetPath = path.resolve(SAMPLES_DIR, preset.filename);
  if (!targetPath.startsWith(SAMPLES_DIR + path.sep)) {
    throw new Error('Invalid sample path');
  }

  try {
    const stat = await fs.stat(targetPath);
    if (stat.size > 0) {
      return targetPath;
    }
  } catch {
    // Generate file below
  }

  if (preset.id === 'ocean-reel') {
    await runFfmpeg([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=1280x720:rate=30:duration=4',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=44100:duration=4',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      targetPath,
    ]);
  } else if (preset.id === 'midnight-cinema') {
    await runFfmpeg([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'smptehdbars=size=1280x720:rate=24:duration=5',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=220:sample_rate=44100:duration=5',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      targetPath,
    ]);
  } else if (preset.id === 'ambient-pulse') {
    await runFfmpeg([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=329.63:sample_rate=44100:duration=5',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '320k',
      targetPath,
    ]);
  } else if (preset.id === 'media-kit') {
    const zipBuffer = buildStoredZip([
      {
        name: 'README.txt',
        data: Buffer.from(
          'FetchStream Sample Creator Media Kit\nIncludes verified manifest and release assets.\n',
          'utf8'
        ),
      },
      {
        name: 'manifest.json',
        data: Buffer.from(
          JSON.stringify(
            {
              package: 'creator-media-kit',
              version: '1.0.0',
              assets: ['cover-art.png', 'press-notes.txt', 'audio-stem.wav'],
            },
            null,
            2
          ),
          'utf8'
        ),
      },
    ]);
    await fs.writeFile(targetPath, zipBuffer);
  }

  return targetPath;
}

export function getSamplePreset(id: string): SamplePreset | null {
  return PRESET_MAP.get(id) ?? null;
}

export async function getSampleFile(id: string): Promise<{ preset: SamplePreset; filePath: string; sizeBytes: number } | null> {
  const preset = getSamplePreset(id);
  if (!preset) return null;
  const filePath = await ensureSampleFile(preset);
  const stat = await fs.stat(filePath);
  return { preset, filePath, sizeBytes: stat.size };
}

export async function inspectSamplePreset(id: string): Promise<InspectResponse | null> {
  const info = await getSampleFile(id);
  if (!info) return null;
  const { preset, sizeBytes } = info;
  const supportsExtract = preset.category === 'video' || preset.category === 'movie';

  const primaryItem = {
    id: `sample-${preset.id}`,
    url: preset.displayUrl,
    title: preset.title,
    filename: preset.filename,
    extension: preset.extension,
    mimeType: preset.mimeType,
    category: preset.category,
    sizeBytes,
    supportsAudioExtract: supportsExtract,
    sourceKind: 'direct' as const,
  };

  return {
    kind: 'direct',
    inputUrl: preset.displayUrl,
    resolvedUrl: preset.displayUrl,
    host: 'Built-in Sample Studio',
    pageTitle: preset.title,
    previewImageUrl: null,
    primaryItem,
    discoveredItems: [primaryItem],
    sampleId: preset.id,
  };
}
