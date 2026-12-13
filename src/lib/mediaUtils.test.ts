import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyMediaCategory,
  extractExtension,
  formatBytes,
  formatEta,
  formatSpeed,
  inferFilename,
  isValidHttpUrl,
  normalizeUrlInput,
  parseBatchUrls,
  parseContentDispositionFilename,
  replaceExtension,
  sanitizeFilename,
} from './mediaUtils.ts';

test('normalizeUrlInput trims and prepends https for bare domains', () => {
  assert.equal(normalizeUrlInput('  https://example.com/video.mp4  '), 'https://example.com/video.mp4');
  assert.equal(normalizeUrlInput('cdn.example.com/song.mp3'), 'https://cdn.example.com/song.mp3');
  assert.equal(normalizeUrlInput('ftp://files.example.com/a.zip'), 'ftp://files.example.com/a.zip');
  assert.equal(normalizeUrlInput('   '), '');
});

test('isValidHttpUrl accepts only http and https protocols', () => {
  assert.equal(isValidHttpUrl('https://example.com/file.mp4'), true);
  assert.equal(isValidHttpUrl('http://example.com/track.mp3'), true);
  assert.equal(isValidHttpUrl('ftp://example.com/archive.zip'), false);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpUrl('not a url'), false);
});

test('sanitizeFilename strips dangerous characters and traversal', () => {
  assert.equal(sanitizeFilename('../../etc/passwd'), '_._etc_passwd');
  assert.equal(sanitizeFilename('movie\r\n"2026".mp4'), 'movie_2026_.mp4');
  assert.equal(sanitizeFilename('..'), 'download');
  assert.equal(sanitizeFilename(''), 'download');
});

test('parseContentDispositionFilename supports standard and RFC5987 filenames', () => {
  assert.equal(
    parseContentDispositionFilename('attachment; filename="Summer Track.mp3"'),
    'Summer Track.mp3'
  );
  assert.equal(
    parseContentDispositionFilename("attachment; filename*=UTF-8''Studio%20Session.flac"),
    'Studio Session.flac'
  );
  assert.equal(parseContentDispositionFilename('inline'), null);
});

test('inferFilename resolves from header, url path, or mime fallback', () => {
  assert.equal(
    inferFilename('https://cdn.example.com/stream?id=42', 'attachment; filename="clip.mp4"', 'video/mp4'),
    'clip.mp4'
  );
  assert.equal(
    inferFilename('https://cdn.example.com/assets/album%20track.mp3', null, 'audio/mpeg'),
    'album track.mp3'
  );
  assert.equal(
    inferFilename('https://cdn.example.com/download', null, 'application/pdf'),
    'download.pdf'
  );
});

test('classifyMediaCategory distinguishes video, movie, music, and file', () => {
  assert.equal(classifyMediaCategory('video/mp4', 'nature-clip.mp4', 12_000_000), 'video');
  assert.equal(classifyMediaCategory('video/mp4', 'dunes-1080p-bluray.mp4', 12_000_000), 'movie');
  assert.equal(classifyMediaCategory('video/x-matroska', 'feature.mkv', 2_000_000), 'movie');
  assert.equal(classifyMediaCategory('video/mp4', 'long-stream.mp4', 200 * 1024 * 1024), 'movie');
  assert.equal(classifyMediaCategory('audio/mpeg', 'track.mp3', 4_500_000), 'music');
  assert.equal(classifyMediaCategory('application/zip', 'archive.zip', 1_000_000), 'file');
});

test('formatting helpers render crisp tabular values', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(25 * 1024 * 1024), '25.0 MB');
  assert.equal(formatBytes(null), 'Unknown size');
  assert.equal(formatSpeed(2 * 1024 * 1024), '2.0 MB/s');
  assert.equal(formatEta(10 * 1024 * 1024, 2 * 1024 * 1024), '5s');
  assert.equal(replaceExtension('video-reel.mp4', 'mp3'), 'video-reel.mp3');
  assert.equal(extractExtension('archive.tar.gz', null), 'gz');
});

test('parseBatchUrls extracts unique valid http/https links from pasted text', () => {
  const raw = `
    https://example.com/a.mp4
    invalid-link
    cdn.example.org/b.mp3, https://example.com/a.mp4
    ftp://ignored.org/file.zip
  `;
  assert.deepEqual(parseBatchUrls(raw), [
    'https://example.com/a.mp4',
    'https://cdn.example.org/b.mp3',
  ]);
});
