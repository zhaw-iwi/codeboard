/**
 * Created by hce on 7/10/14.
 *
 * Password hashing
 */

const crypto = require('crypto');

const getSalt = () => crypto.randomBytes(16).toString('base64');

/**
 * Returns the hash of a password, or '' without password or salt.
 * @param aPassword the password in clear text
 * @param aSalt the salt used for the hashing
 * @return the hashed password
 */
const getEncryptedPassword = (aPassword, aSalt) => {
  if (!aPassword || !aSalt) return '';
  return crypto.pbkdf2Sync(aPassword, aSalt, 10000, 64, 'sha512').toString('base64');
};

/**
 * Verifies a password against its hash.
 * @param aPasswordClearText the password in clear text
 * @param aHashedPassword the password hash
 * @param aSalt the salt used to hash the password
 * @return {boolean} true if the password matches the hash
 */
const verifyPassword = (aPasswordClearText, aHashedPassword, aSalt) =>
  getEncryptedPassword(aPasswordClearText, aSalt) === aHashedPassword;

module.exports = {
  getSalt,
  getEncryptedPassword,
  verifyPassword,
};
