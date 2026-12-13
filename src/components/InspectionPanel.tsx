import { useState } from 'react';
import { Download, ListPlus, Music, Play, Volume2 } from 'lucide-react';
import { formatBytes, replaceExtension } from '../lib/mediaUtils.ts';
import type { DiscoveredMediaLink, InspectResponse } from '../lib/types.ts';
import { CategoryIcon, getCategoryLabel } from './CategoryIcon.tsx';

interface InspectionPanelProps {
  inspection: InspectResponse | null;
  isLoading: boolean;
  onDownloadItem: (
    item: DiscoveredMediaLink,
    options: { customFilename?: string; convertToMp3?: boolean; autoStart?: boolean }
  ) => void;
  onWatchItem?: (item: DiscoveredMediaLink) => void;
  onDownloadAll: (items: DiscoveredMediaLink[]) => void;
  onDismiss: () => void;
}

export function InspectionPanel({
  inspection,
  isLoading,
  onDownloadItem,
  onWatchItem,
  onDownloadAll,
  onDismiss,
}: InspectionPanelProps) {
  const [customFilename, setCustomFilename] = useState<string>('');
  const [outputMode, setOutputMode] = useState<'original' | 'mp3'>('original');

  // Reset local overrides whenever inspection URL changes by keying from parent or syncing inline
  if (isLoading) {
    return (
      <section
        aria-label="Inspecting link"
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2.5 flex-1">
            <div className="h-4 w-32 rounded bg-slate-200 animate-pulse" />
            <div className="h-6 w-2/3 rounded bg-slate-200 animate-pulse" />
            <div className="h-4 w-48 rounded bg-slate-100 animate-pulse" />
          </div>
          <div className="h-10 w-36 rounded-lg bg-slate-200 animate-pulse shrink-0" />
        </div>
      </section>
    );
  }

  if (!inspection) return null;

  if (inspection.kind === 'direct' && inspection.primaryItem) {
    const item = inspection.primaryItem;
    const effectiveName = customFilename.trim() || item.filename;
    const convertToMp3 = outputMode === 'mp3' && item.supportsAudioExtract;
    const finalName = convertToMp3 ? replaceExtension(effectiveName, 'mp3') : effectiveName;

    return (
      <section
        aria-label="Inspected link details"
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                <CategoryIcon category={convertToMp3 ? 'music' : item.category} className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold text-slate-900">
                  {item.title}
                </h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{getCategoryLabel(convertToMp3 ? 'music' : item.category)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono uppercase">
                    {convertToMp3 ? 'MP3 (Extracted Audio)' : item.extension}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {convertToMp3 ? 'Estimated audio stream' : formatBytes(item.sizeBytes)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[260px]">{inspection.host}</span>
                </div>
              </div>
            </div>

            <div
              className={`grid gap-4 ${
                item.supportsAudioExtract ? 'sm:grid-cols-2' : 'max-w-md'
              }`}
            >
              <div>
                <label
                  htmlFor="save-as-filename"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Save file as
                </label>
                <input
                  id="save-as-filename"
                  type="text"
                  value={customFilename || item.filename}
                  onChange={(e) => setCustomFilename(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {item.supportsAudioExtract && (
                <div>
                  <span className="block text-xs font-medium text-slate-600 mb-1.5">
                    Output format
                  </span>
                  <div
                    role="group"
                    aria-label="Output format selection"
                    className="inline-flex w-full rounded-lg bg-slate-100 p-1"
                  >
                    <button
                      type="button"
                      onClick={() => setOutputMode('original')}
                      className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        outputMode === 'original'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Original ({item.extension.toUpperCase()})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputMode('mp3')}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        outputMode === 'mp3'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Audio Only (MP3)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0 lg:pt-1">
            {(item.category === 'video' || item.category === 'movie') && onWatchItem && (
              <button
                type="button"
                onClick={() => onWatchItem(item)}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Watch
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onDownloadItem(item, {
                  customFilename: finalName,
                  convertToMp3,
                  autoStart: true,
                })
              }
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download to Device
            </button>
            <button
              type="button"
              onClick={() =>
                onDownloadItem(item, {
                  customFilename: finalName,
                  convertToMp3,
                  autoStart: false,
                })
              }
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400"
            >
              <ListPlus className="h-4 w-4" aria-hidden="true" />
              Add to Queue
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="whitespace-nowrap px-2 py-2 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Dismiss
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Webpage multi-link discovery view
  return (
    <section
      aria-label="Discovered media links from webpage"
      className="rounded-xl border border-slate-200 bg-white overflow-hidden"
    >
      <div className="flex flex-col gap-4 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-slate-900">
            {inspection.pageTitle}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {inspection.discoveredItems.length} downloadable{' '}
            {inspection.discoveredItems.length === 1 ? 'file' : 'files'} found on{' '}
            {inspection.host}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onDownloadAll(inspection.discoveredItems)}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download All ({inspection.discoveredItems.length})
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="whitespace-nowrap px-2 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            Close
          </button>
        </div>
      </div>

      <div className="divide-y divide-slate-100">
        {inspection.discoveredItems.map((link) => (
          <div
            key={link.id}
            className="flex flex-col gap-3 px-6 py-3.5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600">
                <CategoryIcon category={link.category} className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{link.title}</p>
                <p className="truncate text-xs text-slate-500">
                  <span>{getCategoryLabel(link.category)}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono uppercase">{link.extension}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono tabular-nums">{formatBytes(link.sizeBytes)}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {link.supportsAudioExtract && (
                <button
                  type="button"
                  onClick={() =>
                    onDownloadItem(link, { convertToMp3: true, autoStart: true })
                  }
                  aria-label={`Extract MP3 from ${link.filename}`}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Music className="h-3.5 w-3.5" aria-hidden="true" />
                  MP3
                </button>
              )}
              <button
                type="button"
                onClick={() => onDownloadItem(link, { autoStart: false })}
                aria-label={`Add ${link.filename} to queue`}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Queue
              </button>
              <button
                type="button"
                onClick={() => onDownloadItem(link, { autoStart: true })}
                aria-label={`Download ${link.filename}`}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
