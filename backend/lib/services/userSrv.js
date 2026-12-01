/**
 * Created by haches on 7/27/14.
 *
 * This service module provides a number of
 * utility functions for user data stored
 * in the database.
 */

'use strict';

const db = require('../models');

/**
 * Returns the user with the given username, null if there's none.
 * @param username
 * @param attributes the attributes of the user to load
 * @returns {Promise<Model|null>}
 */
const getUser = async (username, attributes = ['id', 'username', 'role', 'email']) =>
  db.User.findOne({ where: { username }, attributes });

/**
 * Sets the password and email of an LTI user, without checking the current password.
 * @param username
 * @param password the new password
 * @param email
 * @returns {Promise<Model|null>} the user, null if there's none
 */
const updateLtiUsers = async (username, password, email) => {
  const user = await db.User.findOne({ where: { username }, attributes: ['id', 'password'] });
  if (user === null) {
    return null;
  }
  user.password = password;
  user.email = email;
  await user.save();
  return user;
};

module.exports = {
  getUser,
  updateLtiUsers,
};
