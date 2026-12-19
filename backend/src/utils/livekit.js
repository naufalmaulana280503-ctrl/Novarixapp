const crypto = require('crypto');
const { AccessToken } = require('livekit-server-sdk');

const LIVE_ROOM_PREFIX = 'novarix-live-';

const getLiveKitServerUrl = (value) => {
  const url = new URL(value);
  if (url.protocol === 'wss:') url.protocol = 'https:';
  if (url.protocol === 'ws:') url.protocol = 'http:';
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('LIVEKIT_URL must use the ws, wss, http, or https protocol.');
  }
  return url.toString().replace(/\/$/, '');
};

const normalizeLiveMetadata = (value, ownerTag, hostIdentity, now = new Date()) => {
  const title = typeof value?.title === 'string' ? value.title.trim() : '';
  const category = typeof value?.category === 'string' ? value.category.trim() : '';
  if (!title || title.length > 120 || /[\u0000-\u001f\u007f]/.test(title)) return null;
  if (category.length > 50 || /[\u0000-\u001f\u007f]/.test(category)) return null;
  return {
    ownerTag,
    hostIdentity,
    title,
    category: category || 'General',
    startedAt: now.toISOString(),
  };
};

const parseLiveMetadata = (value) => {
  try {
    const metadata = JSON.parse(value || '');
    if (
      !metadata
      || typeof metadata.ownerTag !== 'string'
      || !/^[a-f0-9]{64}$/.test(metadata.ownerTag)
      || typeof metadata.hostIdentity !== 'string'
      || !/^host-[a-f0-9-]{36}$/.test(metadata.hostIdentity)
      || typeof metadata.title !== 'string'
      || !metadata.title
      || typeof metadata.category !== 'string'
      || !metadata.category
      || !Number.isFinite(Date.parse(metadata.startedAt))
    ) return null;
    return {
      ownerTag: metadata.ownerTag,
      hostIdentity: metadata.hostIdentity,
      title: metadata.title,
      category: metadata.category,
      startedAt: new Date(metadata.startedAt).toISOString(),
    };
  } catch {
    return null;
  }
};

const createOwnerTag = (apiSecret, room, userId) => crypto
  .createHmac('sha256', apiSecret)
  .update(`${room}:${String(userId)}`)
  .digest('hex');

const ownerTagMatches = (actual, expected) => {
  if (typeof actual !== 'string' || typeof expected !== 'string') return false;
  const actualBytes = Buffer.from(actual, 'hex');
  const expectedBytes = Buffer.from(expected, 'hex');
  return actualBytes.length === 32
    && expectedBytes.length === 32
    && crypto.timingSafeEqual(actualBytes, expectedBytes);
};

const createParticipantToken = async ({ apiKey, apiSecret, identity, room, role }) => {
  const token = new AccessToken(apiKey, apiSecret, {
    identity,
    name: String(identity),
    ttl: '10m',
    metadata: JSON.stringify({ role }),
  });
  token.addGrant({
    roomJoin: true,
    room,
    canPublish: role === 'host',
    canSubscribe: true,
    canPublishData: role === 'host',
  });
  return token.toJwt();
};

module.exports = {
  LIVE_ROOM_PREFIX,
  getLiveKitServerUrl,
  normalizeLiveMetadata,
  parseLiveMetadata,
  createOwnerTag,
  ownerTagMatches,
  createParticipantToken,
};
