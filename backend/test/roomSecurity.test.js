const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateRoomInput,
  hashRoomPassword,
  verifyRoomPassword,
  canCreateIdolRoom,
} = require('../src/utils/roomSecurity');

test('room input is bounded and private passwords are required to be strong enough', () => {
  assert.equal(validateRoomInput({ name: '  Music  ', roomType: 'music' }), null);
  assert.match(validateRoomInput({ name: ' ', roomType: 'general' }), /name/);
  assert.match(validateRoomInput({ name: 'x', roomType: 'unknown' }), /type/);
  assert.match(validateRoomInput({ name: 'x', isPrivate: true, password: 'short' }), /password/);
  assert.match(validateRoomInput({ name: 'x', isPrivate: false, password: 'long-enough' }), /private/);
  assert.equal(validateRoomInput({ name: 'x', isPrivate: true, password: 'long-enough' }), null);
});

test('room passwords are salted, stored as scrypt hashes, and compared safely', async () => {
  const first = await hashRoomPassword('a-private-room-secret');
  const second = await hashRoomPassword('a-private-room-secret');
  assert.match(first, /^scrypt\$/);
  assert.notEqual(first, second);
  assert.equal(await verifyRoomPassword('a-private-room-secret', first), true);
  assert.equal(await verifyRoomPassword('wrong-password', first), false);
  assert.equal(await verifyRoomPassword('x'.repeat(129), first), false);
  assert.equal(await verifyRoomPassword('a-private-room-secret', 'invalid'), false);
});

test('Idol rooms require a verified creator account, not a user-supplied flag', () => {
  assert.equal(canCreateIdolRoom({ role: 'creator', is_verified: true }), true);
  assert.equal(canCreateIdolRoom({ role: 'creator', is_verified: false }), false);
  assert.equal(canCreateIdolRoom({ role: 'user', is_verified: true }), false);
});
