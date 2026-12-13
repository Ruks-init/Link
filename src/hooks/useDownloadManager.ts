import { useCallback, useEffect, useRef, useState } from 'react';
import {
  mergeLocalAndRemoteTasks,
  sanitizeTaskId,
} from '../lib/authValidation.ts';
import {
  inferFilename,
  replaceExtension,
} from '../lib/mediaUtils.ts';
import type { DiscoveredMediaLink, DownloadTask, MediaCategory } from '../lib/types.ts';
import {
  createSyncedQueueTask,
  deleteSyncedQueueTask,
  subscribeToUserQueue,
  updateSyncedQueueTask,
} from '../services/queueSync.ts';

const STORAGE_KEY = 'fetchstream.tasks.v1';
const DIRECT_BROWSER_HANDOFF_BYTES = 250 * 1024 * 1024; // 250 MB

function loadStoredTasks(): DownloadTask[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item: DownloadTask) =>
      item.status === 'downloading'
        ? {
            ...item,
            status: 'cancelled',
            speedBytesPerSec: 0,
            errorMessage: 'Interrupted when page closed',
          }
        : item
    );
  } catch {
    return [];
  }
}

function triggerBrowserSave(href: string, filename: string) {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export function buildDownloadEndpoint(task: {
  url: string;
  sampleId?: string;
  catalogId?: string;
  episodeId?: string;
  filename: string;
  convertToMp3: boolean;
}): string {
  const targetName = task.convertToMp3
    ? replaceExtension(task.filename, 'mp3')
    : task.filename;

  if (task.catalogId) {
    const params = new URLSearchParams({ filename: targetName });
    if (task.episodeId) params.set('episode', task.episodeId);
    if (task.convertToMp3) params.set('convert', 'mp3');
    return `/api/catalog/${encodeURIComponent(task.catalogId)}/download?${params.toString()}`;
  }

  if (task.sampleId) {
    const params = new URLSearchParams({ filename: targetName });
    if (task.convertToMp3) params.set('convert', 'mp3');
    return `/api/samples/${encodeURIComponent(task.sampleId)}/download?${params.toString()}`;
  }

  const params = new URLSearchParams({
    url: task.url,
    filename: targetName,
  });
  if (task.convertToMp3) {
    params.set('convert', 'mp3');
  }
  return `/api/download?${params.toString()}`;
}

export interface DownloadSyncOptions {
  uid?: string | null;
  authReady?: boolean;
  canSyncCloud?: boolean;
}

export function useDownloadManager(syncOptions: DownloadSyncOptions = {}) {
  const { uid = null, authReady = true, canSyncCloud = false } = syncOptions;
  const [tasks, setTasks] = useState<DownloadTask[]>(() => loadStoredTasks());
  const tasksRef = useRef<DownloadTask[]>(tasks);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const syncedUploadIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    tasksRef.current = tasks;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // Ignore storage quota errors
    }
  }, [tasks]);

  useEffect(() => {
    if (!authReady || !uid || !canSyncCloud) {
      syncedUploadIdsRef.current.clear();
      return;
    }

    const unsubscribe = subscribeToUserQueue(
      uid,
      (remoteTasks) => {
        const currentLocal = tasksRef.current;
        const activeDownloadingById = new Map(
          currentLocal
            .filter((t) => t.status === 'downloading')
            .map((t) => [sanitizeTaskId(t.id), t])
        );

        const { merged, missingFromRemote } = mergeLocalAndRemoteTasks(
          currentLocal,
          remoteTasks
        );

        const withActivePreserved = merged.map((item) => {
          const active = activeDownloadingById.get(sanitizeTaskId(item.id));
          return active ?? item;
        });

        setTasks(withActivePreserved);

        for (const pendingUpload of missingFromRemote) {
          if (!syncedUploadIdsRef.current.has(pendingUpload.id)) {
            syncedUploadIdsRef.current.add(pendingUpload.id);
            void createSyncedQueueTask(uid, pendingUpload).catch((err) => {
              console.error('Failed to upload local task to cloud queue:', err);
            });
          }
        }
      },
      (err) => {
        console.error('Queue sync listener error:', err);
      }
    );

    return unsubscribe;
  }, [authReady, uid, canSyncCloud]);

  useEffect(() => {
    const controllers = controllersRef.current;
    return () => {
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();
    };
  }, []);

  const updateTask = useCallback((id: string, patch: Partial<DownloadTask>) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const syncTaskCreate = useCallback(
    (task: DownloadTask) => {
      if (!uid || !canSyncCloud) return;
      syncedUploadIdsRef.current.add(task.id);
      void createSyncedQueueTask(uid, task).catch((err) => {
        console.error('Failed to sync new queue task:', err);
      });
    },
    [uid, canSyncCloud]
  );

  const syncTaskUpdate = useCallback(
    (task: DownloadTask) => {
      if (!uid || !canSyncCloud) return;
      void updateSyncedQueueTask(uid, task).catch((err) => {
        console.error('Failed to sync queue task update:', err);
      });
    },
    [uid, canSyncCloud]
  );

  const syncTaskDelete = useCallback(
    (taskId: string) => {
      if (!uid || !canSyncCloud) return;
      void deleteSyncedQueueTask(uid, taskId).catch((err) => {
        console.error('Failed to remove synced queue task:', err);
      });
    },
    [uid, canSyncCloud]
  );

  const runTaskDownload = useCallback(
    async (task: DownloadTask) => {
      const targetFilename = task.convertToMp3
        ? replaceExtension(task.filename, 'mp3')
        : task.filename;
      const endpoint = buildDownloadEndpoint(task);

      // Large movie/archive handoff directly to browser download manager to protect RAM
      if (
        !task.convertToMp3 &&
        task.totalBytes !== null &&
        task.totalBytes > DIRECT_BROWSER_HANDOFF_BYTES
      ) {
        triggerBrowserSave(endpoint, targetFilename);
        const completedPatch: Partial<DownloadTask> = {
          status: 'completed',
          downloadedBytes: task.totalBytes,
          speedBytesPerSec: 0,
          completedAt: Date.now(),
          errorMessage: undefined,
        };
        updateTask(task.id, completedPatch);
        syncTaskUpdate({ ...task, ...completedPatch });
        return;
      }

      const existing = controllersRef.current.get(task.id);
      if (existing) existing.abort();

      const controller = new AbortController();
      controllersRef.current.set(task.id, controller);

      updateTask(task.id, {
        status: 'downloading',
        downloadedBytes: 0,
        speedBytesPerSec: 0,
        errorMessage: undefined,
      });

      const startedAt = performance.now();
      let lastUiUpdate = 0;

      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        if (!response.ok) {
          let errMsg = `Download failed (HTTP ${response.status})`;
          try {
            const body = await response.json();
            if (body?.error) errMsg = body.error;
          } catch {
            // Keep default message
          }
          throw new Error(errMsg);
        }

        const headerLen = response.headers.get('content-length');
        const resolvedTotalBytes =
          headerLen && /^\d+$/.test(headerLen) ? Number(headerLen) : task.totalBytes;
        const resolvedMime = response.headers.get('content-type') ?? task.mimeType;
        const resolvedName = inferFilename(
          task.url,
          response.headers.get('content-disposition'),
          resolvedMime
        );
        const finalFilename = targetFilename || resolvedName;

        if (!response.body) {
          const blob = await response.blob();
          const objectUrl = URL.createObjectURL(blob);
          triggerBrowserSave(objectUrl, finalFilename);
          setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
          const completedPatch: Partial<DownloadTask> = {
            status: 'completed',
            downloadedBytes: blob.size,
            totalBytes: blob.size,
            mimeType: resolvedMime,
            speedBytesPerSec: 0,
            completedAt: Date.now(),
            errorMessage: undefined,
          };
          updateTask(task.id, completedPatch);
          syncTaskUpdate({ ...task, ...completedPatch });
          return;
        }

        const reader = response.body.getReader();
        const chunks: Uint8Array<ArrayBuffer>[] = [];
        let received = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            const copy = new Uint8Array(value.byteLength);
            copy.set(value);
            chunks.push(copy);
            received += value.byteLength;

            const now = performance.now();
            if (now - lastUiUpdate >= 80) {
              lastUiUpdate = now;
              const elapsedSec = Math.max(0.05, (now - startedAt) / 1000);
              updateTask(task.id, {
                downloadedBytes: received,
                totalBytes: resolvedTotalBytes,
                speedBytesPerSec: Math.round(received / elapsedSec),
              });
            }
          }
        }

        const blob = new Blob(chunks, {
          type: resolvedMime ?? 'application/octet-stream',
        });
        const objectUrl = URL.createObjectURL(blob);
        triggerBrowserSave(objectUrl, finalFilename);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);

        const completedPatch: Partial<DownloadTask> = {
          status: 'completed',
          downloadedBytes: received,
          totalBytes: resolvedTotalBytes ?? received,
          mimeType: resolvedMime,
          speedBytesPerSec: 0,
          completedAt: Date.now(),
          errorMessage: undefined,
        };
        updateTask(task.id, completedPatch);
        syncTaskUpdate({ ...task, ...completedPatch });
      } catch (err) {
        if (controller.signal.aborted) {
          const cancelPatch: Partial<DownloadTask> = {
            status: 'cancelled',
            speedBytesPerSec: 0,
            errorMessage: 'Download cancelled by user',
          };
          updateTask(task.id, cancelPatch);
          syncTaskUpdate({ ...task, ...cancelPatch });
        } else {
          const failPatch: Partial<DownloadTask> = {
            status: 'failed',
            speedBytesPerSec: 0,
            errorMessage: err instanceof Error ? err.message : 'Download failed',
          };
          updateTask(task.id, failPatch);
          syncTaskUpdate({ ...task, ...failPatch });
        }
      } finally {
        controllersRef.current.delete(task.id);
      }
    },
    [updateTask, syncTaskUpdate]
  );

  const enqueueItem = useCallback(
    (
      item: DiscoveredMediaLink,
      options: {
        customFilename?: string;
        convertToMp3?: boolean;
        sampleId?: string;
        catalogId?: string;
        episodeId?: string;
        host?: string;
        autoStart?: boolean;
      } = {}
    ) => {
      const convert = Boolean(options.convertToMp3 && item.supportsAudioExtract);
      const baseFilename = options.customFilename?.trim() || item.filename;
      const finalFilename = convert ? replaceExtension(baseFilename, 'mp3') : baseFilename;
      const finalCategory: MediaCategory = convert ? 'music' : item.category;
      const finalExtension = convert ? 'mp3' : item.extension;

      let host = options.host ?? 'web';
      if (!options.host && item.url.startsWith('http')) {
        try {
          host = new URL(item.url).hostname;
        } catch {
          host = 'web';
        }
      }

      const task: DownloadTask = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        url: item.url,
        sampleId: options.sampleId,
        catalogId: options.catalogId,
        episodeId: options.episodeId,
        title: item.title || finalFilename,
        filename: finalFilename,
        extension: finalExtension,
        category: finalCategory,
        mimeType: convert ? 'audio/mpeg' : item.mimeType,
        totalBytes: convert ? null : item.sizeBytes,
        downloadedBytes: 0,
        speedBytesPerSec: 0,
        status: options.autoStart === false ? 'queued' : 'downloading',
        convertToMp3: convert,
        host,
        addedAt: Date.now(),
      };

      setTasks((prev) => [task, ...prev]);
      syncTaskCreate(task);

      if (options.autoStart !== false) {
        void runTaskDownload(task);
      }

      return task;
    },
    [runTaskDownload, syncTaskCreate]
  );

  const startTask = useCallback(
    (taskId: string) => {
      const found = tasksRef.current.find((t) => t.id === taskId);
      if (found) {
        void runTaskDownload(found);
      }
    },
    [runTaskDownload]
  );

  const cancelTask = useCallback(
    (taskId: string) => {
      const controller = controllersRef.current.get(taskId);
      if (controller) {
        controller.abort();
      } else {
        const found = tasksRef.current.find((t) => t.id === taskId);
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, status: 'cancelled', speedBytesPerSec: 0 } : t
          )
        );
        if (found) {
          syncTaskUpdate({ ...found, status: 'cancelled', speedBytesPerSec: 0 });
        }
      }
    },
    [syncTaskUpdate]
  );

  const removeTask = useCallback(
    (taskId: string) => {
      const controller = controllersRef.current.get(taskId);
      if (controller) {
        controller.abort();
        controllersRef.current.delete(taskId);
      }
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      syncTaskDelete(taskId);
    },
    [syncTaskDelete]
  );

  const clearCompleted = useCallback(() => {
    const completedIds = tasksRef.current
      .filter((t) => t.status === 'completed')
      .map((t) => t.id);
    setTasks((prev) => prev.filter((t) => t.status !== 'completed'));
    for (const id of completedIds) {
      syncTaskDelete(id);
    }
  }, [syncTaskDelete]);

  return {
    tasks,
    enqueueItem,
    startTask,
    cancelTask,
    removeTask,
    clearCompleted,
  };
}
