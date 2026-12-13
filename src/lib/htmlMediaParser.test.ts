import test from 'node:test';
import assert from 'node:assert/strict';
import { extractMediaFromHtml } from './htmlMediaParser.ts';

test('extractMediaFromHtml discovers OpenGraph, video/audio tags, and downloadable anchors', () => {
  const html = `
    <!doctype html>
    <html>
      <head>
        <title>Studio Media Showcase</title>
        <meta property="og:title" content="Ocean Horizon Film" />
        <meta property="og:image" content="/posters/ocean.jpg" />
        <meta property="og:video:secure_url" content="https://cdn.example.com/film-1080p.mp4" />
      </head>
      <body>
        <video controls>
          <source src="/media/behind-scenes.webm" type="video/webm" />
        </video>
        <audio src="https://cdn.example.com/soundtrack.mp3"></audio>
        <a href="/files/press-kit.zip">Download Press Kit</a>
        <a href="/about-us">About Us</a>
        <a href="javascript:alert(1)">Bad Link</a>
      </body>
    </html>
  `;

  const result = extractMediaFromHtml(html, 'https://media.example.com/showcase/page.html');
  assert.equal(result.pageTitle, 'Ocean Horizon Film');
  assert.equal(result.previewImageUrl, 'https://media.example.com/posters/ocean.jpg');

  const urls = result.links.map((item) => item.url);
  assert.deepEqual(urls, [
    'https://cdn.example.com/film-1080p.mp4',
    'https://media.example.com/media/behind-scenes.webm',
    'https://cdn.example.com/soundtrack.mp3',
    'https://media.example.com/files/press-kit.zip',
  ]);

  assert.equal(result.links[0]?.category, 'movie');
  assert.equal(result.links[1]?.category, 'video');
  assert.equal(result.links[2]?.category, 'music');
  assert.equal(result.links[3]?.category, 'file');
});
