'use strict';

/**
 * Created by haches on 7/10/14.
 *
 * Controller for the authentication, in particular login and logout.
 */

const passport = require('passport');
const logSrv = require('../services/logSrv.js');
const userSrv = require('../services/userSrv.js');
const ltiSrv = require('../services/ltiSrv.js');
const { logRequestError } = require('../logger.js');

const login = (req, res, next) => {
  passport.authenticate('local', (err, user) => {
    if (err) {
      logRequestError(req, err);
      return res.status(500).json({ message: 'Error while logging in.' });
    }

    if (!user) {
      logSrv.addPageLog(logSrv.events.failedSigninEvent(req));
      return res.status(401).json({ message: 'Wrong username or password.', authenticated: false });
    }

    req.logIn(user, (err) => {
      if (err) {
        logRequestError(req, err);
        return res.status(500).json({ message: 'Error while logging in.' });
      }
      logSrv.addPageLog(logSrv.events.signinEvent(req, user.username));
      res.status(200).json({ username: user.username, authenticated: true });
    });
  })(req, res, next);
};

const logout = (req, res) => {
  logSrv.addPageLog(logSrv.events.signoutEvent(req));
  req.logout((err) => {
    if (err) {
      logRequestError(req, err);
      return res.status(500).json({ message: 'Error while logging out.' });
    }
    res.status(200).json({ message: 'Successfully logged out.' });
  });
};

const isAuthenticated = (req, res) => {
  if (req.isAuthenticated()) {
    return res.status(200).json({ id: req.user.id, username: req.user.username, role: req.user.role });
  }
  res.status(401).json({ message: 'The user is not authenticated.' });
};

/**
 * Tries to authenticate an LTI user, otherwise calls the next route.
 *
 * @author Janick Michot
 * @param req
 * @param res
 * @param next
 */
const authenticateLtiUserElseNextRoute = (req, res, next) => {
  passport.authenticate('lti-strategy', (err, user) => {
    if (err) {
      logRequestError(req, err);
      return next('route');
    }

    if (!user) {
      logSrv.addPageLog(logSrv.events.failedLtiSigninEvent(req));
      return next('route');
    }

    req.logIn(user, (err) => {
      if (err) {
        logRequestError(req, err);
        return next('route');
      }
      logSrv.addPageLog(logSrv.events.LtiSigninEvent(req, user.username));
      next();
    });
  })(req, res, next);
};

/**
 * Updates the password of an LTI user that was found by its 'user_id' but whose
 * 'lis_person_sourcedid' changed (e.g. after Moodle changes).
 * Assumes: the user exists
 * @param req
 * @param res
 * @param next
 */
const updateLtiUserPassword = async (req, res, next) => {
  const userId = req.body.user_id;
  const lisPersonSourcedid = req.body.lis_person_sourcedid;
  if (typeof lisPersonSourcedid !== 'string') {
    return res.status(400).json({ message: 'The LTI request has no lis_person_sourcedid.' });
  }

  try {
    const password = ltiSrv.generatePasswordFromLtiData(lisPersonSourcedid);
    const user = await userSrv.updateLtiUsers(userId, password, lisPersonSourcedid);
    if (!user) {
      console.log('Could not change the LTI user password. User: ' + userId);
      return res.status(401).json({ message: 'The LTI login failed.', authenticated: false });
    }
    next();
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while updating the LTI user.' });
  }
};

module.exports = {
  login,
  logout,
  isAuthenticated,
  authenticateLtiUserElseNextRoute,
  updateLtiUserPassword,
};
