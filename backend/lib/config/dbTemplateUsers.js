/**
 * Created by Janick Michot on 14/01/20.
 *
 * Adds the default users (bot and admin) to the database if they don't exist yet.
 */

const db = require('../models');
const config = require('./config.js');

/**
 * Adds the bot user of config.avatarSettings.
 */
const addUserBot = async () => {
  const username = config.avatarSettings.name;
  const user = await db.User.findOne({ where: { username } });
  if (user === null) {
    await db.User.create({
      username,
      email: config.avatarSettings.email,
      role: 'bot',
    });
  }
};

/**
 * Adds the admin user if config.admin has an email and a password.
 */
const addUserAdmin = async () => {
  const hasAdminConfig = config.admin.email && config.admin.password;
  if (!hasAdminConfig) return;

  const user = await db.User.findOne({ where: { username: 'admin' } });
  if (user === null) {
    await db.User.create({
      username: 'admin',
      email: config.admin.email,
      role: 'admin',
      password: config.admin.password,
    });
  }
};

/**
 * Adds the missing default users.
 * @returns {Promise}
 */
const addAllUsers = async () => {
  try {
    await addUserBot();
    await addUserAdmin();
  } catch (err) {
    console.log('dbTemplateUsers.js error. Please check the default users.');
    console.log(err);
    throw err;
  }
};

module.exports = {
  addAllUsers,
};
