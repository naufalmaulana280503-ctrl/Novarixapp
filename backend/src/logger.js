const crypto = require('crypto');

const requestId = (req) => {
  const supplied = String(req.get('X-Request-ID') || '');
  return /^[A-Za-z0-9._-]{1,100}$/.test(supplied) ? supplied : crypto.randomUUID();
};

const log = (level, message, fields = {}) => {
  const safe = { level, message, time: new Date().toISOString(), ...fields };
  // Never include authorization headers, request bodies, tokens, or message content.
  process.stdout.write(`${JSON.stringify(safe)}\n`);
};

const requestLogger = (req, res, next) => {
  const id = requestId(req);
  req.requestId = id;
  res.setHeader('X-Request-ID', id);
  const started = Date.now();
  res.on('finish', () => log('info', 'http_request', {
    requestId: id, method: req.method, route: req.route?.path || req.path,
    status: res.statusCode, durationMs: Date.now() - started,
  }));
  next();
};

module.exports = { log, requestLogger };
