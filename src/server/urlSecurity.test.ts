import test from 'node:test';
import assert from 'node:assert/strict';
import { isBlockedIpAddress, validateUrlSyntax } from './urlSecurity.ts';

test('isBlockedIpAddress blocks private, loopback, metadata, and IPv6 local addresses', () => {
  assert.equal(isBlockedIpAddress('127.0.0.1'), true);
  assert.equal(isBlockedIpAddress('10.0.0.5'), true);
  assert.equal(isBlockedIpAddress('172.16.10.4'), true);
  assert.equal(isBlockedIpAddress('192.168.1.100'), true);
  assert.equal(isBlockedIpAddress('169.254.169.254'), true);
  assert.equal(isBlockedIpAddress('::1'), true);
  assert.equal(isBlockedIpAddress('::ffff:127.0.0.1'), true);
  assert.equal(isBlockedIpAddress('fe80::1'), true);
  assert.equal(isBlockedIpAddress('fc00::1'), true);

  assert.equal(isBlockedIpAddress('8.8.8.8'), false);
  assert.equal(isBlockedIpAddress('1.1.1.1'), false);
  assert.equal(isBlockedIpAddress('93.184.216.34'), false);
});

test('validateUrlSyntax rejects local hostnames, credentials, and non-http schemes', () => {
  assert.throws(() => validateUrlSyntax('http://localhost:3000/secret'), /Local network/);
  assert.throws(() => validateUrlSyntax('http://127.0.0.1/admin'), /Private or reserved/);
  assert.throws(() => validateUrlSyntax('http://169.254.169.254/latest/meta-data/'), /Private or reserved/);
  assert.throws(() => validateUrlSyntax('ftp://example.com/file.zip'), /Only http/);
  assert.throws(() => validateUrlSyntax('https://user:pass@example.com/file.mp4'), /credentials/);

  const ok = validateUrlSyntax('https://example.com/media/video.mp4');
  assert.equal(ok.hostname, 'example.com');
});
