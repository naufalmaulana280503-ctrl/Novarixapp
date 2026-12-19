const test = require('node:test');
const assert = require('node:assert/strict');
const createRateLimit = require('../src/middleware/rateLimit');

test('rate limiter allows the configured count then returns 429', () => {
  const limit = createRateLimit({ windowMs: 60_000, max: 1, message: { message: 'slow down' } });
  const call = () => {
    let nextCalled = false;
    let statusCode = 200;
    let body;
    const response = {
      setHeader() {},
      status(code) { statusCode = code; return this; },
      json(value) { body = value; return this; },
    };
    limit({ ip: 'test-user' }, response, () => { nextCalled = true; });
    return { nextCalled, statusCode, body };
  };
  assert.equal(call().nextCalled, true);
  assert.deepEqual(call(), { nextCalled: false, statusCode: 429, body: { message: 'slow down' } });
});
