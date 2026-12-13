import { useState } from 'react';
import { ListPlus, X } from 'lucide-react';
import { parseBatchUrls } from '../lib/mediaUtils.ts';

interface BatchModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitUrls: (urls: string[]) => void;
}

export function BatchModal({ open, onClose, onSubmitUrls }: BatchModalProps) {
  const [rawText, setRawText] = useState('');

  if (!open) return null;

  const detectedUrls = parseBatchUrls(rawText);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (detectedUrls.length === 0) return;
    onSubmitUrls(detectedUrls);
    setRawText('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="batch-modal-title" className="text-base font-semibold text-slate-900">
            Batch Import Links
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close batch import dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label
              htmlFor="batch-urls-textarea"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Paste multiple video, movie, music, or file URLs (one per line)
            </label>
            <textarea
              id="batch-urls-textarea"
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                'https://example.com/clip-1.mp4\nhttps://example.com/soundtrack.mp3\nhttps://example.com/manual.pdf'
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <p className="font-mono tabular-nums text-xs text-slate-500">
              {detectedUrls.length} valid {detectedUrls.length === 1 ? 'URL' : 'URLs'} ready
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={detectedUrls.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Inspect & Queue ({detectedUrls.length})
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
