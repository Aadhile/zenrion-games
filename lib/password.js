// lib/password.js
//
// Password hashing is intentionally done CORRECTLY here (salted scrypt,
// built into Node's crypto module). This project is meant to demonstrate
// six specific, clearly-labelled vulnerabilities — it's not a showcase of
// "everything insecure," so the parts that aren't part of the lesson are
// built the right way to avoid muddying the demo.

const crypto = require('crypto');

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(plain, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = crypto.scryptSync(plain, salt, 64).toString('hex');
  const hashBuf = Buffer.from(hash, 'hex');
  const candidateBuf = Buffer.from(candidate, 'hex');
  return (
    hashBuf.length === candidateBuf.length &&
    crypto.timingSafeEqual(hashBuf, candidateBuf)
  );
}

module.exports = { hashPassword, verifyPassword };
