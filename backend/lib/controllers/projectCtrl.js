'use strict';

/**
 * Created by haches on 6/9/14.
 *
 * Controller for the projects.
 */

const { Op } = require('sequelize');
const db = require('../models');
const projectSrv = require('../services/projectSrv.js');
const submissionSrv = require('../services/submissionSrv.js');
const ltiSrv = require('../services/ltiSrv.js');
const chatSrv = require('../services/chatSrv.js');
const config = require('../config/config.js');
const templateSrv = require('../services/templateSrv.js');
const compilationSrv = require('../services/compilationSrv.js');
const mantraSrv = require('../services/mantraSrv.js');
const testingSrv = require('../services/testingSrv.js');
const logSrv = require('../services/logSrv.js');
const helpRequestSrv = require('../services/helpRequestSrv.js');
const { logRequestError } = require('../logger.js');

const languages = ['Java', 'Java-JUnit', 'Python', 'Python-UnitTest'];
const maxQuestionLength = 2000;

/**
 * Returns an error message if the project name or language is invalid
 */
const validateProject = (body) => {
  if (typeof body?.projectname !== 'string' || !body.projectname.trim()) return 'Project name is required.';
  if (!languages.includes(body.language)) return 'Invalid language.';
  return null;
};

// Mantra errors carry their status code and message
const sendMantraError = (res, err, message) => {
  if (err?.statusCode) return res.status(err.statusCode).json({ message: err.message || message });
  res.status(500).json({ message });
};

/**
 * Returns the data that is relevant for the settings of a project.
 * Assumes: user is authenticated, user is project owner
 */
const getProjectSettings = async (req, res) => {
  try {
    const prj = await db.Project.findOne({
      where: { id: req.params.projectId },
      attributes: [
        'id',
        'projectname',
        'description',
        'language',
        'isPrivate',
        'userDisabledActions',
        'userEnabledActions',
      ],
      include: [
        { model: db.User, as: 'ownerSet', attributes: ['username'] },
        { model: db.User, as: 'userSet', attributes: ['username'] },
        { model: db.Course, as: 'courseSet', required: false, attributes: ['id'] },
      ],
    });
    logSrv.addPageLog(logSrv.events.accessProjectProfileEvent(req));
    res.status(200).json(prj);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while loading the project settings.' });
  }
};

/**
 * Returns a full project, i.e. including the files that belong to it, for displaying in the IDE.
 * Assumes: the projectId in the route is valid
 */
const getFullProject = async (req, res) => {
  const courseId = parseInt(req.query.courseId);

  try {
    const prj = await db.Project.findOne({
      where: { id: req.params.projectId },
      attributes: [
        'id',
        'projectname',
        'language',
        'description',
        'lastUId',
        'userDisabledActions',
        'userEnabledActions',
      ],
      include: [
        {
          model: db.Course,
          as: 'courseSet',
          attributes: ['coursename', 'contextId', 'description', 'id', 'userDisabledActions'],
          through: { attributes: [] },
        },
        { model: db.File, as: 'fileSet', required: false },
        { model: db.File, as: 'configFile', where: { filename: 'codeboard.json' }, required: false },
        { model: db.File, as: 'projectDescription', where: { filename: 'projectDescription.html' }, required: false },
        { model: db.File, as: 'sampleSolution', where: { filename: 'sampleSolution.html' }, required: false },
      ],
    });
    if (!prj) return res.status(404).json({ message: 'The project does not exist.' });

    logSrv.addPageLog(logSrv.events.openFullProjectEvent(req));

    prj.dataValues.userRole = 'owner';
    // Course of the request
    if (courseId) prj.dataValues.course = prj.courseSet.find((course) => course.id === courseId);

    res.status(200).json(prj);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching project data.' });
  }
};

/**
 * Returns the sample solution file of a project for a user: only after a successful submission
 * and only if the action sampleSolution isn't hidden; null otherwise.
 */
const getSampleSolutionFile = async (projectId, userId, courseId) => {
  const submission = await projectSrv.checkSubmission(projectId, userId, courseId);
  if (!submission) return null;

  const sampleSolutionHidden = await projectSrv.isActionHidden(projectId, courseId, 'sampleSolution');
  if (sampleSolutionHidden) return null;

  return db.File.findOne({ where: { ProjectId: projectId, filename: 'sampleSolution.html' } });
};

/**
 * Returns a limited project, i.e. with files but without files that are marked as hidden.
 * Assumes: the projectId in the route is valid
 */
const getLimitedProject = async (req, res) => {
  const projectId = req.params.projectId;
  const courseId = req.query.courseId ? parseInt(req.query.courseId) : null;
  const userId = req.user?.id ?? -1;

  try {
    const project = await db.Project.findByPk(projectId, {
      attributes: [
        'id',
        'projectname',
        'language',
        'description',
        'lastUId',
        'userDisabledActions',
        'userEnabledActions',
      ],
      include: [
        {
          model: db.Course,
          as: 'courseSet',
          attributes: ['coursename', 'contextId', 'description', 'id', 'userDisabledActions'],
          through: { attributes: [] },
        },
        { model: db.File, as: 'fileSet', where: { isHidden: false }, required: false },
        { model: db.File, as: 'configFile', where: { filename: 'codeboard.json' }, required: false },
        { model: db.File, as: 'projectDescription', where: { filename: 'projectDescription.html' }, required: false },
      ],
    });
    if (!project) return res.status(404).json({ message: 'The project does not exist.' });

    logSrv.addPageLog(logSrv.events.openLimitedProjectEvent(req));

    project.dataValues.userRole = 'user';
    // Only the course of the request
    if (courseId) project.dataValues.course = project.courseSet.find((course) => course.id === courseId);
    delete project.dataValues.courseSet;

    // Users don't get the checks of the tests and the texts of the tips
    const configFiles = [project.configFile, ...project.fileSet.filter(projectSrv.isConfigFile)].filter(Boolean);
    for (const file of configFiles) {
      file.setDataValue('content', projectSrv.filterConfigForUsers(file.content));
    }

    const sampleSolution = await getSampleSolutionFile(projectId, userId, project.dataValues.course?.id ?? null);
    if (sampleSolution) project.dataValues.sampleSolution = sampleSolution;

    res.status(200).json(project);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching limited project data.' });
  }
};

/**
 * Returns only the sample solution after a successful submission.
 */
const getSampleSolution = async (req, res) => {
  const projectId = req.params.projectId;
  const courseId = req.query.courseId ? Number(req.query.courseId) : null;

  try {
    const sampleSolution = await getSampleSolutionFile(projectId, req.user.id, courseId);
    if (!sampleSolution) return res.status(404).json({ message: 'No sample solution found.' });

    res.status(200).json(sampleSolution.content);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching the sample solution.' });
  }
};

/**
 * Returns the version of a project as stored by a user (who's not the owner).
 * The user is identified via the session, not via the :username in the URL.
 * Assumes: valid projectId
 * Assumes: user is authenticated
 */
const getUserProject = async (req, res) => {
  const projectId = req.params.projectId;
  const userId = req.user.id;
  const courseId = req.query.courseId || null;

  try {
    const userProject = await db.UserProject.findOne({ where: { projectId, userId, courseId } });
    if (!userProject) return res.status(404).json({ message: 'No saved version of the project found.' });

    const submission = await submissionSrv.getLastSuccessfulSubmission(courseId, projectId, userId);

    // Older versions stored the sample solution and the full codeboard.json; the IDE uses the project's files
    const isProjectFile = (file) => file.filename === 'sampleSolution.html' || projectSrv.isConfigFile(file);
    const userFiles = JSON.parse(userProject.files).filter((file) => !isProjectFile(file));

    res.status(200).json({
      project: { lastUId: userProject.lastUId },
      files: userFiles,
      projectCompleted: !!submission,
      lastSubmissionHasReview: !!submission?.hasCodeReview,
    });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching the user version of the project.' });
  }
};

/**
 * Updates the settings of a project.
 * Requires: user is authenticated, user is project owner.
 */
const putProjectSettings = async (req, res) => {
  const error = validateProject(req.body);
  if (error) return res.status(400).json({ message: error });

  const ownerNames = req.body.ownerSet;
  const userNames = req.body.userSet ?? [];
  const hasValidMembers = Array.isArray(ownerNames) && ownerNames.length > 0 && Array.isArray(userNames);
  if (!hasValidMembers) return res.status(400).json({ message: 'A project needs at least one owner.' });

  const disabledActions = req.body.userDisabledActions;
  const enabledActions = req.body.userEnabledActions;
  const hasActionLists = projectSrv.isActionList(disabledActions) && projectSrv.isActionList(enabledActions);
  if (!hasActionLists) {
    const message = 'userDisabledActions and userEnabledActions must be lists of action names.';
    return res.status(400).json({ message });
  }
  const isOnAndOff = disabledActions.some((action) => enabledActions.includes(action));
  if (isOnAndOff) return res.status(400).json({ message: 'An IDE action can not be on and off at once.' });

  try {
    // Unknown usernames
    const names = [...new Set([...ownerNames, ...userNames])];
    const users = await db.User.findAll({
      where: { username: { [Op.in]: names } },
      attributes: ['id', 'username'],
    });
    const unknownUsers = names.filter((name) => !users.some((usr) => usr.username === name));
    if (unknownUsers.length) return res.status(400).json({ message: 'Unknown users.', unknownUsers });
    const usersByName = (list) => users.filter((usr) => list.includes(usr.username));

    // Only own courses can be added or removed
    const owner = await db.User.findByPk(req.user.id, {
      attributes: ['id'],
      include: [{ model: db.Course, as: 'courseOwnerSet', attributes: ['id'] }],
    });
    const ownCourseIds = owner.courseOwnerSet.map((course) => course.id);
    const prj = await db.Project.findByPk(req.params.projectId, {
      include: [{ model: db.Course, as: 'courseSet', attributes: ['id'] }],
    });
    const otherCourseIds = prj.courseSet.map((course) => course.id).filter((id) => !ownCourseIds.includes(id));
    const selectedCourseIds = (Array.isArray(req.body.courseSet) ? req.body.courseSet : [])
      .map(Number)
      .filter((id) => ownCourseIds.includes(id));

    await prj.update({
      projectname: req.body.projectname.trim(),
      description: req.body.description,
      language: req.body.language,
      isPrivate: !!req.body.isPrivate,
      userDisabledActions: disabledActions,
      userEnabledActions: enabledActions,
    });
    await prj.setCourseSet([...otherCourseIds, ...selectedCourseIds]);
    await prj.setOwnerSet(usersByName(ownerNames));
    await prj.setUserSet(usersByName(userNames));

    logSrv.addPageLog(logSrv.events.updateProjectProfileEvent(req));
    res.status(200).json({ message: 'Project data saved.' });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while updating the project settings.' });
  }
};

/**
 * Deletes a project.
 * Assumes: a valid projectId
 * Assumes: the user calling has the right to delete a project (e.g. is the owner)
 */
const deleteProject = async (req, res) => {
  try {
    // the links are removed explicitly, older databases may lack ON DELETE CASCADE
    await db.sequelize.transaction(async (t) => {
      const prj = await db.Project.findByPk(req.params.projectId, { transaction: t });
      await prj.setOwnerSet([], { transaction: t });
      await prj.setUserSet([], { transaction: t });
      await prj.setCourseSet([], { transaction: t });
      await prj.destroy({ transaction: t });
    });

    res.status(200).json({ message: 'Project successfully deleted.' });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while deleting the project.' });
  }
};

/**
 * Creates a new project for the authenticated user from the template of its language.
 * Assumes: user is authenticated
 */
const createProjectForUser = async (req, res) => {
  const error = validateProject(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const files = await templateSrv.createProjectFromTemplate(req.body.language);
    const project = await db.Project.create({
      projectname: req.body.projectname.trim(),
      description: req.body.description,
      language: req.body.language,
      isPrivate: !!req.body.isPrivate,
      lastUId: Math.max(0, ...files.map((file) => file.uniqueId)),
    });

    await project.setFileSet(files);
    await project.setOwnerSet([req.user.id]);

    logSrv.addPageLog(logSrv.events.createProjectEvent(req, project.id));
    res.status(201).json({ message: 'Successfully created project.', id: project.id });
  } catch (err) {
    logRequestError(req, err);
    logSrv.addPageLog(logSrv.events.failedCreateProjectEvent(req));
    res.status(500).json({ message: 'Error while creating the project.' });
  }
};

/**
 * Updates a project that is identified through the :projectId in the URL.
 * @param req must have at least the properties 'files' with an array of files and 'project' that has information
 * about the 'lastUId'. Note that the function expects the files array to represent the full project. Files that
 * are not part of the request are treated as if they were deleted by the user and will be deleted from the database.
 * @param res
 */
const putProject = async (req, res) => {
  const projectId = req.params.projectId;
  const files = Array.isArray(req.body.files) ? req.body.files : [];

  // The project can't be compiled or run without codeboard.json
  const configFile = files.find(projectSrv.isConfigFile);
  if (!configFile) {
    return res.status(400).json({ message: 'The project must contain the file Root/codeboard.json.' });
  }
  // Invalid JSON would drop the tests, tips and settings without a message
  let config = null;
  try {
    config = JSON.parse(configFile.content);
  } catch (err) {
    return res.status(400).json({ message: `Root/codeboard.json is not valid JSON: ${err.message}` });
  }
  const isObject = typeof config === 'object' && config !== null && !Array.isArray(config);
  if (!isObject) return res.status(400).json({ message: 'Root/codeboard.json must contain a JSON object.' });
  const hasLastUId = Number.isInteger(req.body.project?.lastUId);
  if (!hasLastUId) return res.status(400).json({ message: 'The project must contain a lastUId.' });

  try {
    // All or nothing, a failed query must not leave a half saved project
    await db.sequelize.transaction(async (t) => {
      const project = await db.Project.findOne({
        where: { id: projectId },
        include: [{ model: db.File, as: 'fileSet', attributes: ['id'] }],
        transaction: t,
      });

      // Files with 'id > 0' are stored in the db, files with 'id < 0' are new
      const filesToUpdate = files.filter((file) => file.id > 0);
      const newFiles = files.filter((file) => file.id < 0);

      // Files missing in the request are deleted
      const keptIds = new Set(filesToUpdate.map((file) => file.id));
      const fileIdsToDelete = project.fileSet.map((file) => file.id).filter((id) => !keptIds.has(id));
      await projectSrv.removeFilesFromProject(fileIdsToDelete, project, t);

      await projectSrv.updateExistingFiles(filesToUpdate, project, t);
      await projectSrv.addNewFiles(newFiles, project, t);

      project.lastUId = req.body.project.lastUId;
      await project.save({ transaction: t });
    });

    res.status(200).json({ message: 'Project successfully updated.' });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while updating the project.' });
  }
};

/**
 * Saves the version of a project of a user (not an owner of the project).
 * Assumes: a valid projectId
 * Assumes: the user is authenticated
 */
const putProjectForUser = async (req, res) => {
  const projectId = req.params.projectId;
  const courseId = req.body.courseId ?? null;
  const userId = req.user.id;
  const lastUId = req.body.project?.lastUId;
  const message = 'User project successfully saved.';

  const isValidVersion = Array.isArray(req.body.files) && Number.isInteger(lastUId);
  if (!isValidVersion) return res.status(400).json({ message: 'The project must contain files and a lastUId.' });

  try {
    const files = JSON.stringify(req.body.files);
    const [userProject, created] = await db.UserProject.findOrCreate({
      where: { projectId, userId, courseId },
      defaults: { lastUId, files },
    });
    if (created) return res.status(201).json({ message });

    await userProject.update({ lastUId, files });
    res.status(200).json({ message });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while saving the user version of the project.' });
  }
};

/**
 * Returns the projects of a user: all own projects for the user himself, only the public ones of other users.
 * Assumes: user is authenticated
 */
const getUserProjects = async (req, res) => {
  const requestedUser = req.params.username;
  const isOwnProfile = requestedUser === req.user.username;

  try {
    const usr = await db.User.findOne({
      where: { username: requestedUser },
      attributes: ['username', 'emailPublic', 'name', 'url', 'location', 'institution'],
      include: isOwnProfile
        ? [
            {
              model: db.Project,
              as: 'ownerSet',
              required: false,
              include: [{ model: db.User, as: 'ownerSet', attributes: ['username'] }],
              attributes: ['id', 'projectname', 'language', 'description', 'createdAt', 'isPrivate'],
            },
            {
              model: db.Project,
              as: 'userSet',
              required: false,
              attributes: ['id', 'projectname', 'language', 'description', 'createdAt', 'isPrivate'],
            },
          ]
        : [
            {
              model: db.Project,
              as: 'ownerSet',
              where: { isPrivate: false },
              required: false,
              include: [{ model: db.User, as: 'ownerSet', attributes: ['username'] }],
              attributes: ['id', 'projectname', 'language', 'description', 'createdAt', 'isPrivate'],
            },
          ],
    });
    if (!usr) return res.status(404).json({ message: 'User does not exist.' });

    res.status(200).json(usr);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching user projects.' });
  }
};

// Start and stop only accept the containers this session got, the last ones are enough
const maxSessionContainers = 50;
const rememberContainer = (req, result) => {
  const containerId = result?.startUrl?.match(/^\/api\/startContainer\/[^/]+\/([^/?]+)\/start/)?.[1];
  if (!containerId) return;
  req.session.containerIds = [...(req.session.containerIds ?? []), containerId].slice(-maxSessionContainers);
};

/**
 * Runs an action on a project: compile and compileandrun, test (one ioTest) and the other Mantra actions (e.g. run).
 * @param req req.body.action: action to perform
 * @param res
 */
const runAction = async (req, res) => {
  const data = req.body;
  data.projectId = req.params.projectId;
  data.userId = req.user.id;

  const isCompilation = data.action === 'compile' || data.action === 'compileandrun';
  const isTest = data.action === 'test';
  const isIoTest = data.testData?.method === 'ioTest';
  if (isTest && !isIoTest) return res.status(400).json({ message: 'Keine Testdaten vorhanden.' });

  // Duration of the action for the log; tests change data.action for Mantra, the log keeps the requested one
  const start = logSrv.startTimer();
  const requestedAction = data.action;

  try {
    let result;
    if (isCompilation) result = await compilationSrv.compile(data);
    else if (isTest) result = await testingSrv.ioTestSingle(data);
    else result = await mantraSrv.executeCommand(data);

    logSrv.addActionLog(req, start, { ...data, action: requestedAction }, '');
    rememberContainer(req, result);
    res.status(200).json(result);
  } catch (err) {
    logRequestError(req, err);
    logSrv.addActionLog(req, start, { ...data, action: requestedAction }, ' error ' + err?.message);
    sendMantraError(res, err, 'Error while running the action.');
  }
};

/**
 * Executes an action (e.g. 'compile', 'run') on a project for a user.
 * The request is merged with the protected files and the tests of the project.
 * Assumes: projectId identifies a valid project
 * @param req request containing the files, the action etc.
 * @param res
 */
const runLimitedActionOnProject = async (req, res) => {
  const projectId = req.params.projectId;

  // A run reuses the last compilation and needs no files
  if (req.body.action !== 'run') {
    try {
      const protectedFiles = await projectSrv.getProtectedFilesOfProject(projectId);
      req.body.files = projectSrv.getCombinedFiles(protectedFiles, req.body.files);
    } catch (err) {
      logRequestError(req, err);
      return res.status(500).json({ message: 'Error while loading the project files.' });
    }
  }

  // Users only know the test by its number, the checks come from the project
  if (req.body.action === 'test') {
    try {
      const projectConfig = await projectSrv.getProjectConfig(projectId);
      const ioTests = [].concat(projectConfig.Testing?.ioTests ?? []);
      const testIndex = req.body.testData?.index;
      const projectTest = Number.isInteger(testIndex) ? ioTests[testIndex] : undefined;
      if (!projectTest) return res.status(400).json({ message: 'The test does not exist.' });
      req.body.testData = { ...projectTest, method: 'ioTest', id: req.body.testData.id };
    } catch (err) {
      logRequestError(req, err);
      return res.status(500).json({ message: 'Error while loading the tests.' });
    }
  }

  await runAction(req, res);
};

/**
 * Executes an action (e.g. 'compile', 'run') on a project for an owner; the request contains all files.
 * @param req request containing the files, the action etc.
 * @param res
 */
const runActionOnProject = (req, res) => runAction(req, res);

const startContainer = async (req, res) => {
  const isOwnContainer = (req.session.containerIds ?? []).includes(req.params.containerId);
  if (!isOwnContainer) return res.status(403).json({ message: 'The container belongs to another session.' });

  try {
    await mantraSrv.startContainer(req.url, req.params.mantraId, req.params.containerId);
    res.status(200).json({ message: 'Container started.' });
  } catch (err) {
    logRequestError(req, err);
    sendMantraError(res, err, 'The container could not be started.');
  }
};

const stopContainer = async (req, res) => {
  const isOwnContainer = (req.session.containerIds ?? []).includes(req.params.containerId);
  if (!isOwnContainer) return res.status(403).json({ message: 'The container belongs to another session.' });

  try {
    await mantraSrv.stopContainer(req.url, req.params.mantraId, req.params.containerId);
    res.status(200).json({ message: 'Container stopped.' });
  } catch (err) {
    logRequestError(req, err);
    sendMantraError(res, err, 'The container could not be stopped.');
  }
};

/**
 * Handles the initial POST request of an LTI tool consumer: stores the LTI data as an LtiSession
 * and redirects to the project in the IDE.
 * Assumes: - A :projectId in the route that is a valid project id.
 *          - The lti request is authorized
 */
const initLtiSession = async (req, res) => {
  const projectId = req.params.projectId;
  const contextId = req.body.context_id;

  if (!req.isAuthenticated()) return res.status(401).json({ message: 'You are not logged in.' });
  if (contextId === undefined) return res.status(400).json({ message: 'The LTI request has no context ID.' });

  try {
    // Found by isLtiRequestAuthorized already; the course may have changed since
    const course = await ltiSrv.getLaunchCourse(contextId, projectId);
    if (!course) {
      return res.status(401).json({ message: 'No codeboard course with this Moodle course contains the project.' });
    }

    const ltiSession = await db.LtiSession.create({
      UserId: req.user.id,
      ProjectId: projectId,
      lisResultSourcedid: req.body.lis_result_sourcedid,
      lisOutcomeServiceUrl: req.body.lis_outcome_service_url,
      oauthNonce: req.body.oauth_nonce,
      oauthTimestamp: req.body.oauth_timestamp,
      oauthConsumerKey: req.body.oauth_consumer_key,
      CourseId: course.id,
    });

    // LTI data for the submission of the grade
    const ltiParams = {
      ltiSessionId: ltiSession.id,
      ltiUserId: req.body.user_id,
      ltiNonce: req.body.oauth_nonce,
      ltiReturnUrl: req.body.launch_presentation_return_url,
    };
    // Custom parameters of the tool consumer without their prefix, e.g. custom_view → view
    const customParams = Object.entries(req.body)
      .filter(([key]) => key.startsWith('custom_') && key !== 'custom_project_id')
      .map(([key, value]) => [key.slice('custom_'.length), value]);
    const query = new URLSearchParams(
      [...Object.entries(ltiParams), ...customParams].filter(([, value]) => value !== undefined),
    );

    res.redirect(`/courses/${course.id}/projects/${projectId}?${query}`);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({
      message: 'Error while creating an LTI session. Please try again. If the error persists, please contact support.',
    });
  }
};

/**
 * Handles a new submission: runs all tests, stores the submission and sends the grade to the LTI tool consumer.
 * Owners test their project, their submissions are not stored.
 * Assumes: a valid projectId in the route at :projectId
 */
const submit = async (req, res, isOwner) => {
  const projectId = req.params.projectId;
  const courseId = req.body.courseId ?? null;
  const userId = req.user.id;
  const data = Object.assign(req.body, { projectId, userId, courseId });
  const ltiSessionId = req.body.hasLtiData ? req.body.ltiData.ltiSessionId : -1;
  const isLtiSubmission = ltiSessionId !== -1;

  try {
    // Owners test their project; users only if submit isn't switched off for them
    if (!isOwner) {
      const isSubmitHidden = await projectSrv.isActionHidden(projectId, courseId, 'submit');
      if (isSubmitHidden) return res.status(403).json({ message: 'Submissions are disabled for this project.' });
    }

    const protectedFiles = await projectSrv.getProtectedFilesOfProject(projectId);
    const hiddenFileSet = protectedFiles.filter((file) => file.isHidden);
    data.files = projectSrv.getCombinedFiles(protectedFiles, req.body.files);

    const { ioTests } = await testingSrv.testProjectForSubmission(data);
    const numTestsPassed = ioTests.filter((test) => test.status === 'success').length;
    const result = ioTests.length ? numTestsPassed / ioTests.length : 0;

    // The grade only goes to the tool consumer if it's at least as good as the best one there so far
    const bestLtiResult = isLtiSubmission
      ? await submissionSrv.getBestLtiResult(projectId, userId, ltiSessionId)
      : null;
    const isBestResult = bestLtiResult === null || bestLtiResult <= result;

    const submissionRecord = {
      projectId,
      hasResult: ioTests.length > 0,
      testResult: result,
      numTestsPassed,
      numTestsFailed: ioTests.length - numTestsPassed,
      userId,
      ltiSessionId,
      userFilesDump: JSON.stringify(data.filesInDefaultFormat),
      hiddenFilesDump: JSON.stringify(isOwner ? [] : hiddenFileSet),
      courseId,
    };

    logSrv.addPageLog(logSrv.events.submitEvent(req));

    if (isOwner) {
      return res.status(200).json({
        message: 'Your solution was successfully submitted but not stored in the db.',
        data: submissionRecord,
      });
    }

    const submission = await db.Submission.create(submissionRecord);
    const isLtiGrade = isLtiSubmission && isBestResult && submission.hasResult;
    if (isLtiGrade) {
      const ltiUserId = req.body.ltiData.ltiUserId || -1;
      const ltiNonce = req.body.ltiData.ltiNonce || -1;
      const lti = await ltiSrv.submitGradeToLtiToolConsumer(
        projectId,
        submission.ltiSessionId,
        ltiUserId,
        ltiNonce,
        submission.testResult,
      );
      return res.status(lti.success ? 200 : 500).json({ message: lti.message, data: submission.dataValues });
    }

    res.status(200).json({ message: 'Your solution was successfully submitted.', data: submission.dataValues });
  } catch (err) {
    logRequestError(req, err);
    sendMantraError(res, err, 'Error while submitting the solution.');
  }
};

const createSubmission = (req, res) => submit(req, res, false);
const createOwnerSubmission = (req, res) => submit(req, res, true);

/**
 * Returns all submissions of a project.
 * Optional query: ?userId=someUserId
 * Assumes: a valid :projectId
 * Assumes: it's established that the request was made a legit owner of the project
 */
const getAllSubmissions = async (req, res) => {
  const userId = req.query.userId ?? null;

  try {
    const data = await submissionSrv.getAllSubmissionsForProject(req.params.projectId, userId);
    res.status(200).json(data);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching submission data.' });
  }
};

/**
 * Returns a submission with the files of the user.
 * Assumes: a valid combination of :projectId and :submissionId
 */
const getSubmission = async (req, res) => {
  try {
    const submission = await submissionSrv.getSubmissionById(req.params.submissionId);
    submission.userRole = 'submission';
    res.status(200).json(submission);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching the submission.' });
  }
};

// todo eigene Controller/Services für Help erstellen

/**
 * Creates a new help request; the question is stored as a chat line
 * @author Janick Michot
 *
 * @param req
 * @param res
 * @param isOwner owners already have the hidden files in their own files
 */
const addHelpRequest = async (req, res, isOwner) => {
  const projectId = req.params.projectId;
  const data = req.body;
  const courseId = data.courseId ?? null;
  const question = typeof data.question === 'string' ? data.question.trim() : '';
  if (!question || question.length > maxQuestionLength) {
    return res.status(400).json({ message: `The question must have 1 to ${maxQuestionLength} characters.` });
  }

  try {
    // Hidden files of the project at the time of the request
    const hiddenFileSet = isOwner ? [] : await projectSrv.getAllHiddenFilesOfProject(projectId, false);

    // The question in the chat, then the help request pointing to it: both or neither
    const { chatLine, helpRequest } = await db.sequelize.transaction(async (t) => {
      const line = await chatSrv.addChatLine(
        req.user.username,
        projectId,
        {
          author: req.user.username,
          type: 'helpRequest',
          title: 'Frage an die Dozierenden',
          message: question,
          courseId,
        },
        { transaction: t },
      );
      const request = await db.HelpRequest.create(
        {
          status: 'unanswered',
          userFilesDump: JSON.stringify(data.filesInDefaultFormat),
          hiddenFilesDump: JSON.stringify(hiddenFileSet),
          projectId,
          userId: req.user.id,
          ltiSessionId: data.hasLtiData ? data.ltiData.ltiSessionId : -1,
          courseId,
          chatLineId: line.id,
        },
        { transaction: t },
      );
      return { chatLine: line, helpRequest: request };
    });
    helpRequestSrv.sendHelpRequestMail(helpRequest.id);

    res.status(200).json(chatLine);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while creating the help request.' });
  }
};

const createHelpRequest = (req, res) => addHelpRequest(req, res, false);
const createOwnerHelpRequest = (req, res) => addHelpRequest(req, res, true);

/**
 * Sends the next tip of codeboard.json (Help.tips) that the user hasn't got yet, as a chat line from Roby.
 * With AI hints, Help.tipLimit (default 5) counts all tips of the user.
 * Assumes: the user has access to the project (route)
 */
const requestHint = async (req, res) => {
  const projectId = req.params.projectId;
  const courseId = req.body.courseId ?? null;

  try {
    const projectConfig = await projectSrv.getProjectConfig(projectId);
    const areTipsHidden = await projectSrv.isActionHidden(projectId, courseId, 'tips');
    if (areTipsHidden) return res.status(403).json({ message: 'Tips are disabled for this project.' });

    // With AI hints the tip limit counts the AI tips and these together, like the AI route and the IDE
    const areAiHintsHidden = await projectSrv.isActionHidden(projectId, courseId, 'ai-hints');
    const hasTipLimit = !areAiHintsHidden;
    if (hasTipLimit) {
      const sentTips = await chatSrv.countHintChatLines(req.user.id, projectId, courseId);
      const tipLimit = projectConfig.Help?.tipLimit || 5;
      if (sentTips >= tipLimit) return res.status(409).json({ message: 'All tips have been sent.' });
    }

    const tips = [].concat(projectConfig.Help?.tips ?? []);
    const sent = await chatSrv.getSentTipIndexes(req.user.id, projectId, courseId);
    const tipIndex = tips.findIndex((tip, index) => !sent.includes(index));
    if (tipIndex === -1) return res.status(409).json({ message: 'All tips have been sent.' });

    const tip = tips[tipIndex];
    const chatLine = await chatSrv.addChatLine(req.user.username, projectId, {
      author: config.avatarSettings.name,
      type: 'hint',
      title: tip.name || 'Tipp',
      message: tip.note,
      tipIndex,
      courseId,
    });

    res.status(200).json(chatLine);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while sending a tip.' });
  }
};

/**
 * Updates the status of a help request of the project
 *
 * @author Janick Michot
 *
 * @param req
 * @param res
 */
const updateHelpRequest = async (req, res) => {
  const { helpRequestId, status } = req.body ?? {};
  const isValidInput = helpRequestId && ['answered', 'unanswered'].includes(status);
  if (!isValidInput) return res.status(400).json({ message: 'Invalid help request or status.' });

  try {
    const helpRequest = await db.HelpRequest.findOne({ where: { id: helpRequestId, projectId: req.params.projectId } });
    if (!helpRequest) return res.status(404).json({ message: 'Help request not found.' });

    await helpRequest.update({ status });
    res.status(200).json(helpRequest);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while updating the help request.' });
  }
};

/**
 * Returns all help requests of a project, each with the best submission of the user.
 * Optional query: ?userId=someUserId
 * Assumes: a valid :projectId
 * Assumes: it's established that the request was made a legit owner of the project
 * @author Janick
 */
const getAllHelpRequests = async (req, res) => {
  const projectId = req.params.projectId;
  const userId = req.query.userId ?? null;

  try {
    const data = await helpRequestSrv.getAllHelpRequestsForProject(projectId, userId);
    const orderBy = [
      ['testResult', 'DESC'],
      ['updatedAt', 'DESC'],
    ];

    // Best submission per help request
    await Promise.all(
      data.map(async (helpRequest) => {
        const submissions = await submissionSrv.getSubmissions(projectId, helpRequest.userId, null, orderBy);
        helpRequest.dataValues.bestSubmission = submissions[0];
      }),
    );

    res.status(200).json(data);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching help request data.' });
  }
};

/**
 * Returns a help request with the files of the user.
 * Assumes: a valid combination of :projectId and :helpRequestId
 * @author Janick Michot
 * @param req
 * @param res
 */
const getHelpRequest = async (req, res) => {
  try {
    const helpRequest = await helpRequestSrv.getHelpRequestById(req.params.helpRequestId);
    helpRequest.userRole = 'help';
    res.status(200).json(helpRequest);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching the help request.' });
  }
};

/**
 * Returns the versions of a project that users saved
 * @param req
 * @param res
 */
const getAllUserProjectsForProject = async (req, res) => {
  try {
    const result = await db.UserProject.findAll({
      attributes: ['id', 'updatedAt', 'isLastStoredByOwner', 'projectId', 'courseId'],
      where: { projectId: req.params.projectId },
      include: [
        { model: db.User, as: 'user', attributes: [['id', 'userId'], 'username'] },
        { model: db.Project, as: 'project', attributes: [['id', 'projectId'], 'projectname'] },
      ],
      order: [['updatedAt', 'asc']],
    });
    res.status(200).json(result);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching the user projects.' });
  }
};

/**
 * Returns the version of a project that a user saved, combined with the hidden files of the project,
 * such that an owner can inspect it as a full project.
 * Assumes: the combination of :projectId and :userprojectId is valid (mw.isValidProjectIdAndUserprojectIdCombo)
 * @param req
 * @param res
 */
const getUserProjectForProject = async (req, res) => {
  const { projectId, userprojectId } = req.params;

  try {
    const userProject = await db.UserProject.findOne({
      where: { id: userprojectId },
      attributes: ['id', 'lastUId', 'files', 'updatedAt'],
      include: [
        {
          model: db.Project,
          as: 'project',
          attributes: ['id', 'projectname', 'language', 'description'],
        },
        { model: db.User, as: 'user', attributes: ['id', 'username'] },
        { model: db.Course, as: 'course', attributes: ['id', 'coursename'], required: false },
      ],
    });
    if (!userProject) return res.status(404).json({ message: 'User version not found.' });

    // The user version contains no hidden files
    const projectHiddenFiles = await db.Project.findOne({
      where: { id: projectId },
      include: [
        {
          model: db.File,
          as: 'fileSet',
          where: { isHidden: true },
          attributes: [
            'id',
            'filename',
            'path',
            'uniqueId',
            'parentUId',
            'isFolder',
            'content',
            'isHidden',
            'isStatic',
          ],
        },
      ],
    });
    const hiddenFiles = projectHiddenFiles?.fileSet ?? [];

    // The uniqueIds of user files and hidden files might overlap
    const { fileSet, lastUId } = projectSrv.recalculateUniqueIds(JSON.parse(userProject.files).concat(hiddenFiles));

    res.status(200).json({
      userprojectId: userProject.id,
      projectId: userProject.project.id,
      projectname: userProject.project.projectname,
      language: userProject.project.language,
      description: userProject.project.description,
      lastUId,
      fileSet,
      course: userProject.course,
      userRole: 'userproject',
      username: userProject.user.username,
      updatedAt: userProject.updatedAt,
    });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching the user version of the project.' });
  }
};

module.exports = {
  getProjectSettings,
  getFullProject,
  getLimitedProject,
  getSampleSolution,
  getUserProject,
  putProjectSettings,
  deleteProject,
  createProjectForUser,
  putProject,
  putProjectForUser,
  getUserProjects,
  runLimitedActionOnProject,
  runActionOnProject,
  startContainer,
  stopContainer,
  initLtiSession,
  createSubmission,
  createOwnerSubmission,
  getAllSubmissions,
  getSubmission,
  createHelpRequest,
  updateHelpRequest,
  getAllHelpRequests,
  getHelpRequest,
  getAllUserProjectsForProject,
  getUserProjectForProject,
  createOwnerHelpRequest,
  requestHint,
};
