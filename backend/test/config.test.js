const test = require('node:test');
const assert = require('node:assert/strict');

test('TURN URLs are parsed without leaking unset credentials', () => {
  const previous = { TURN_URLS: process.env.TURN_URLS, TURN_USERNAME: process.env.TURN_USERNAME, TURN_CREDENTIAL: process.env.TURN_CREDENTIAL };
  process.env.TURN_URLS = 'turn:one.example:3478, turn:two.example:5349';
  delete process.env.TURN_USERNAME;
  delete process.env.TURN_CREDENTIAL;
  delete require.cache[require.resolve('../src/config')];
  const { getIceServers } = require('../src/config');
  assert.deepEqual(getIceServers(), [{ urls: ['turn:one.example:3478', 'turn:two.example:5349'] }]);
  Object.entries(previous).forEach(([key, value]) => value === undefined ? delete process.env[key] : process.env[key] = value);
});

test('production validation rejects missing database and weak JWT settings', () => {
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    JWT_SECRET: process.env.JWT_SECRET,
    CORS_ORIGINS: process.env.CORS_ORIGINS,
  };
  process.env.NODE_ENV = 'production';
  delete process.env.DATABASE_URL;
  process.env.JWT_SECRET = 'too-short';
  process.env.CORS_ORIGINS = 'https://example.invalid';
  delete require.cache[require.resolve('../src/config')];
  const { validateProductionConfig } = require('../src/config');
  assert.throws(validateProductionConfig, /DATABASE_URL/);
  Object.entries(previous).forEach(([key, value]) => value === undefined ? delete process.env[key] : process.env[key] = value);
  delete require.cache[require.resolve('../src/config')];
});
