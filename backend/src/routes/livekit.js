const crypto = require('crypto');
const express = require('express');
const { RoomServiceClient } = require('livekit-server-sdk');
const { authenticate } = require('../middleware/auth');
const createRateLimit = require('../middleware/rateLimit');
const { config } = require('../config');
const {
  LIVE_ROOM_PREFIX,
  getLiveKitServerUrl,
  normalizeLiveMetadata,
  parseLiveMetadata,
  createOwnerTag,
  ownerTagMatches,
  createParticipantToken,
} = require('../utils/livekit');

const router = express.Router();
const configured = () => Boolean(config.livekitUrl && config.livekitApiKey && config.livekitApiSecret);
const roomService = () => new RoomServiceClient(getLiveKitServerUrl(config.livekitUrl), config.livekitApiKey, config.livekitApiSecret);
const configurationError = (res) => res.status(503).json({
  message: 'Live streaming is unavailable. Configure LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET on the backend.',
  code: 'LIVEKIT_NOT_CONFIGURED',
});
const liveRoomName = (value) => typeof value === 'string'
  && value.startsWith(LIVE_ROOM_PREFIX)
  && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
const hostStartLimit = createRateLimit({
  windowMs: 10 * 60 * 1000,
  max: 3,
  message: { message: 'Too many live streams started. Try again later.', code: 'LIVE_RATE_LIMITED' },
  keyGenerator: (req) => req.userId,
});
const tokenLimit = createRateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { message: 'Too many live room token requests. Try again later.', code: 'LIVE_RATE_LIMITED' },
  keyGenerator: (req) => req.userId,
});
const activeListLimit = createRateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: { message: 'Too many active stream requests. Try again shortly.', code: 'LIVE_RATE_LIMITED' },
});
const endLimit = createRateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { message: 'Too many live end requests. Try again shortly.', code: 'LIVE_RATE_LIMITED' },
  keyGenerator: (req) => req.userId,
});

router.get('/active', authenticate, activeListLimit, async (_req, res) => {
  if (!configured()) return configurationError(res);
  try {
    const service = roomService();
    const rooms = await service.listRooms();
    const streams = (await Promise.all(rooms
      .filter((room) => liveRoomName(room.name) && Number(room.numParticipants) > 0)
      .map(async (room) => {
        const metadata = parseLiveMetadata(room.metadata);
        if (!metadata) return null;
        const participants = await service.listParticipants(room.name);
        const hostPublishing = participants.some((participant) => (
          participant.identity === metadata.hostIdentity && Array.isArray(participant.tracks) && participant.tracks.length > 0
        ));
        if (!hostPublishing) return null;
        return {
          id: room.name,
          room: room.name,
          title: metadata.title,
          category: metadata.category,
          startedAt: metadata.startedAt,
          host: 'Creator',
          viewers: Math.max(0, Number(room.numParticipants || 0) - 1),
        };
      })))
      .filter(Boolean)
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
    return res.json({ streams });
  } catch {
    return res.status(503).json({ message: 'Active live streams are temporarily unavailable.', code: 'LIVEKIT_UNAVAILABLE' });
  }
});

router.post('/host', authenticate, hostStartLimit, async (req, res) => {
  if (!configured()) return configurationError(res);
  const hostId = String(req.userId || '').trim();
  if (!hostId) return res.status(401).json({ message: 'Authenticated user identity is required.', code: 'AUTH_ID_MISSING' });
  const room = `${LIVE_ROOM_PREFIX}${crypto.randomUUID()}`;
  const hostIdentity = `host-${crypto.randomUUID()}`;
  const metadata = normalizeLiveMetadata(req.body, createOwnerTag(config.livekitApiSecret, room, hostId), hostIdentity);
  if (!metadata) {
    return res.status(400).json({
      message: 'Provide a title (up to 120 characters) and a category (up to 50 characters).',
      code: 'INVALID_LIVE_METADATA',
    });
  }

  let service;
  try {
    service = roomService();
    await service.createRoom({
      name: room,
      metadata: JSON.stringify(metadata),
      emptyTimeout: 45,
      departureTimeout: 20,
      maxParticipants: 1000,
    });
    const token = await createParticipantToken({
      apiKey: config.livekitApiKey,
      apiSecret: config.livekitApiSecret,
      identity: hostIdentity,
      room,
      role: 'host',
    });
    return res.status(201).json({
      url: config.livekitUrl,
      token,
      stream: { id: room, room, title: metadata.title, category: metadata.category, startedAt: metadata.startedAt },
    });
  } catch {
    try { if (service) await service.deleteRoom(room); } catch { /* best-effort cleanup */ }
    return res.status(503).json({ message: 'Unable to create a LiveKit room right now.', code: 'LIVEKIT_UNAVAILABLE' });
  }
});

// Viewer tokens are subscribe-only. Clients cannot select the role or claim a host token.
router.post('/token', authenticate, tokenLimit, async (req, res) => {
  if (!configured()) return configurationError(res);
  const room = typeof req.body?.room === 'string' ? req.body.room.trim() : '';
  if (!liveRoomName(room)) {
    return res.status(400).json({ message: 'Live room name is invalid.', code: 'INVALID_ROOM' });
  }
  try {
    const service = roomService();
    const [liveRoom] = await service.listRooms([room]);
    const metadata = liveRoom?.name === room ? parseLiveMetadata(liveRoom.metadata) : null;
    if (!metadata) {
      return res.status(404).json({ message: 'This live stream is no longer active.', code: 'LIVE_NOT_FOUND' });
    }
    const participants = await service.listParticipants(room);
    const hostPublishing = participants.some((participant) => (
      participant.identity === metadata.hostIdentity && Array.isArray(participant.tracks) && participant.tracks.length > 0
    ));
    if (!hostPublishing) {
      return res.status(404).json({ message: 'This live stream is no longer active.', code: 'LIVE_NOT_FOUND' });
    }
    const token = await createParticipantToken({
      apiKey: config.livekitApiKey,
      apiSecret: config.livekitApiSecret,
      identity: `viewer-${String(req.userId)}-${crypto.randomUUID()}`,
      room,
      role: 'viewer',
    });
    return res.json({ url: config.livekitUrl, token });
  } catch {
    return res.status(503).json({ message: 'Unable to join this LiveKit room right now.', code: 'LIVEKIT_UNAVAILABLE' });
  }
});

router.post('/:room/end', authenticate, endLimit, async (req, res) => {
  if (!configured()) return configurationError(res);
  const room = req.params.room;
  if (!liveRoomName(room)) {
    return res.status(400).json({ message: 'Live room name is invalid.', code: 'INVALID_ROOM' });
  }
  try {
    const service = roomService();
    const [liveRoom] = await service.listRooms([room]);
    const metadata = liveRoom?.name === room ? parseLiveMetadata(liveRoom.metadata) : null;
    if (!metadata) return res.status(404).json({ message: 'This live stream is no longer active.', code: 'LIVE_NOT_FOUND' });
    const expectedOwnerTag = createOwnerTag(config.livekitApiSecret, room, req.userId);
    if (!ownerTagMatches(metadata.ownerTag, expectedOwnerTag)) {
      return res.status(403).json({ message: 'Only the stream host may end this live.', code: 'LIVE_HOST_REQUIRED' });
    }
    await service.deleteRoom(room);
    return res.json({ ended: true });
  } catch {
    return res.status(503).json({ message: 'Unable to end this LiveKit room right now.', code: 'LIVEKIT_UNAVAILABLE' });
  }
});

module.exports = router;
