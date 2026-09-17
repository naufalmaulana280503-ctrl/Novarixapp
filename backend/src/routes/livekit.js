const express = require('express');
const { AccessToken } = require('livekit-server-sdk');
const { authenticate } = require('../middleware/auth');
const { config } = require('../config');

const router = express.Router();

router.post('/token', authenticate, async (req, res) => {
  if (!config.livekitUrl || !config.livekitApiKey || !config.livekitApiSecret) {
    return res.status(503).json({
      message: 'LiveKit belum dikonfigurasi di backend',
      code: 'LIVEKIT_NOT_CONFIGURED',
    });
  }

  const room = typeof req.body?.room === 'string' ? req.body.room.trim() : '';
  if (!room || !/^[a-zA-Z0-9:_-]{1,128}$/.test(room)) {
    return res.status(400).json({ message: 'Nama room LiveKit tidak valid', code: 'INVALID_ROOM' });
  }

  const identity = String(req.userId || '').trim();
  if (!identity) {
    return res.status(401).json({ message: 'Identitas pengguna tidak tersedia', code: 'AUTH_ID_MISSING' });
  }

  const token = new AccessToken(config.livekitApiKey, config.livekitApiSecret, {
    identity,
    name: identity,
    ttl: '10m',
  });
  token.addGrant({
    roomJoin: true,
    room,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  return res.json({ url: config.livekitUrl, token: await token.toJwt() });
});

module.exports = router;
