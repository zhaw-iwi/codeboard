/**
 * Created by haches on 7/7/14.
 *
 * The controler that holds all the logic
 * related to users.
 *
 */

const db = require('../models');
const userSrv = require('../services/userSrv.js');
const coboUtil = require('../util.js');
const logSrv = require('../services/logSrv.js');

const profileFields = ['emailPublic', 'name', 'url', 'institution', 'location'];

const getUser = async function (req, res) {
  try {
    const user = await userSrv.getUser(req.params.username, ['username', ...profileFields]);
    if (!user) return res.status(404).json({ message: 'User does not exist.' });
    res.status(200).json(user);
  } catch (err) {
    console.log('Error while loading user: ', { error: err.message });
    res.status(500).json({ message: 'Error while loading the user.' });
  }
};

const putUserSettings = async function (req, res) {
  // Public profile fields only
  const data = {};
  for (const field of profileFields) {
    const value = req.body?.[field] || null;
    if (value !== null && typeof value !== 'string') return res.status(400).json({ msg: `Invalid ${field}.` });
    data[field] = value;
  }

  if (data.url && !/^https?:\/\/\S+$/i.test(data.url)) return res.status(400).json({ msg: 'Invalid URL.' });
  if (data.emailPublic && !/^\S+@\S+\.\S+$/.test(data.emailPublic)) {
    return res.status(400).json({ msg: 'Invalid email address.' });
  }

  try {
    const user = await db.User.findOne({ where: { username: req.params.username } });
    if (!user) return res.status(404).json({ message: 'User does not exist.' });

    await user.update(data);
    logSrv.addPageLog(logSrv.events.updateUserProfileEvent(req));
    res.status(200).json({ msg: 'User ' + user.username + ' updated successfully' });
  } catch (err) {
    console.log('Error while updating user settings: ', { error: err.message });
    res.status(500).json({ msg: 'Error updating the user settings.' });
  }
};

/**
 * Updates the password of a user.
 * Assumes: user is authenticated and thus username available in req.user.username
 */
const putPassword = async function (req, res) {
  const { currentPassword, newPassword } = req.body ?? {};

  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8) {
    return res.status(400).json({ msg: 'The new password must be at least 8 characters long.' });
  }

  try {
    const usr = await db.User.findOne({
      where: { username: req.user.username },
      attributes: ['id', 'password', 'salt'],
    });
    if (!usr) return res.status(404).json({ msg: 'User does not exist.' });

    const isPasswordCorrect = coboUtil.verifyPassword(currentPassword, usr.password, usr.salt);
    if (!isPasswordCorrect) {
      return res.status(403).json({ msg: 'Incorrect current password.' });
    }

    usr.password = newPassword;
    await usr.save();
    res.status(200).json({ msg: 'Password has been changed.' });
  } catch (err) {
    console.log('Error while changing the password: ', { error: err.message });
    res.status(500).json({ msg: 'Error while changing the password.' });
  }
};

module.exports = {
  getUser,
  putUserSettings,
  putPassword,
};
