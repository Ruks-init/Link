import { useMemo, useState } from 'react';
import { Download, Film, Play, Search, Tv } from 'lucide-react';
import type { CinemaItem, CinemaKind } from '../lib/types.ts';

const POSTER_PATHS: Record<string, string> = {
  'orbital-horizon': '/src/assets/images/poster_orbital_horizon_1796161382793.jpg',
  'harbor-fog': '/src/assets/images/poster_harbor_noir_1796161382090.jpg',
  'alpine-crossing': '/src/assets/images/poster_alpine_crossing_1796161383557.jpg',
  'meridian-station': '/src/assets/images/poster_meridian_station_1796161383404.jpg',
  'velvet-tempo': '/src/assets/images/poster_velvet_tempo_1796161383851.jpg',
  'clockwork-district': '/src/assets/images/poster_clockwork_district_1796161384066.jpg',
};

type KindFilter = 'all' | CinemaKind;

interface CinemaCatalogProps {
  items: CinemaItem[];
  onWatch: (item: CinemaItem, episodeId?: string) => void;
  onDownload: (item: CinemaItem, episodeId?: string) => void;
}

export function getPosterPath(id: string): string | null {
  return POSTER_PATHS[id] ?? null;
}

export function CinemaCatalog({ items, onWatch, onDownload }: CinemaCatalogProps) {
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const counts = useMemo(() => {
    let movie = 0;
    let series = 0;
    for (const item of items) {
      if (item.kind === 'movie') movie += 1;
      else series += 1;
    }
    return { all: items.length, movie, series };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.genre.toLowerCase().includes(q) ||
        item.synopsis.toLowerCase().includes(q)
      );
    });
  }, [items, kindFilter, searchQuery]);

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      id="cinema-library"
      aria-label="Watch and download movies and series"
      className="space-y-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Watch & Download Movies & Series
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Stream full movies or multi-episode series directly in the player, or save episodes to your device.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Filter movies and series"
            className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          >
            {(
              [
                { id: 'all', label: 'All', count: counts.all },
                { id: 'movie', label: 'Movies', count: counts.movie },
                { id: 'series', label: 'Series', count: counts.series },
              ] as const
            ).map((tab) => {
              const active = kindFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setKindFilter(tab.id)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}{' '}
                  <span className="ml-1 font-mono tabular-nums text-slate-400">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-56">
            <label htmlFor="cinema-search" className="sr-only">
              Search movies and series
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="cinema-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles or genres..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 sm:py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">No matching movies or series</p>
          <p className="mt-1 text-xs text-slate-500">
            Clear your search or switch between Movies and Series.
          </p>
          <button
            type="button"
            onClick={() => {
              setKindFilter('all');
              setSearchQuery('');
            }}
            className="mt-4 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Show All Titles
          </button>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const posterSrc = POSTER_PATHS[item.id];
            const showFallback = !posterSrc || failedImages[item.id];
            const firstEpisodeId = item.episodes[0]?.id;

            return (
              <article
                key={item.id}
                data-testid="cinema-card"
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-900">
                  {showFallback ? (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 p-6 text-center text-slate-200">
                      {item.kind === 'series' ? (
                        <Tv className="h-10 w-10 text-slate-400" aria-hidden="true" />
                      ) : (
                        <Film className="h-10 w-10 text-slate-400" aria-hidden="true" />
                      )}
                      <p className="mt-3 text-base font-semibold">{item.title}</p>
                    </div>
                  ) : (
                    <img
                      src={posterSrc}
                      alt={`${item.title} poster`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/55 to-transparent"
                  />
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span>{item.kind === 'series' ? 'Series' : 'Movie'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.genre}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{item.year}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.durationLabel}</span>
                    </p>
                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {item.synopsis}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => onWatch(item, firstEpisodeId)}
                      aria-label={`Watch ${item.title}`}
                      className="flex-1 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.kind === 'series' ? 'Watch Episodes' : 'Watch Movie'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownload(item, firstEpisodeId)}
                      aria-label={`Download ${item.title}`}
                      className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
