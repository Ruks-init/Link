import { useEffect, useState } from 'react';
import { Download, ListPlus, Music, Play, X } from 'lucide-react';
import type { CinemaItem, DiscoveredMediaLink } from '../lib/types.ts';

export type WatchTarget =
  | {
      source: 'catalog';
      item: CinemaItem;
      episodeId?: string;
    }
  | {
      source: 'link';
      link: DiscoveredMediaLink;
      sampleId?: string;
      host: string;
    };

interface CinemaPlayerModalProps {
  target: WatchTarget | null;
  onClose: () => void;
  onDownloadCatalog: (item: CinemaItem, episodeId?: string, convertToMp3?: boolean) => void;
  onQueueSeriesAll: (item: CinemaItem) => void;
  onDownloadLink: (link: DiscoveredMediaLink, sampleId?: string, convertToMp3?: boolean) => void;
}

export function CinemaPlayerModal({
  target,
  onClose,
  onDownloadCatalog,
  onQueueSeriesAll,
  onDownloadLink,
}: CinemaPlayerModalProps) {
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!target) {
      setSelectedEpisodeId(undefined);
      return;
    }
    if (target.source === 'catalog') {
      setSelectedEpisodeId(
        target.episodeId ?? target.item.episodes[0]?.id ?? undefined
      );
    } else {
      setSelectedEpisodeId(undefined);
    }
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  let streamUrl = '';
  let heading = '';
  let metaLine = '';
  let synopsis = '';
  let currentFilename = '';

  if (target.source === 'catalog') {
    const { item } = target;
    const activeEpisode =
      item.kind === 'series'
        ? item.episodes.find((ep) => ep.id === selectedEpisodeId) ?? item.episodes[0]
        : null;

    const epParam = activeEpisode
      ? `?episode=${encodeURIComponent(activeEpisode.id)}`
      : '';
    streamUrl = `/api/catalog/${encodeURIComponent(item.id)}/stream${epParam}`;
    heading = activeEpisode
      ? `${item.title} — S${activeEpisode.season} E${activeEpisode.episode}: ${activeEpisode.title}`
      : item.title;
    metaLine = activeEpisode
      ? `Series · ${item.genre} · ${item.quality} · ${activeEpisode.durationLabel}`
      : `Movie · ${item.genre} · ${item.year} · ${item.quality} · ${item.durationLabel}`;
    synopsis = activeEpisode ? activeEpisode.synopsis : item.synopsis;
    currentFilename = activeEpisode ? activeEpisode.filename : item.filename;
  } else {
    const { link, sampleId, host } = target;
    streamUrl = sampleId
      ? `/api/samples/${encodeURIComponent(sampleId)}/stream`
      : `/api/stream?url=${encodeURIComponent(link.url)}`;
    heading = link.title;
    metaLine = `${link.extension.toUpperCase()} · ${host}`;
    synopsis = 'Streaming directly through FetchStream media proxy.';
    currentFilename = link.filename;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cinema-player-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 overflow-y-auto"
    >
      <div className="my-auto w-full max-w-4xl overflow-hidden rounded-xl border border-slate-800 bg-slate-950 text-slate-100 shadow-2xl">
        {/* Player Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-3.5">
          <div className="min-w-0">
            <h2
              id="cinema-player-title"
              className="truncate text-base font-semibold text-white sm:text-lg"
            >
              {heading}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">{metaLine}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video player"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Video Viewport */}
        <div className="flex max-h-[52vh] w-full items-center justify-center bg-black">
          <video
            key={streamUrl}
            src={streamUrl}
            controls
            autoPlay
            playsInline
            preload="metadata"
            data-testid="cinema-video-player"
            className="max-h-[52vh] w-full object-contain"
          />
        </div>

        {/* Synopsis & Download Actions */}
        <div className="flex flex-col gap-4 border-t border-slate-800 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl text-xs leading-relaxed text-slate-300">
            {synopsis}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {target.source === 'catalog' ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onDownloadCatalog(target.item, selectedEpisodeId, true)
                  }
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Music className="h-3.5 w-3.5" aria-hidden="true" />
                  Extract MP3
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onDownloadCatalog(target.item, selectedEpisodeId, false)
                  }
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download ({currentFilename})
                </button>
              </>
            ) : (
              <>
                {target.link.supportsAudioExtract && (
                  <button
                    type="button"
                    onClick={() =>
                      onDownloadLink(target.link, target.sampleId, true)
                    }
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Music className="h-3.5 w-3.5" aria-hidden="true" />
                    Extract MP3
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onDownloadLink(target.link, target.sampleId, false)
                  }
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download Video
                </button>
              </>
            )}
          </div>
        </div>

        {/* Series Episode Selector */}
        {target.source === 'catalog' &&
          target.item.kind === 'series' &&
          target.item.episodes.length > 0 && (
            <div className="border-t border-slate-800 bg-slate-900/70 px-6 py-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Episodes ({target.item.episodes.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onQueueSeriesAll(target.item)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Queue All Episodes
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                {target.item.episodes.map((ep) => {
                  const isCurrent = ep.id === selectedEpisodeId;
                  return (
                    <div
                      key={ep.id}
                      className={`flex flex-col justify-between rounded-lg border p-3 transition-colors ${
                        isCurrent
                          ? 'border-blue-500 bg-blue-950/40'
                          : 'border-slate-800 bg-slate-900 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <p className="font-mono text-xs text-slate-400">
                          S{ep.season} E{ep.episode} · {ep.durationLabel}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-white">
                          {ep.title}
                        </p>
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedEpisodeId(ep.id)}
                          className={`flex-1 inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium ${
                            isCurrent
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                          }`}
                        >
                          <Play className="h-3 w-3" aria-hidden="true" />
                          {isCurrent ? 'Playing' : 'Play'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onDownloadCatalog(target.item, ep.id, false)
                          }
                          aria-label={`Download ${target.item.title} S${ep.season} E${ep.episode}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
      </div>
    </div>
  );
}
