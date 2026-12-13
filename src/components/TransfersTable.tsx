import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Play,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatBytes,
  formatEta,
  formatRelativeTime,
  formatSpeed,
} from '../lib/mediaUtils.ts';
import type { DownloadTask, MediaCategory } from '../lib/types.ts';
import { CategoryIcon, getCategoryLabel } from './CategoryIcon.tsx';

type CategoryFilter = 'all' | MediaCategory;

interface TransfersTableProps {
  tasks: DownloadTask[];
  syncStatusLabel?: string;
  onOpenSignIn?: () => void;
  onStart: (taskId: string) => void;
  onCancel: (taskId: string) => void;
  onRemove: (taskId: string) => void;
  onClearCompleted: () => void;
  onTrySampleVideo: () => void;
}

const FILTER_OPTIONS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'video', label: 'Video' },
  { id: 'movie', label: 'Movie' },
  { id: 'music', label: 'Music' },
  { id: 'file', label: 'Files' },
];

export function TransfersTable({
  tasks,
  syncStatusLabel,
  onOpenSignIn,
  onStart,
  onCancel,
  onRemove,
  onClearCompleted,
  onTrySampleVideo,
}: TransfersTableProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const counts = useMemo(() => {
    const map: Record<CategoryFilter, number> = {
      all: tasks.length,
      video: 0,
      movie: 0,
      music: 0,
      file: 0,
    };
    for (const task of tasks) {
      map[task.category] += 1;
    }
    return map;
  }, [tasks]);

  const completedCount = useMemo(
    () => tasks.filter((t) => t.status === 'completed').length,
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (filter !== 'all' && task.category !== filter) return false;
      if (!q) return true;
      return (
        task.filename.toLowerCase().includes(q) ||
        task.title.toLowerCase().includes(q) ||
        task.host.toLowerCase().includes(q)
      );
    });
  }, [tasks, filter, searchQuery]);

  return (
    <section
      id="queue-workspace"
      aria-label="Download queue and history"
      className="rounded-xl border border-slate-200 bg-white overflow-hidden"
    >
      <div className="flex flex-col gap-4 border-b border-slate-200 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Downloads & Queue
            </h2>
            {syncStatusLabel && (
              <p className="text-xs text-slate-500">
                {syncStatusLabel}
                {onOpenSignIn && (
                  <>
                    {' · '}
                    <button
                      type="button"
                      onClick={onOpenSignIn}
                      className="font-medium text-blue-600 hover:underline underline-offset-4"
                    >
                      Sign in to sync across devices
                    </button>
                  </>
                )}
              </p>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Filter downloads by category"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(opt.id)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}{' '}
                  <span className="ml-1 font-mono tabular-nums text-slate-400">
                    {counts[opt.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <label htmlFor="downloads-search" className="sr-only">
              Filter downloads by filename or host
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="downloads-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter filename or host..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 sm:py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          {completedCount > 0 && (
            <button
              type="button"
              onClick={onClearCompleted}
              className="whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 sm:py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              Clear Completed
            </button>
          )}
        </div>
      </div>

      {tasks.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-900">
            Your download queue is empty
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-500">
            Paste any direct video, movie, music, archive, or webpage URL above to
            inspect and save it straight to your device.
          </p>
          <div className="mt-5">
            <button
              type="button"
              onClick={onTrySampleVideo}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Inspect Sample Video
            </button>
          </div>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            No matching downloads
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search filter or switching categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearchQuery('');
            }}
            className="mt-4 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {filteredTasks.map((task) => {
            const percent =
              task.totalBytes && task.totalBytes > 0
                ? Math.min(100, Math.round((task.downloadedBytes / task.totalBytes) * 100))
                : task.status === 'completed'
                ? 100
                : 0;

            const remainingBytes =
              task.totalBytes && task.totalBytes > task.downloadedBytes
                ? task.totalBytes - task.downloadedBytes
                : 0;

            return (
              <div
                key={task.id}
                data-testid="download-row"
                className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-slate-50/60 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                    <CategoryIcon category={task.category} className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {task.filename}
                      </p>
                    </div>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span>{getCategoryLabel(task.category)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono uppercase">{task.extension}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[180px]">{task.host}</span>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">
                        {formatRelativeTime(task.completedAt ?? task.addedAt)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 lg:w-72 lg:shrink-0">
                  {task.status === 'downloading' && (
                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-mono tabular-nums font-medium text-blue-700">
                          {task.totalBytes ? `${percent}%` : 'Streaming'}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {formatBytes(task.downloadedBytes)}
                          {task.totalBytes ? ` / ${formatBytes(task.totalBytes)}` : ''}
                          {' · '}
                          {formatSpeed(task.speedBytesPerSec)}
                          {task.totalBytes && task.speedBytesPerSec > 0
                            ? ` · ${formatEta(remainingBytes, task.speedBytesPerSec)}`
                            : ''}
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-valuenow={percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Download progress for ${task.filename}`}
                        className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
                      >
                        <div
                          className="h-full rounded-full bg-blue-600 transition-transform duration-150"
                          style={{
                            width: `${task.totalBytes ? percent : 60}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {task.status === 'completed' && (
                    <div className="flex items-center gap-2 text-xs text-emerald-700">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="font-medium">Completed</span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {formatBytes(task.totalBytes ?? task.downloadedBytes)}
                      </span>
                    </div>
                  )}

                  {task.status === 'queued' && (
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <Clock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      <span className="font-medium">Queued</span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {formatBytes(task.totalBytes)}
                      </span>
                    </div>
                  )}

                  {(task.status === 'failed' || task.status === 'cancelled') && (
                    <div className="flex items-center gap-2 text-xs text-red-700">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate font-medium">
                        {task.errorMessage ||
                          (task.status === 'cancelled' ? 'Cancelled' : 'Failed')}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 shrink-0">
                  {task.status === 'downloading' && (
                    <button
                      type="button"
                      onClick={() => onCancel(task.id)}
                      aria-label={`Cancel download ${task.filename}`}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancel
                    </button>
                  )}

                  {task.status === 'queued' && (
                    <button
                      type="button"
                      onClick={() => onStart(task.id)}
                      aria-label={`Start download ${task.filename}`}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </button>
                  )}

                  {task.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => onStart(task.id)}
                      aria-label={`Download ${task.filename} again`}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Save Again
                    </button>
                  )}

                  {(task.status === 'failed' || task.status === 'cancelled') && (
                    <button
                      type="button"
                      onClick={() => onStart(task.id)}
                      aria-label={`Retry download ${task.filename}`}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retry
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onRemove(task.id)}
                    aria-label={`Remove ${task.filename}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-slate-400 transition-colors hover:border-slate-200 hover:bg-slate-50 hover:text-slate-700"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
