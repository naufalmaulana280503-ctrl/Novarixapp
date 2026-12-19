const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const ROOM_TYPES = new Set(['general', 'music', 'idol']);

const validateRoomInput = ({ name, roomType = 'general', isPrivate = false, password } = {}) => {
  if (typeof name !== 'string' || name.trim().length < 1 || name.trim().length > 50) {
    return 'Room name must be between 1 and 50 characters';
  }
  if (!ROOM_TYPES.has(roomType)) return 'Invalid room type';
  if (typeof isPrivate !== 'boolean') return 'Room privacy must be boolean';
  if (password != null && password !== '') {
    if (!isPrivate) return 'A room password can only be used for a private room';
    if (typeof password !== 'string' || password.length < 8 || password.length > 128
      || Buffer.byteLength(password, 'utf8') > 128) {
      return 'Room password must be 8 to 128 characters';
    }
  }
  return null;
};

const hashRoomPassword = async (password) => {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`;
};

const verifyRoomPassword = async (password, encodedHash) => {
  if (typeof password !== 'string' || password.length > 128 || Buffer.byteLength(password, 'utf8') > 128
    || typeof encodedHash !== 'string') return false;
  const [scheme, saltText, keyText, extra] = encodedHash.split('$');
  if (scheme !== 'scrypt' || !saltText || !keyText || extra) return false;
  try {
    const salt = Buffer.from(saltText, 'base64url');
    const expected = Buffer.from(keyText, 'base64url');
    if (salt.length !== 16 || expected.length !== 64) return false;
    const actual = await scrypt(password, salt, expected.length);
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
};

const canCreateIdolRoom = (user) => user?.role === 'creator' && user?.is_verified === true;

module.exports = { ROOM_TYPES, validateRoomInput, hashRoomPassword, verifyRoomPassword, canCreateIdolRoom };
