'use strict';

const index = require('./controllers/index.js');
const authCtrl = require('./controllers/authenticationCtrl.js');
const projectCtrl = require('./controllers/projectCtrl.js');
const courseCtrl = require('./controllers/courseCtrl.js');
const userCtrl = require('./controllers/userCtrl.js');
const uploadCtrl = require('./controllers/uploadCtrl.js');
const imgCtrl = require('./controllers/imgCtrl.js');
const mw = require('./middleware.js');
const logCtrl = require('./controllers/logCtrl.js');
const chatCtrl = require('./controllers/chatCtrl.js');
const aiCtrl = require('./controllers/aiCtrl.js');

/**
 * Application routes
 */
module.exports = (app) => {
  /** Session */

  app.get('/api/session', authCtrl.isAuthenticated);
  app.post('/api/session', authCtrl.login);
  app.delete('/api/session', authCtrl.logout);

  /** Users */

  app.get('/api/users/:username', mw.isAuth, userCtrl.getUser);

  // images usable in the projects of the user
  app.post('/api/users/:username/projectImages', mw.isAuth, mw.isRegisteredUser, mw.isSelf, uploadCtrl.uploadImages);
  app.get('/api/users/:username/projectImages', mw.isAuth, mw.isRegisteredUser, mw.isSelf, imgCtrl.getUploadImages);
  app.delete(
    '/api/users/:username/projectImages/:imgId',
    mw.isAuth,
    mw.isRegisteredUser,
    mw.isSelf,
    imgCtrl.deleteImage,
  );
  app.put('/api/users/:username/settings', mw.isAuth, mw.isSelf, userCtrl.putUserSettings);
  app.put('/api/users/:username/settings/password', mw.isAuth, mw.isSelf, userCtrl.putPassword);

  // projects of the user
  app.get('/api/users/:username/projects', mw.isAuth, projectCtrl.getUserProjects);

  // version of a project stored by the user (UserProject): user of the project, LTI user or public project
  app.get(
    '/api/users/:username/projects/:projectId',
    mw.isAuth,
    mw.isValidProjectId,
    mw.isUserElseNextRoute,
    projectCtrl.getUserProject,
  );
  app.get('/api/users/:username/projects/:projectId', mw.isLtiUserElseNextRoute, projectCtrl.getUserProject);
  app.get('/api/users/:username/projects/:projectId', mw.isPublicProject, projectCtrl.getUserProject);

  /** Courses */

  app.post('/api/courses', mw.isAuth, mw.isRegisteredUser, courseCtrl.createCourseForUser);
  app.get(
    '/api/courses/:courseId/projects',
    mw.isValidCourseId,
    mw.isAuth,
    mw.isCourseOwner,
    courseCtrl.getCourseProjects,
  );
  app.get('/api/users/:username/courses/owner', mw.isAuth, mw.isSelf, courseCtrl.getUserCourses);

  app.get(
    '/api/courses/:courseId/settings',
    mw.isValidCourseId,
    mw.isAuth,
    mw.isCourseOwner,
    courseCtrl.getCourseSettings,
  );
  app.put(
    '/api/courses/:courseId/settings',
    mw.isValidCourseId,
    mw.isAuth,
    mw.isCourseOwner,
    courseCtrl.putCourseSettings,
  );
  app.delete('/api/courses/:courseId', mw.isValidCourseId, mw.isAuth, mw.isCourseOwner, courseCtrl.deleteCourse);
  app.post(
    '/api/courses/:courseId/duplicate',
    mw.isValidCourseId,
    mw.isAuth,
    mw.isRegisteredUser,
    mw.isCourseOwner,
    courseCtrl.duplicateCourse,
  );

  /** Projects */

  app.post('/api/projects', mw.isAuth, mw.isRegisteredUser, projectCtrl.createProjectForUser);

  // settings of a project
  app.get(
    '/api/projects/:projectId/settings',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwner,
    projectCtrl.getProjectSettings,
  );
  app.put(
    '/api/projects/:projectId/settings',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwner,
    projectCtrl.putProjectSettings,
  );

  // follow-up routes of a next('route') chain rely on the checks of its first route
  // full project for owners, limited project for users, LTI users and public projects
  app.get(
    '/api/projects/:projectId',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwnerElseNextRoute,
    projectCtrl.getFullProject,
  );
  app.get('/api/projects/:projectId', mw.isUserElseNextRoute, projectCtrl.getLimitedProject);
  app.get('/api/projects/:projectId', mw.isLtiUserElseNextRoute, projectCtrl.getLimitedProject);
  app.get('/api/projects/:projectId', mw.isPublicProject, projectCtrl.getLimitedProject);

  // sample solution, after a successful submission
  app.get(
    '/api/projects/:projectId/sampleSolution',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isCourseOfProject,
    projectCtrl.getSampleSolution,
  );

  // owners update the project, users, LTI users and users of public projects save their version
  app.put('/api/projects/:projectId', mw.isValidProjectId, mw.isAuth, mw.isOwnerElseNextRoute, projectCtrl.putProject);
  app.put(
    '/api/projects/:projectId',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isUserElseNextRoute,
    mw.isCourseOfProject,
    projectCtrl.putProjectForUser,
  );
  app.put(
    '/api/projects/:projectId',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isLtiUserElseNextRoute,
    mw.isCourseOfProject,
    projectCtrl.putProjectForUser,
  );
  app.put(
    '/api/projects/:projectId',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isPublicProject,
    mw.isCourseOfProject,
    projectCtrl.putProjectForUser,
  );

  app.delete('/api/projects/:projectId', mw.isValidProjectId, mw.isAuth, mw.isOwner, projectCtrl.deleteProject);

  // actions on a project (e.g. compile, run)
  app.post(
    '/api/projects/:projectId',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwnerElseNextRoute,
    projectCtrl.runActionOnProject,
  );
  app.post('/api/projects/:projectId', mw.isUserElseNextRoute, projectCtrl.runLimitedActionOnProject);
  app.post('/api/projects/:projectId', mw.isLtiUserElseNextRoute, projectCtrl.runLimitedActionOnProject);
  app.post('/api/projects/:projectId', mw.isPublicProject, projectCtrl.runLimitedActionOnProject);

  /** LTI launch of a project by a Tool Consumer (Moodle) */

  // authenticated user of the launch, returning LTI user, LTI user with a changed password, new LTI user
  app.post(
    '/lti/projects',
    mw.setProjectIdFromLtiRequest,
    mw.isValidProjectId,
    mw.isLtiRequestAuthorized,
    mw.isAuthElseNextRoute,
    mw.isLtiUserIdEqualsUserName,
    projectCtrl.initLtiSession,
  );
  app.post(
    '/lti/projects',
    mw.setProjectIdFromLtiRequest,
    mw.isReturningLtiUserElseNextRoute,
    authCtrl.authenticateLtiUserElseNextRoute,
    projectCtrl.initLtiSession,
  );
  app.post(
    '/lti/projects',
    mw.setProjectIdFromLtiRequest,
    mw.isReturningLtiUserElseNextRoute,
    authCtrl.updateLtiUserPassword,
    authCtrl.authenticateLtiUserElseNextRoute,
    projectCtrl.initLtiSession,
  );
  app.post(
    '/lti/projects',
    mw.setProjectIdFromLtiRequest,
    mw.isLtiUserCreatableElseNextRoute,
    authCtrl.authenticateLtiUserElseNextRoute,
    projectCtrl.initLtiSession,
  );

  // old LTI launch url with the project id in the path
  app.post(
    '/lti/projects/:projectId',
    mw.isValidProjectId,
    mw.isLtiRequestAuthorized,
    mw.isAuthElseNextRoute,
    mw.isLtiUserIdEqualsUserName,
    projectCtrl.initLtiSession,
  );
  app.post(
    '/lti/projects/:projectId',
    mw.isReturningLtiUserElseNextRoute,
    authCtrl.authenticateLtiUserElseNextRoute,
    projectCtrl.initLtiSession,
  );
  app.post(
    '/lti/projects/:projectId',
    mw.isReturningLtiUserElseNextRoute,
    authCtrl.updateLtiUserPassword,
    authCtrl.authenticateLtiUserElseNextRoute,
    projectCtrl.initLtiSession,
  );
  app.post(
    '/lti/projects/:projectId',
    mw.isLtiUserCreatableElseNextRoute,
    authCtrl.authenticateLtiUserElseNextRoute,
    projectCtrl.initLtiSession,
  );

  /** Versions of a project stored by users */

  app.get(
    '/api/projects/:projectId/userprojects',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwner,
    projectCtrl.getAllUserProjectsForProject,
  );
  app.get(
    '/api/projects/:projectId/userprojects/:userprojectId',
    mw.isValidProjectIdAndUserprojectIdCombo,
    mw.isAuth,
    mw.isOwner,
    projectCtrl.getUserProjectForProject,
  );
  app.get(
    '/api/courses/:courseId/userProjects',
    mw.isAuth,
    mw.isValidCourseId,
    mw.isCourseOwner,
    courseCtrl.getCourseUserProjects,
  );
  app.get(
    '/api/courses/:courseId/projects/:projectId/userprojects',
    mw.isAuth,
    mw.isValidCourseId,
    mw.isCourseOwner,
    mw.isProjectInCourse,
    courseCtrl.getCourseProjectUserProjects,
  );

  /** Submissions */

  app.get(
    '/api/projects/:projectId/submissions',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwner,
    projectCtrl.getAllSubmissions,
  );
  // owners test their project, nothing is stored
  app.post(
    '/api/projects/:projectId/submissions',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isCourseOfProject,
    mw.isOwnerElseNextRoute,
    projectCtrl.createOwnerSubmission,
  );
  app.post('/api/projects/:projectId/submissions', mw.isUserElseNextRoute, projectCtrl.createSubmission);
  app.post('/api/projects/:projectId/submissions', mw.isLtiUserElseNextRoute, projectCtrl.createSubmission);
  app.post('/api/projects/:projectId/submissions', mw.isPublicProject, projectCtrl.createSubmission);
  app.get(
    '/api/projects/:projectId/submissions/:submissionId',
    mw.isValidProjectIdAndSubmissionIdCombo,
    mw.isAuth,
    mw.isOwner,
    projectCtrl.getSubmission,
  );
  app.get(
    '/api/courses/:courseId/submissions',
    mw.isAuth,
    mw.isValidCourseId,
    mw.isCourseOwner,
    courseCtrl.getCourseSubmissions,
  );
  app.get(
    '/api/courses/:courseId/projects/:projectId/submissions',
    mw.isAuth,
    mw.isValidCourseId,
    mw.isCourseOwner,
    mw.isProjectInCourse,
    courseCtrl.getCourseProjectSubmissions,
  );

  /** Help requests */

  app.post(
    '/api/projects/:projectId/helpRequests',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isCourseOfProject,
    mw.isOwnerElseNextRoute,
    projectCtrl.createOwnerHelpRequest,
  );
  app.post('/api/projects/:projectId/helpRequests', mw.isUserElseNextRoute, projectCtrl.createHelpRequest);
  app.post('/api/projects/:projectId/helpRequests', mw.isLtiUserElseNextRoute, projectCtrl.createHelpRequest);
  app.post('/api/projects/:projectId/helpRequests', mw.isPublicProject, projectCtrl.createHelpRequest);

  /** Tips of codeboard.json, written to the chat by the server; like the AI tools only for users */

  app.post(
    '/api/projects/:projectId/hints',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isCourseOfProject,
    mw.isUserElseNextRoute,
    projectCtrl.requestHint,
  );
  app.post('/api/projects/:projectId/hints', mw.isLtiUserElseNextRoute, projectCtrl.requestHint);
  app.post('/api/projects/:projectId/hints', mw.isPublicProject, projectCtrl.requestHint);

  // owners update the status of a help request
  app.put(
    '/api/projects/:projectId/helpRequests',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwner,
    projectCtrl.updateHelpRequest,
  );

  app.get(
    '/api/projects/:projectId/helpRequests/:helpRequestId',
    mw.isValidProjectIdAndHelpRequestIdCombo,
    mw.isAuth,
    mw.isOwner,
    projectCtrl.getHelpRequest,
  );
  // owners answer a help request; the server writes all other chat lines
  app.post(
    '/api/projects/:projectId/helpRequests/:helpRequestId/answer',
    mw.isValidProjectIdAndHelpRequestIdCombo,
    mw.isAuth,
    mw.isOwner,
    chatCtrl.addHelpRequestAnswer,
  );
  app.get(
    '/api/projects/:projectId/helpRequests',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwner,
    projectCtrl.getAllHelpRequests,
  );
  app.get(
    '/api/courses/:courseId/helpRequests',
    mw.isAuth,
    mw.isValidCourseId,
    mw.isCourseOwner,
    courseCtrl.getCourseHelpRequests,
  );
  app.get(
    '/api/courses/:courseId/projects/:projectId/helpRequests',
    mw.isAuth,
    mw.isValidCourseId,
    mw.isCourseOwner,
    mw.isProjectInCourse,
    courseCtrl.getCourseProjectHelpRequests,
  );

  /** Logs */

  app.get(
    '/api/log/user/summaryProjectAccess/:projectId',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwner,
    logCtrl.getProjectAccessPerProjectLogs,
  );
  app.get(
    '/api/log/user/summaryCompiler/:projectId',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwner,
    logCtrl.getCompilerActivityPerProjectLogs,
  );
  app.get(
    '/api/log/user/summarySubmitAccess/:projectId',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwner,
    logCtrl.getSubmitPerProjectLogs,
  );
  app.get(
    '/api/log/user/summaryProjectCompilationRunDay/:projectId',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwner,
    logCtrl.getCompilationPerDayLogs,
  );
  app.get(
    '/api/log/user/summaryProjectAccessDay/:projectId',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwner,
    logCtrl.getProjectAccessPerDayLogs,
  );

  /** Chat */

  // project owners: the chat of every user
  app.get(
    '/api/chat/:username/:projectId',
    mw.isValidProjectId,
    mw.isAuth,
    mw.isOwnerElseNextRoute,
    chatCtrl.getChatHistory,
  );
  // the own chat: user of the project, LTI user or public project
  app.get(
    '/api/chat/:username/:projectId',
    mw.isSelf,
    mw.isCourseOfProject,
    mw.isUserElseNextRoute,
    chatCtrl.getOwnChatHistory,
  );
  app.get('/api/chat/:username/:projectId', mw.isLtiUserElseNextRoute, chatCtrl.getOwnChatHistory);
  app.get('/api/chat/:username/:projectId', mw.isPublicProject, chatCtrl.getOwnChatHistory);

  /** Containers */

  app.get('/api/startContainer/:mantraId/:containerId/start', mw.isAuth, projectCtrl.startContainer);
  app.get('/api/stopContainer/:mantraId/:containerId/stop', mw.isAuth, projectCtrl.stopContainer);

  /** AI tools */

  app.get('/api/users/:username/requestLimit', mw.isAuth, mw.isSelf, aiCtrl.getRemainingRequests);
  // users with access to the project, like submissions; the controller checks the ai-* switches
  const aiTools = {
    help: aiCtrl.getHelp,
    hints: aiCtrl.getRelevantHint,
    compilerExplanation: aiCtrl.getCompilerExplanation,
    codeExplanation: aiCtrl.getCodeExplanation,
    codeReview: aiCtrl.getCodeReview,
  };
  for (const [tool, handler] of Object.entries(aiTools)) {
    const path = `/api/projects/:projectId/ai/${tool}`;
    app.post(path, mw.isValidProjectId, mw.isAuth, mw.isCourseOfProject, mw.isUserElseNextRoute, handler);
    app.post(path, mw.isLtiUserElseNextRoute, handler);
    app.post(path, mw.isPublicProject, handler);
  }
  app.get('/api/ai/stats', mw.isAuth, mw.isAdmin, aiCtrl.getUsageStats);

  // undefined api routes
  app.get('/api/*splat', (req, res) => res.sendStatus(404));

  // all other routes use the Vue router
  app.get('/{*splat}', index.index);
};
