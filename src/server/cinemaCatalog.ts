import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { CinemaEpisode, CinemaItem } from '../lib/types.ts';

const CINEMA_DIR = path.resolve('/tmp/fetchstream-cinema');

interface CinemaVisualSpec {
  sourceFilter: string;
  toneHz: number;
  durationSec: number;
}

const CATALOG_DATA: (CinemaItem & { visual: CinemaVisualSpec })[] = [
  {
    id: 'orbital-horizon',
    kind: 'movie',
    title: 'Orbital Horizon',
    genre: 'Sci-Fi',
    year: 2026,
    quality: '1080p HD',
    durationLabel: '1h 54m',
    synopsis:
      'A solo orbital surveyor stranded above a ringed gas giant decodes a repeating signal drifting from the upper cloud deck.',
    filename: 'orbital-horizon-1080p.mp4',
    episodes: [],
    visual: {
      sourceFilter: 'mandelbrot=size=1280x720:rate=24',
      toneHz: 261.63,
      durationSec: 6,
    },
  },
  {
    id: 'harbor-fog',
    kind: 'movie',
    title: 'Harbor Fog',
    genre: 'Noir Thriller',
    year: 2025,
    quality: '1080p HD',
    durationLabel: '1h 42m',
    synopsis:
      'When an automated cargo tug drifts into Pier 9 without a crew log, a dockside inspector follows the manifest through midnight fog.',
    filename: 'harbor-fog-1080p.mp4',
    episodes: [],
    visual: {
      sourceFilter: 'life=size=1280x720:rate=24:mold=10',
      toneHz: 196.0,
      durationSec: 6,
    },
  },
  {
    id: 'alpine-crossing',
    kind: 'movie',
    title: 'Alpine Crossing',
    genre: 'Documentary',
    year: 2026,
    quality: '4K Master',
    durationLabel: '1h 28m',
    synopsis:
      'High-altitude cinematographers track an entire winter traverse across the High Tauern ridge from first twilight to spring melt.',
    filename: 'alpine-crossing-feature.mp4',
    episodes: [],
    visual: {
      sourceFilter: 'testsrc2=size=1280x720:rate=24',
      toneHz: 329.63,
      durationSec: 6,
    },
  },
  {
    id: 'meridian-station',
    kind: 'series',
    title: 'Meridian Station',
    genre: 'Sci-Fi Mystery',
    year: 2026,
    quality: '1080p HD',
    durationLabel: '3 Episodes',
    synopsis:
      'Engineers stationed at an isolated desert radio observatory discover their nightly telemetry archive is receiving transmissions dated six hours ahead.',
    filename: 'meridian-station-s01e01.mp4',
    episodes: [
      {
        id: 's1e1',
        season: 1,
        episode: 1,
        title: 'The Quiet Array',
        durationLabel: '44m',
        filename: 'meridian-station-s01e01.mp4',
        synopsis: 'Dish 4 picks up an unscheduled carrier wave during a desert electrical storm.',
      },
      {
        id: 's1e2',
        season: 1,
        episode: 2,
        title: 'Drift Correction',
        durationLabel: '47m',
        filename: 'meridian-station-s01e02.mp4',
        synopsis: 'Clock synchronization fails across every rack as the timestamp offset widens.',
      },
      {
        id: 's1e3',
        season: 1,
        episode: 3,
        title: 'Open Window',
        durationLabel: '51m',
        filename: 'meridian-station-s01e03.mp4',
        synopsis: 'The night shift prepares a clean uplink test before dawn.',
      },
    ],
    visual: {
      sourceFilter: 'smptehdbars=size=1280x720:rate=24',
      toneHz: 293.66,
      durationSec: 5,
    },
  },
  {
    id: 'velvet-tempo',
    kind: 'series',
    title: 'Velvet Tempo',
    genre: 'Music Drama',
    year: 2025,
    quality: '1080p HD',
    durationLabel: '3 Episodes',
    synopsis:
      'Inside a 1970s analog mastering room, three session musicians race to rescue an unreleased reel-to-reel master before the studio closes.',
    filename: 'velvet-tempo-s01e01.mp4',
    episodes: [
      {
        id: 's1e1',
        season: 1,
        episode: 1,
        title: 'Reel One',
        durationLabel: '42m',
        filename: 'velvet-tempo-s01e01.mp4',
        synopsis: 'Baking an aging magnetic tape reel reveals an unlisted midnight B-side.',
      },
      {
        id: 's1e2',
        season: 1,
        episode: 2,
        title: 'Warm Bias',
        durationLabel: '45m',
        filename: 'velvet-tempo-s01e02.mp4',
        synopsis: 'Tracking down the original brass arranger across late-night jazz clubs.',
      },
      {
        id: 's1e3',
        season: 1,
        episode: 3,
        title: 'Final Cut',
        durationLabel: '49m',
        filename: 'velvet-tempo-s01e03.mp4',
        synopsis: 'One last live console mixdown before dawn.',
      },
    ],
    visual: {
      sourceFilter: 'rgbtestsrc=size=1280x720:rate=24',
      toneHz: 392.0,
      durationSec: 5,
    },
  },
  {
    id: 'clockwork-district',
    kind: 'series',
    title: 'Clockwork District',
    genre: 'Detective',
    year: 2026,
    quality: '1080p HD',
    durationLabel: '3 Episodes',
    synopsis:
      'An archivist and a night-beat detective reconstruct a string of impossible vault thefts hidden inside municipal clocktower blueprints.',
    filename: 'clockwork-district-s01e01.mp4',
    episodes: [
      {
        id: 's1e1',
        season: 1,
        episode: 1,
        title: 'Brass Escapement',
        durationLabel: '46m',
        filename: 'clockwork-district-s01e01.mp4',
        synopsis: 'A rain-soaked ledger surfaces near the old foundry square.',
      },
      {
        id: 's1e2',
        season: 1,
        episode: 2,
        title: 'Wet Cobblestones',
        durationLabel: '44m',
        filename: 'clockwork-district-s01e02.mp4',
        synopsis: 'Blueprints from 1912 point to a sealed drainage tunnel.',
      },
      {
        id: 's1e3',
        season: 1,
        episode: 3,
        title: 'Chime at Twelve',
        durationLabel: '52m',
        filename: 'clockwork-district-s01e03.mp4',
        synopsis: 'The belltower mechanism exposes the final accomplice.',
      },
    ],
    visual: {
      sourceFilter: 'testsrc=size=1280x720:rate=24',
      toneHz: 246.94,
      durationSec: 5,
    },
  },
];

const CATALOG_MAP = new Map(CATALOG_DATA.map((item) => [item.id, item]));

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { shell: false, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with ${code}: ${stderr.slice(-240)}`));
    });
  });
}

export function listCinemaCatalog(): CinemaItem[] {
  return CATALOG_DATA.map(({ visual: _visual, ...item }) => item);
}

export function getCinemaCatalogEntry(
  id: string,
  episodeId?: string
): { item: CinemaItem; episode: CinemaEpisode | null; filename: string; visual: CinemaVisualSpec } | null {
  const found = CATALOG_MAP.get(id);
  if (!found) return null;
  const { visual, ...item } = found;

  if (item.kind === 'series') {
    const episode =
      (episodeId ? item.episodes.find((ep) => ep.id === episodeId) : item.episodes[0]) ?? null;
    if (!episode) return null;
    return { item, episode, filename: episode.filename, visual };
  }

  return { item, episode: null, filename: item.filename, visual };
}

export async function ensureCinemaVideoFile(
  id: string,
  episodeId?: string
): Promise<{
  item: CinemaItem;
  episode: CinemaEpisode | null;
  filename: string;
  filePath: string;
  sizeBytes: number;
} | null> {
  const entry = getCinemaCatalogEntry(id, episodeId);
  if (!entry) return null;

  await fs.mkdir(CINEMA_DIR, { recursive: true });
  const targetPath = path.resolve(CINEMA_DIR, entry.filename);
  if (!targetPath.startsWith(CINEMA_DIR + path.sep)) {
    throw new Error('Invalid cinema media path');
  }

  try {
    const stat = await fs.stat(targetPath);
    if (stat.size > 0) {
      return {
        item: entry.item,
        episode: entry.episode,
        filename: entry.filename,
        filePath: targetPath,
        sizeBytes: stat.size,
      };
    }
  } catch {
    // Generate MP4 file below
  }

  const epOffset = entry.episode ? entry.episode.episode * 45 : 0;
  const freq = entry.visual.toneHz + epOffset;
  const duration = entry.visual.durationSec;

  await runFfmpeg([
    '-y',
    '-f',
    'lavfi',
    '-i',
    entry.visual.sourceFilter,
    '-f',
    'lavfi',
    '-i',
    `sine=frequency=${freq}:sample_rate=44100`,
    '-t',
    String(duration),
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

  const stat = await fs.stat(targetPath);
  return {
    item: entry.item,
    episode: entry.episode,
    filename: entry.filename,
    filePath: targetPath,
    sizeBytes: stat.size,
  };
}
