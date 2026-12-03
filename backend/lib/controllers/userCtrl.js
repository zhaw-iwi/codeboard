'use strict';

/**
 * Created by haches on 7/7/14.
 *
 * Controller for the users.
 */

const db = require('../models');
const userSrv = require('../services/userSrv.js');
const coboUtil = require('../util.js');
const logSrv = require('../services/logSrv.js');
const { logRequestError } = require('../logger.js');

const profileFields = ['emailPublic', 'name', 'url', 'institution', 'location'];

const getUser = async (req, res) => {
  try {
    const user = await userSrv.getUser(req.params.username, ['username', ...profileFields]);
    if (!user) return res.status(404).json({ message: 'User does not exist.' });
    res.status(200).json(user);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while loading the user.' });
  }
};

/**
 * Updates the public profile of a user.
 * Assumes: user is authenticated and the user himself (route)
 */
const putUserSettings = async (req, res) => {
  // Public profile fields only
  const data = {};
  for (const field of profileFields) {
    const value = req.body?.[field] || null;
    if (value !== null && typeof value !== 'string') return res.status(400).json({ message: `Invalid ${field}.` });
    data[field] = value;
  }

  const isValidUrl = !data.url || /^https?:\/\/\S+$/i.test(data.url);
  if (!isValidUrl) return res.status(400).json({ message: 'Invalid URL.' });
  const isValidEmail = !data.emailPublic || /^\S+@\S+\.\S+$/.test(data.emailPublic);
  if (!isValidEmail) return res.status(400).json({ message: 'Invalid email address.' });

  try {
    const user = await db.User.findOne({ where: { username: req.params.username } });
    if (!user) return res.status(404).json({ message: 'User does not exist.' });

    await user.update(data);
    logSrv.addPageLog(logSrv.events.updateUserProfileEvent(req));
    res.status(200).json({ message: 'User settings saved.' });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while updating the user settings.' });
  }
};

/**
 * Updates the password of a user.
 * Assumes: user is authenticated and thus username available in req.user.username
 */
const putPassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  const isValidInput =
    typeof currentPassword === 'string' && typeof newPassword === 'string' && newPassword.length >= 8;
  if (!isValidInput) {
    return res.status(400).json({ message: 'The new password must be at least 8 characters long.' });
  }

  try {
    const usr = await db.User.findOne({
      where: { username: req.user.username },
      attributes: ['id', 'password', 'salt'],
    });
    if (!usr) return res.status(404).json({ message: 'User does not exist.' });

    const isPasswordCorrect = coboUtil.verifyPassword(currentPassword, usr.password, usr.salt);
    if (!isPasswordCorrect) return res.status(403).json({ message: 'Incorrect current password.' });

    usr.password = newPassword;
    await usr.save();
    res.status(200).json({ message: 'Password has been changed.' });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while changing the password.' });
  }
};

module.exports = {
  getUser,
  putUserSettings,
  putPassword,
};
