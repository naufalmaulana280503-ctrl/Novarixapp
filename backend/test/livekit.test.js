const test = require('node:test');
const assert = require('node:assert/strict');
const { TokenVerifier } = require('livekit-server-sdk');
const {
  normalizeLiveMetadata,
  parseLiveMetadata,
  createOwnerTag,
  ownerTagMatches,
  createParticipantToken,
  getLiveKitServerUrl,
} = require('../src/utils/livekit');

test('LiveKit server API URL uses HTTP(S) while client URLs retain WebSocket protocols', () => {
  assert.equal(getLiveKitServerUrl('wss://example.livekit.cloud'), 'https://example.livekit.cloud');
  assert.equal(getLiveKitServerUrl('ws://localhost:7880'), 'http://localhost:7880');
  assert.equal(getLiveKitServerUrl('https://example.livekit.cloud/'), 'https://example.livekit.cloud');
  assert.throws(() => getLiveKitServerUrl('ftp://example.livekit.cloud'), /protocol/);
});

test('live metadata is trimmed, bounded, and rejects control characters', () => {
  const ownerTag = 'a'.repeat(64);
  const hostIdentity = 'host-12345678-1234-1234-1234-123456789abc';
  assert.deepEqual(
    normalizeLiveMetadata({ title: '  My stream  ', category: '  Music ' }, ownerTag, hostIdentity, new Date('2026-01-01T00:00:00.000Z')),
    { ownerTag, hostIdentity, title: 'My stream', category: 'Music', startedAt: '2026-01-01T00:00:00.000Z' },
  );
  assert.equal(normalizeLiveMetadata({ title: '  ', category: 'Music' }, ownerTag, hostIdentity), null);
  assert.equal(normalizeLiveMetadata({ title: 'a'.repeat(121), category: 'Music' }, ownerTag, hostIdentity), null);
  assert.equal(normalizeLiveMetadata({ title: 'Live\nnow', category: 'Music' }, ownerTag, hostIdentity), null);
});

test('room metadata parser rejects malformed and incomplete provider metadata', () => {
  assert.equal(parseLiveMetadata('not-json'), null);
  const metadata = {
    ownerTag: 'b'.repeat(64),
    hostIdentity: 'host-12345678-1234-1234-1234-123456789abc',
    title: 'Live',
    category: 'Music',
    startedAt: '2026-01-01T00:00:00.000Z',
  };
  assert.equal(parseLiveMetadata(JSON.stringify({ ...metadata, startedAt: 'bad' })), null);
  assert.deepEqual(
    parseLiveMetadata(JSON.stringify(metadata)),
    metadata,
  );
});

test('host ownership tags are scoped to a room and cannot be confused across users', () => {
  const first = createOwnerTag('provider-secret', 'room-a', 'user-1');
  assert.equal(ownerTagMatches(first, createOwnerTag('provider-secret', 'room-a', 'user-1')), true);
  assert.equal(ownerTagMatches(first, createOwnerTag('provider-secret', 'room-a', 'user-2')), false);
  assert.equal(ownerTagMatches(first, createOwnerTag('provider-secret', 'room-b', 'user-1')), false);
  assert.equal(ownerTagMatches('not-a-tag', first), false);
});

test('only host tokens are granted publish and data permissions', async () => {
  const apiKey = 'test-api-key';
  const apiSecret = 'test-api-secret-that-is-long-enough-for-signing';
  const verifier = new TokenVerifier(apiKey, apiSecret);
  const hostToken = await createParticipantToken({ apiKey, apiSecret, identity: 'host-1', room: 'room-1', role: 'host' });
  const viewerToken = await createParticipantToken({ apiKey, apiSecret, identity: 'viewer-1', room: 'room-1', role: 'viewer' });
  const host = await verifier.verify(hostToken);
  const viewer = await verifier.verify(viewerToken);

  assert.equal(host.video.canPublish, true);
  assert.equal(host.video.canPublishData, true);
  assert.equal(host.video.canSubscribe, true);
  assert.equal(viewer.video.canPublish, false);
  assert.equal(viewer.video.canPublishData, false);
  assert.equal(viewer.video.canSubscribe, true);
  assert.equal(host.video.room, 'room-1');
  assert.equal(viewer.video.room, 'room-1');
});
