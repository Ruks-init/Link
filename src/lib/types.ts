export type MediaCategory = 'video' | 'movie' | 'music' | 'file';

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface DiscoveredMediaLink {
  id: string;
  url: string;
  title: string;
  filename: string;
  extension: string;
  mimeType: string | null;
  category: MediaCategory;
  sizeBytes: number | null;
  supportsAudioExtract: boolean;
  sourceKind: 'direct' | 'opengraph' | 'video-tag' | 'audio-tag' | 'anchor';
}

export interface InspectResponse {
  kind: 'direct' | 'webpage';
  inputUrl: string;
  resolvedUrl: string;
  host: string;
  pageTitle: string;
  previewImageUrl: string | null;
  primaryItem: DiscoveredMediaLink | null;
  discoveredItems: DiscoveredMediaLink[];
  sampleId?: string;
}

export interface DownloadTask {
  id: string;
  url: string;
  sampleId?: string;
  catalogId?: string;
  episodeId?: string;
  title: string;
  filename: string;
  extension: string;
  category: MediaCategory;
  mimeType: string | null;
  totalBytes: number | null;
  downloadedBytes: number;
  speedBytesPerSec: number;
  status: DownloadStatus;
  convertToMp3: boolean;
  errorMessage?: string;
  host: string;
  addedAt: number;
  completedAt?: number;
}

export interface SamplePreset {
  id: string;
  label: string;
  title: string;
  filename: string;
  extension: string;
  category: MediaCategory;
  mimeType: string;
  description: string;
  displayUrl: string;
}

export type CinemaKind = 'movie' | 'series';

export interface CinemaEpisode {
  id: string;
  season: number;
  episode: number;
  title: string;
  durationLabel: string;
  filename: string;
  synopsis: string;
}

export interface CinemaItem {
  id: string;
  kind: CinemaKind;
  title: string;
  genre: string;
  year: number;
  quality: string;
  durationLabel: string;
  synopsis: string;
  filename: string;
  episodes: CinemaEpisode[];
}
