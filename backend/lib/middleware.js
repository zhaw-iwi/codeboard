/**
 * Created by hce on 7/11/14.
 *
 * Custom middleware used by the application
 */

const db = require('./models');
const projectSrv = require('./services/projectSrv.js');
const courseSrv = require('./services/courseSrv.js');
const ltiSrv = require('./services/ltiSrv.js');
const logSrv = require('./services/logSrv.js');
const { logRequestError } = require('./logger.js');

const forbidden = { statusCode: 403, message: 'You are not allowed to access this resource.' };

/**
 * Implementation to check if a user is authenticated.
 */
const isAuthImpl = (req, res, next, onFailUseNextRoute) => {
  if (req.isAuthenticated()) next();
  else if (onFailUseNextRoute) next('route');
  else res.sendStatus(401);
};

/**
 * Protects routes of the api from unauthenticated access.
 * Executes next() or sends a 401.
 */
const isAuth = (req, res, next) => isAuthImpl(req, res, next, false);

/**
 * Protects routes of the api from unauthenticated access.
 * Executes next() or next('route').
 */
const isAuthElseNextRoute = (req, res, next) => isAuthImpl(req, res, next, true);

/**
 * Route can only be accessed if the projectId in the route is a valid id.
 * Executes next() or sends a 404.
 */
const isValidProjectId = async (req, res, next) => {
  let isValid;
  try {
    isValid = await projectSrv.isValidProjectId(req.params.projectId);
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (isValid) {
    next();
  } else {
    logSrv.addPageLog(logSrv.events.openNonExistingProjectEvent(req));
    res.sendStatus(404);
  }
};

/**
 * Route can only be accessed if the courseId in the route is a valid id.
 * Executes next() or sends a 404.
 *
 * @author Janick Michot
 */
const isValidCourseId = async (req, res, next) => {
  let course;
  try {
    course = await db.Course.findByPk(req.params.courseId);
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (course !== null) next();
  else res.sendStatus(404);
};

/**
 * Implementation to check that the row with the id in the route param `idParam` belongs to the :projectId.
 */
const isValidProjectIdComboImpl = async (req, res, next, model, idParam) => {
  let isValidCombo;
  try {
    const row = await model.findOne({ where: { id: req.params[idParam] } });
    isValidCombo = row !== null && String(row.projectId) === req.params.projectId;
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (isValidCombo) next();
  else res.sendStatus(404);
};

/**
 * Route can only be accessed if the :submissionId exists and belongs to the :projectId.
 * Executes next() or sends a 404.
 */
const isValidProjectIdAndSubmissionIdCombo = (req, res, next) =>
  isValidProjectIdComboImpl(req, res, next, db.Submission, 'submissionId');

/**
 * Route can only be accessed if the :helpRequestId exists and belongs to the :projectId.
 * Executes next() or sends a 404.
 */
const isValidProjectIdAndHelpRequestIdCombo = (req, res, next) =>
  isValidProjectIdComboImpl(req, res, next, db.HelpRequest, 'helpRequestId');

/**
 * Route can only be accessed if the :userprojectId exists and belongs to the :projectId.
 * Executes next() or sends a 404.
 */
const isValidProjectIdAndUserprojectIdCombo = (req, res, next) =>
  isValidProjectIdComboImpl(req, res, next, db.UserProject, 'userprojectId');

/**
 * Route can only be accessed by admins.
 * Assumes: user is authenticated
 * Executes next() or sends a 403.
 */
const isAdmin = (req, res, next) => {
  if (req.user.role === 'admin') next();
  else res.status(403).json(forbidden);
};

/**
 * Route only for registered users (no LTI users).
 * Assumes: user is authenticated
 * Executes next() or sends a 403.
 */
const isRegisteredUser = (req, res, next) => {
  const isRegistered = ['user', 'admin'].includes(req.user.role);
  if (isRegistered) next();
  else res.status(403).json(forbidden);
};

/**
 * Route can only be accessed if the authenticated user is the user mentioned in the route.
 * Assumes: user is authenticated
 * Executes next() or sends a 403.
 */
const isSelf = (req, res, next) => {
  if (req.user.username === req.params.username) next();
  else res.sendStatus(403);
};

/**
 * Implementation to check if the authenticated user is an owner of the project.
 * Assumes: user is authenticated, :projectId is part of the route
 */
const isOwnerImpl = async (req, res, next, onFailUseNextRoute) => {
  let isOwner;
  try {
    isOwner = await projectSrv.isProjectOwner(req.params.projectId, req.user.username);
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (isOwner) next();
  else if (onFailUseNextRoute) next('route');
  else res.sendStatus(403);
};

/**
 * Route can only be accessed if the current user is an owner of the project.
 * Assumes: user is authenticated, :projectId is part of the route
 * Executes next() or sends a 403.
 */
const isOwner = (req, res, next) => isOwnerImpl(req, res, next, false);

/**
 * Route can only be accessed if the current user is an owner of the project.
 * Assumes: user is authenticated, :projectId is part of the route
 * Executes next() or next('route').
 */
const isOwnerElseNextRoute = (req, res, next) => isOwnerImpl(req, res, next, true);

/**
 * Route can only be accessed if the current user is a user of the project.
 * Assumes: user is authenticated, :projectId is part of the route
 * Executes next() or next('route').
 */
const isUserElseNextRoute = async (req, res, next) => {
  let isUser;
  try {
    isUser = await projectSrv.isProjectUser(req.params.projectId, req.user.username);
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (isUser) next();
  else next('route');
};

/**
 * Route can only be accessed if the project is public.
 * Assumes: user is authenticated, :projectId is part of the route
 * Executes next() or sends a 403.
 */
const isPublicProject = async (req, res, next) => {
  let isPublic;
  try {
    isPublic = await projectSrv.isPublicProject(req.params.projectId);
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (isPublic) next();
  else res.sendStatus(403);
};

/**
 * Sets the :projectId from the custom parameter `project_id` of the LTI launch (set in Moodle).
 * Executes next() or sends a 400.
 */
const setProjectIdFromLtiRequest = (req, res, next) => {
  const projectId = req.body?.custom_project_id;
  if (projectId) {
    req.params.projectId = projectId;
    next();
  } else {
    res.status(400).json({ statusCode: 400, message: 'No project id was set in the request.' });
  }
};

/**
 * Returns the LTI session data of a request or null if it has none:
 * in the query when loading a project (GET), in the body when submitting (POST) or saving (PUT).
 */
const getLtiData = (req) => {
  let data = null;
  let courseId = null;
  if (req.method === 'GET') {
    data = req.query;
    courseId = req.query.courseId;
  } else if (['POST', 'PUT'].includes(req.method) && req.body?.hasLtiData) {
    data = req.body.ltiData;
    courseId = req.body.courseId;
  }

  const isComplete = Boolean(data?.ltiSessionId && data.ltiUserId && data.ltiNonce);
  if (!isComplete) return null;

  return {
    ltiSessionId: data.ltiSessionId,
    ltiUserId: data.ltiUserId,
    ltiNonce: data.ltiNonce,
    courseId: courseId ? parseInt(courseId) : null,
  };
};

/**
 * Route can only be accessed if the request has the data of a valid LTI session of the project.
 * Assumes: the projectId is valid
 * Executes next() or next('route').
 */
const isLtiUserElseNextRoute = async (req, res, next) => {
  let isLtiUser = false;
  try {
    const ltiData = getLtiData(req);
    if (ltiData) {
      isLtiUser = await ltiSrv.isValidLtiUserProjectSession(
        req.params.projectId,
        ltiData.ltiSessionId,
        ltiData.ltiUserId,
        ltiData.ltiNonce,
        ltiData.courseId,
      );
      if (!isLtiUser) {
        console.log(`Invalid LTI session data for LTI user ${ltiData.ltiUserId}: ${req.method} ${req.originalUrl}`);
      }
    }
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (isLtiUser) next();
  else next('route');
};

/**
 * Route can only be accessed if the course of the launch contains the project and the request is signed with
 * the course's LTI key/secret.
 * Assumes: the projectId is valid
 * Executes next() or sends a 401.
 *
 * @author Janick Michot
 */
const isLtiRequestAuthorized = async (req, res, next) => {
  let isAuthorized;
  try {
    isAuthorized = await ltiSrv.isRequestAuthorized(req);
  } catch (err) {
    logRequestError(req, err);
    return res.status(500).json({ statusCode: 500, message: 'Error while initializing an LTI session.' });
  }
  if (isAuthorized) {
    next();
  } else {
    res.status(401).json({
      statusCode: 401,
      message: 'No codeboard course with this Moodle course contains the project, or the LTI key/secret is wrong.',
    });
  }
};

/**
 * Route can only be accessed if an LTI user with the Moodle user id of the request exists.
 * Assumes: user is not authenticated
 * Executes next() or next('route').
 *
 * @author Janick Michot
 */
const isReturningLtiUserElseNextRoute = async (req, res, next) => {
  let user;
  try {
    user = await ltiSrv.getLtiUser(req.body.user_id);
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (user) next();
  else next('route');
};

/**
 * Creates an LTI user from the LTI data.
 * Executes next() or next('route').
 */
const isLtiUserCreatableElseNextRoute = async (req, res, next) => {
  let ltiUser;
  try {
    ltiUser = await ltiSrv.createLtiUser(req);
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (ltiUser) next();
  else next('route');
};

/**
 * Route can only be accessed if the authenticated user is the Moodle user of the LTI request.
 * Assumes: user is authenticated
 * Executes next() or next('route').
 */
const isLtiUserIdEqualsUserName = (req, res, next) => {
  if (req.user.username === req.body.user_id) next();
  else next('route');
};

/**
 * Route can only be accessed if the current user is an owner of the course.
 * Assumes: user is authenticated, :courseId is part of the route
 * Executes next() or sends a 403.
 */
const isCourseOwner = async (req, res, next) => {
  let isOwner;
  try {
    isOwner = await courseSrv.isCourseOwner(req.params.courseId, req.user.username);
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (isOwner) next();
  else res.sendStatus(403);
};

/**
 * The courseId of a request: in the query for GET, else in the body; null without course
 */
const getCourseId = (req) => {
  if (req.method !== 'GET') return req.body?.courseId ?? null;
  return req.query.courseId ? Number(req.query.courseId) : null;
};

/**
 * Route can only be accessed without a course or with a course that contains the project.
 * Assumes: the projectId is valid, the courseId comes from the query (GET) or the body
 * Executes next() or sends a 400.
 */
const isCourseOfProject = async (req, res, next) => {
  let isValidCourse;
  try {
    isValidCourse = await courseSrv.isCourseOfProject(getCourseId(req), req.params.projectId);
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (isValidCourse) next();
  else res.status(400).json({ message: 'The project is not part of the course.' });
};

/**
 * Route can only be accessed if the project belongs to the course.
 * Assumes: :courseId and :projectId are part of the route
 * Executes next() or sends a 404.
 */
const isProjectInCourse = async (req, res, next) => {
  let isInCourse;
  try {
    isInCourse = await courseSrv.isProjectInCourse(req.params.courseId, req.params.projectId);
  } catch (err) {
    logRequestError(req, err);
    return res.sendStatus(500);
  }
  if (isInCourse) next();
  else res.sendStatus(404);
};

module.exports = {
  isAuth,
  isAuthElseNextRoute,
  isValidProjectId,
  isValidCourseId,
  isProjectInCourse,
  isCourseOfProject,
  isValidProjectIdAndSubmissionIdCombo,
  isValidProjectIdAndHelpRequestIdCombo,
  isValidProjectIdAndUserprojectIdCombo,
  isAdmin,
  isRegisteredUser,
  isSelf,
  isOwner,
  isCourseOwner,
  isOwnerElseNextRoute,
  isUserElseNextRoute,
  isPublicProject,
  setProjectIdFromLtiRequest,
  isLtiUserElseNextRoute,
  isLtiRequestAuthorized,
  isReturningLtiUserElseNextRoute,
  isLtiUserCreatableElseNextRoute,
  isLtiUserIdEqualsUserName,
};
