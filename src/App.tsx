import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ClipboardPaste,
  Link2,
  Loader2,
  LogOut,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AuthViewModal, type AuthModalMode } from './components/AuthViewModal.tsx';
import { BatchModal } from './components/BatchModal.tsx';
import { CinemaCatalog } from './components/CinemaCatalog.tsx';
import {
  CinemaPlayerModal,
  type WatchTarget,
} from './components/CinemaPlayerModal.tsx';
import { FormatsGuide } from './components/FormatsGuide.tsx';
import { InspectionPanel } from './components/InspectionPanel.tsx';
import { TransfersTable } from './components/TransfersTable.tsx';
import { useAuth } from './contexts/AuthContext.tsx';
import { useDownloadManager } from './hooks/useDownloadManager.ts';
import { isValidHttpUrl, normalizeUrlInput } from './lib/mediaUtils.ts';
import type {
  CinemaItem,
  DiscoveredMediaLink,
  InspectResponse,
  SamplePreset,
} from './lib/types.ts';

function getInitialAuthModalState(): { open: boolean; mode: AuthModalMode } {
  if (typeof window === 'undefined') return { open: false, mode: 'signin' };
  const authParam = new URLSearchParams(window.location.search).get('auth');
  if (authParam === 'signup') return { open: true, mode: 'signup' };
  if (authParam === 'signin') return { open: true, mode: 'signin' };
  return { open: false, mode: 'signin' };
}

export default function App() {
  const [urlInput, setUrlInput] = useState('');
  const [samples, setSamples] = useState<SamplePreset[]>([]);
  const [catalog, setCatalog] = useState<CinemaItem[]>([]);
  const [watchTarget, setWatchTarget] = useState<WatchTarget | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [inspection, setInspection] = useState<InspectResponse | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [initialAuth] = useState(() => getInitialAuthModalState());
  const [authModalOpen, setAuthModalOpen] = useState(initialAuth.open);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>(initialAuth.mode);

  const urlInputRef = useRef<HTMLInputElement>(null);

  const { user, authReady, canSyncCloud, signOutAccount } = useAuth();

  const {
    tasks,
    enqueueItem,
    startTask,
    cancelTask,
    removeTask,
    clearCompleted,
  } = useDownloadManager({
    uid: user?.uid ?? null,
    authReady,
    canSyncCloud,
  });

  const openAuthModal = (mode: AuthModalMode) => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  useEffect(() => {
    let active = true;
    fetch('/api/samples')
      .then((res) => (res.ok ? res.json() : { samples: [] }))
      .then((data) => {
        if (active && Array.isArray(data.samples)) {
          setSamples(data.samples);
        }
      })
      .catch(() => {});

    fetch('/api/catalog')
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data) => {
        if (active && Array.isArray(data.items)) {
          setCatalog(data.items);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const inspectWebUrl = async (rawValue: string) => {
    const normalized = normalizeUrlInput(rawValue);
    if (!normalized) {
      setInspectError('Please paste a web link before clicking Fetch Link.');
      setInspection(null);
      return;
    }

    if (!isValidHttpUrl(normalized)) {
      setInspectError(
        'Enter a valid web address starting with http:// or https://.'
      );
      setInspection(null);
      return;
    }

    setUrlInput(normalized);
    setInspectError(null);
    setInspecting(true);

    try {
      const response = await fetch('/api/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: normalized }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Could not inspect that link.');
      }
      setInspection(data as InspectResponse);
    } catch (err) {
      setInspection(null);
      setInspectError(
        err instanceof Error
          ? err.message
          : 'Unable to reach that web address.'
      );
    } finally {
      setInspecting(false);
    }
  };

  const inspectSample = async (preset: SamplePreset) => {
    setUrlInput(preset.displayUrl);
    setInspectError(null);
    setInspecting(true);

    try {
      const response = await fetch(
        `/api/samples/${encodeURIComponent(preset.id)}/inspect`,
        { method: 'POST' }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Could not load sample link.');
      }
      setInspection(data as InspectResponse);
    } catch (err) {
      setInspection(null);
      setInspectError(
        err instanceof Error ? err.message : 'Unable to load sample link.'
      );
    } finally {
      setInspecting(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const matchedSample = samples.find(
      (s) => s.displayUrl === urlInput.trim()
    );
    if (matchedSample) {
      void inspectSample(matchedSample);
      return;
    }
    void inspectWebUrl(urlInput);
  };

  const handlePasteFromClipboard = async () => {
    setInspectError(null);
    try {
      if (!navigator.clipboard?.readText) {
        urlInputRef.current?.focus();
        setInspectError(
          'Clipboard access is unavailable in this browser context. Press Ctrl+V or Cmd+V inside the link field.'
        );
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setInspectError('Your clipboard is currently empty.');
        return;
      }
      setUrlInput(text.trim());
      urlInputRef.current?.focus();
    } catch {
      urlInputRef.current?.focus();
      setInspectError(
        'Clipboard permission was declined. Paste directly into the URL field with Ctrl+V or Cmd+V.'
      );
    }
  };

  const handleBatchSubmit = async (urls: string[]) => {
    setInspectError(null);
    let queuedCount = 0;
    const failedUrls: string[] = [];

    for (let i = 0; i < urls.length; i++) {
      const targetUrl = urls[i];
      setBatchProgress(`Inspecting link ${i + 1} of ${urls.length}...`);
      try {
        const res = await fetch('/api/inspect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: targetUrl }),
        });
        const data = (await res.json()) as InspectResponse & { error?: string };
        if (!res.ok || !data.primaryItem) {
          failedUrls.push(targetUrl);
          continue;
        }
        enqueueItem(data.primaryItem, {
          host: data.host,
          autoStart: false,
        });
        queuedCount += 1;
      } catch {
        failedUrls.push(targetUrl);
      }
    }

    setBatchProgress(null);
    if (failedUrls.length > 0) {
      setInspectError(
        `Queued ${queuedCount} ${queuedCount === 1 ? 'link' : 'links'}. Could not resolve ${failedUrls.length} ${failedUrls.length === 1 ? 'URL' : 'URLs'}.`
      );
    }
  };

  const handleDownloadDiscoveredItem = (
    item: DiscoveredMediaLink,
    options: { customFilename?: string; convertToMp3?: boolean; autoStart?: boolean }
  ) => {
    enqueueItem(item, {
      ...options,
      sampleId: inspection?.sampleId,
      host: inspection?.host,
    });
  };

  const handleDownloadAllDiscovered = (items: DiscoveredMediaLink[]) => {
    for (const item of items) {
      enqueueItem(item, {
        sampleId: inspection?.sampleId,
        host: inspection?.host,
        autoStart: true,
      });
    }
  };

  const handleDownloadCatalogItem = (
    item: CinemaItem,
    episodeId?: string,
    convertToMp3 = false,
    autoStart = true
  ) => {
    const activeEpisode =
      item.kind === 'series'
        ? item.episodes.find((ep) => ep.id === episodeId) ?? item.episodes[0]
        : null;

    const filename = activeEpisode ? activeEpisode.filename : item.filename;
    const title = activeEpisode
      ? `${item.title} — S${activeEpisode.season} E${activeEpisode.episode}: ${activeEpisode.title}`
      : item.title;

    const mediaLink: DiscoveredMediaLink = {
      id: `catalog-${item.id}-${activeEpisode?.id ?? 'movie'}`,
      url: `catalog://${item.id}/${activeEpisode?.id ?? 'movie'}`,
      title,
      filename,
      extension: 'mp4',
      mimeType: 'video/mp4',
      category: 'movie',
      sizeBytes: null,
      supportsAudioExtract: true,
      sourceKind: 'direct',
    };

    enqueueItem(mediaLink, {
      catalogId: item.id,
      episodeId: activeEpisode?.id,
      convertToMp3,
      host: 'FetchStream Cinema',
      autoStart,
    });
  };

  const handleQueueSeriesAll = (item: CinemaItem) => {
    for (const ep of item.episodes) {
      handleDownloadCatalogItem(item, ep.id, false, false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Three-Zone Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
          <a
            href="#downloader"
            className="whitespace-nowrap shrink-0 font-display text-lg font-bold tracking-tight text-slate-900"
          >
            FetchStream
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#downloader"
              className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors"
            >
              Downloader
            </a>
            <a
              href="#cinema-library"
              className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors"
            >
              Movies & Series
            </a>
            <a
              href="#queue-workspace"
              className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors"
            >
              Queue
            </a>
            <a
              href="#supported-formats"
              className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors"
            >
              Formats
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => openAuthModal('signin')}
                  aria-label="Manage signed-in account"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-white hover:text-slate-900"
                >
                  <UserIcon className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span className="max-w-[110px] truncate">
                    {user.displayName || user.email?.split('@')[0] || 'Account'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void signOutAccount()}
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAuthModal('signin')}
                  className="whitespace-nowrap shrink-0 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('signup')}
                  className="whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  Sign Up
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setBatchOpen(true)}
              className="whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-3 sm:px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Batch Import
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1160px] flex-1 space-y-8 px-6 py-8 lg:py-10">
        {/* Hero Link Paste Stage */}
        <section id="downloader" className="space-y-6">
          <div className="max-w-2xl space-y-2.5">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
              Download videos, movies, music, and files directly from any link
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              Paste a direct file URL or public media webpage below to inspect available
              streams, extract MP3 audio, and save directly to your device.
            </p>
          </div>

          <form
            onSubmit={handleFormSubmit}
            noValidate
            className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
          >
            <label
              htmlFor="link-url-input"
              className="block text-xs font-medium text-slate-700 mb-2"
            >
              Web link URL
            </label>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Link2
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  ref={urlInputRef}
                  id="link-url-input"
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (inspectError) setInspectError(null);
                  }}
                  placeholder="https://example.com/video.mp4 or webpage URL"
                  className={`w-full rounded-lg border border-slate-200 bg-slate-50 py-3 pl-10 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 ${
                    urlInput ? 'pr-24 sm:pr-28' : 'pr-14 sm:pr-22'
                  }`}
                />

                <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                  {urlInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setUrlInput('');
                        setInspectError(null);
                        urlInputRef.current?.focus();
                      }}
                      aria-label="Clear link input"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePasteFromClipboard}
                    aria-label="Paste URL from clipboard"
                    title="Paste from clipboard"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Paste</span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={inspecting}
                className="inline-flex h-[46px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-70"
              >
                {inspecting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Inspecting...
                  </>
                ) : (
                  <>
                    Fetch Link
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>

            {inspectError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>{inspectError}</span>
              </div>
            )}

            {batchProgress && (
              <div
                role="status"
                className="mt-3 flex items-center gap-2 text-xs font-medium text-blue-700"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>{batchProgress}</span>
              </div>
            )}

            {/* Quick Sample Triggers */}
            {samples.length > 0 && (
              <div
                id="sample-links"
                className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5"
              >
                <span className="text-xs font-medium text-slate-500 mr-1">
                  Try a sample link:
                </span>
                {samples.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => void inspectSample(preset)}
                    className="whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </form>
        </section>

        {/* Inspection Output */}
        <InspectionPanel
          key={inspection?.resolvedUrl ?? 'none'}
          inspection={inspection}
          isLoading={inspecting}
          onDownloadItem={handleDownloadDiscoveredItem}
          onWatchItem={(item) =>
            setWatchTarget({
              source: 'link',
              link: item,
              sampleId: inspection?.sampleId,
              host: inspection?.host ?? 'web',
            })
          }
          onDownloadAll={handleDownloadAllDiscovered}
          onDismiss={() => setInspection(null)}
        />

        {/* Watch & Download Movies & Series */}
        <CinemaCatalog
          items={catalog}
          onWatch={(item, episodeId) =>
            setWatchTarget({ source: 'catalog', item, episodeId })
          }
          onDownload={(item, episodeId) =>
            handleDownloadCatalogItem(item, episodeId, false, true)
          }
        />

        {/* Active Downloads & History */}
        <TransfersTable
          tasks={tasks}
          syncStatusLabel={
            user
              ? canSyncCloud
                ? `Synced to ${user.email || 'your account'}`
                : `Signed in as ${user.email || 'user'} · Verify email to sync`
              : 'Saved in this browser'
          }
          onOpenSignIn={
            user ? undefined : () => openAuthModal('signin')
          }
          onStart={startTask}
          onCancel={cancelTask}
          onRemove={removeTask}
          onClearCompleted={clearCompleted}
          onTrySampleVideo={() => {
            const first = samples[0];
            if (first) void inspectSample(first);
          }}
        />

        {/* Supported Formats Guide */}
        <FormatsGuide />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1160px] flex-col gap-2 px-6 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>FetchStream · Direct Web Media & File Downloader</p>
          <p>Download only media and files you have permission to save.</p>
        </div>
      </footer>

      <CinemaPlayerModal
        target={watchTarget}
        onClose={() => setWatchTarget(null)}
        onDownloadCatalog={(item, episodeId, convertToMp3) =>
          handleDownloadCatalogItem(item, episodeId, Boolean(convertToMp3), true)
        }
        onQueueSeriesAll={handleQueueSeriesAll}
        onDownloadLink={(link, sampleId, convertToMp3) =>
          enqueueItem(link, {
            sampleId,
            convertToMp3: Boolean(convertToMp3),
            autoStart: true,
          })
        }
      />

      <BatchModal
        open={batchOpen}
        onClose={() => setBatchOpen(false)}
        onSubmitUrls={(urls) => void handleBatchSubmit(urls)}
      />

      <AuthViewModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
      />
    </div>
  );
}
