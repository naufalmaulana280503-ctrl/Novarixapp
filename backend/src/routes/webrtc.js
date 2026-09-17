const express = require('express');
const { authenticate } = require('../middleware/auth');
const { getIceServers } = require('../config');

const router = express.Router();

// TURN credentials are intentionally returned only to authenticated clients.
// Prefer short-lived credentials from a TURN provider; static env credentials
// are a deployment fallback, not a security boundary.
router.get('/ice-servers', authenticate, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ iceServers: getIceServers() });
});

module.exports = router;
