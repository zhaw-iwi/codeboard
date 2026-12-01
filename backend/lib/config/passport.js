/**
 * Created by haches on 7/8/14.
 *
 * Passport strategies and the (de)serialization of the session user
 */

'use strict';

const { Op } = require('sequelize');
const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const db = require('../models');
const util = require('../util.js');
const ltiSrv = require('../services/ltiSrv.js');

const userAttributes = ['id', 'username', 'email', 'role', 'password', 'salt'];

const toSessionUser = (user) => ({ id: user.id, username: user.username, email: user.email, role: user.role });

// the session stores the user id only
passport.serializeUser((user, cb) => cb(null, user.id));

passport.deserializeUser(async (id, cb) => {
  let user;
  try {
    user = await db.User.findByPk(id, { attributes: ['id', 'username', 'email', 'role'] });
  } catch (err) {
    return cb(err);
  }
  cb(null, user);
});

/**
 * Login of registered users with username or email
 * @author Janick Michot
 */
passport.use(
  'local',
  new LocalStrategy(async (username, password, cb) => {
    let user;
    let isPasswordCorrect = false;
    try {
      user = await db.User.scope('nonLtiUser').findOne({
        attributes: userAttributes,
        where: { [Op.or]: [{ username }, { email: username }] },
      });
      isPasswordCorrect = user !== null && util.verifyPassword(password, user.password, user.salt);
    } catch (err) {
      return cb(err);
    }
    if (!user) return cb(null, false, { message: 'User is not registered.' });
    if (!isPasswordCorrect) return cb(null, false, { message: 'Incorrect password' });
    cb(null, toSessionUser(user));
  }),
);

/**
 * Login of LTI users, only within an authorized LTI request
 * @author Janick Michot
 */
passport.use(
  'lti-strategy',
  new LocalStrategy(
    {
      usernameField: 'user_id',
      passwordField: 'lis_person_sourcedid',
      passReqToCallback: true,
    },
    async (req, username, lisPersonSourcedid, cb) => {
      let isAuthorizedLtiRequest;
      let user = null;
      let isPasswordCorrect = false;
      try {
        isAuthorizedLtiRequest = await ltiSrv.isRequestAuthorized(req);
        if (isAuthorizedLtiRequest) {
          user = await db.User.scope('ltiUser').findOne({ attributes: userAttributes, where: { username } });
        }
        if (user) {
          const password = ltiSrv.generatePasswordFromLtiData(lisPersonSourcedid);
          isPasswordCorrect = util.verifyPassword(password, user.password, user.salt);
        }
      } catch (err) {
        return cb(err);
      }
      if (!isAuthorizedLtiRequest) {
        console.log('LTI users can only be logged in in the context of an LTI request.');
        return cb(null, false, { message: 'LTI users can only be logged in in the context of an LTI request.' });
      }
      if (!user) {
        console.log('LTI user is not registered.');
        return cb(null, false, { message: 'User is not registered.' });
      }
      if (!isPasswordCorrect) {
        console.log('Incorrect password of LTI user.');
        return cb(null, false, { message: 'Incorrect password' });
      }
      cb(null, toSessionUser(user));
    },
  ),
);
