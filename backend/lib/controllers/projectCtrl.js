'use strict';

/**
 *
 * Created by haches on 6/9/14.
 *
 * The controller for handling requests related
 * to a project.
 *
 *
 */

const db = require('../models');
const _ = require('lodash');
const Sequelize = require('sequelize');
const Promise = require('bluebird');
const oauthSignature = require('oauth-signature');
const projectSrv = require('../services/projectSrv.js');
const submissionSrv = require('../services/submissionSrv.js');
const ltiSrv = require('../services/ltiSrv.js');
const courseSrv = require('../services/courseSrv.js');
const { isCourseOfProject } = courseSrv;
const chatSrv = require('../services/chatSrv.js');
const config = require('../config/config.js');
const templateSrv = require('../services/templateSrv.js');
const compilationSrv = require('../services/compilationSrv.js');
const mantraSrv = require('../services/mantraSrv.js');
const testingSrv = require('../services/testingSrv.js');
const ioTestingSrv = require('../services/ioTestingSrv.js');
const toolSrv = require('../services/toolSrv.js');
const logSrv = require('../services/logSrv.js');
const helpRequestSrv = require('../services/helpRequestSrv');

/**
 * Function that only returns the information the current user is an authorized owner
 * of the project. Will return a 204 status code.
 *
 * Requires: mw.isValidProjectId && mw.isAuth && mw.isOwner
 */
const isAuthorizedOwner = function (req, res) {
  // we return a success but no data
  res.status(204).end();
};

const languages = ['Java', 'Java-JUnit', 'Python', 'Python-UnitTest'];

/**
 * Returns an error message if the project name or language is invalid
 */
const validateProject = function (body) {
  if (typeof body?.projectname !== 'string' || !body.projectname.trim()) return 'Project name is required.';
  if (!languages.includes(body.language)) return 'Invalid language.';
  return null;
};

/**
 * Returns the data that is relevant for the settings of a project.
 * Assumes: user is authenticated, user is project owner
 */
const getProjectSettings = function (req, res) {
  // extract the id from the route
  var projectId = req.params.projectId;

  db.Project.findOne({
    where: { id: projectId },
    attributes: [
      'id',
      'projectname',
      'description',
      'language',
      'code',
      'isPrivate',
      'isSubmissionAllowed',
      'isLtiAllowed',
      'ltiKey',
      'ltiSecret',
    ],
    include: [
      { model: db.User, as: 'ownerSet', attributes: ['username'] },
      { model: db.User, as: 'userSet', attributes: ['username'] },
      { model: db.Course, as: 'courseSet', required: false, attributes: ['id'] },
    ],
  })
    .then(function (prj) {
      logSrv.addPageLog(logSrv.events.accessProjectProfileEvent(req));
      res.status(200).json(prj);
    })
    .catch(function (err) {
      console.log(err);
      res.sendStatus(500);
    });
};

/**
 * Returns a full project, i.e. including the files that belong to it, for displaying in the IDE.
 * Assumes: the projectId in the route is valid
 */
const getFullProject = async function (req, res) {
  try {
    // extract the id from the route
    const projectId = req.params.projectId;

    // extract the course id from the url parameters
    const courseId = parseInt(req.query.courseId);

    const prj = await db.Project.findOne({
      where: { id: projectId },
      attributes: ['id', 'projectname', 'language', 'description', 'lastUId', 'isSubmissionAllowed'],
      include: [
        {
          model: db.Course,
          as: 'courseSet',
          attributes: ['coursename', 'contextId', 'description', 'id'],
          through: { attributes: [] },
          include: [{ model: db.CourseOption, as: 'courseOptions', attributes: ['option', 'value'] }],
        },
        { model: db.File, as: 'fileSet', required: false },
        { model: db.File, as: 'configFile', where: { filename: 'codeboard.json' }, required: false },
        { model: db.File, as: 'projectDescription', where: { filename: 'projectDescription.html' }, required: false },
        { model: db.File, as: 'sampleSolution', where: { filename: 'sampleSolution.html' }, required: false },
      ],
    });

    // if project id doesn't exist, show 404
    if (prj === null) return res.status(404).json({ message: 'The project does not exist.' });

    /* logging */
    logSrv.addPageLog(logSrv.events.openFullProjectEvent(req));
    /* end of logging */

    // set the role of the user
    prj.dataValues.userRole = 'owner';

    // if a course id is set we copy into 'course'
    if (req.query.courseId && prj.courseSet.length > 0) {
      prj.dataValues.course = prj.courseSet.find((course) => course.id === courseId);
    }

    res.status(200).json(prj);
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'Error while fetching project data.' });
  }
};

/**
 * Returns a limited project, i.e. with files but without files that are marked as hidden.
 * Assumes: the projectId in the route is valid
 */
const getLimitedProject = async function (req, res) {
  try {
    // extract the id from the route
    var projectId = req.params.projectId;

    // extract the course id from the url parameters
    var courseId = req.query.courseId ? parseInt(req.query.courseId) : null;

    // userId is used to check wheter sample solution can be sent to client
    var userId;

    if (req.user) {
      userId = req.user.id;
    } else {
      userId = -1;
    }

    const projectQuery = {
      attributes: ['id', 'projectname', 'language', 'description', 'lastUId', 'isSubmissionAllowed'],
      include: [
        {
          model: db.Course,
          as: 'courseSet',
          attributes: ['coursename', 'contextId', 'description', 'id'],
          through: { attributes: [] },
          include: [{ model: db.CourseOption, as: 'courseOptions', attributes: ['option', 'value'] }],
        },
        { model: db.File, as: 'fileSet', where: { isHidden: false }, required: false },
        { model: db.File, as: 'configFile', where: { filename: 'codeboard.json' }, required: false },
        { model: db.File, as: 'projectDescription', where: { filename: 'projectDescription.html' }, required: false },
      ],
    };

    const project = await db.Project.findByPk(projectId, projectQuery);

    // if project id doesn't exist, show 404
    if (project === null) {
      return res.status(404).json({ message: 'The project does not exist.' });
    } else {
      logSrv.addPageLog(logSrv.events.openLimitedProjectEvent(req));

      // set the role of the user
      project.dataValues.userRole = 'user';

      // we only want one course in a limited call
      if (req.query.courseId && project.courseSet.length > 0) {
        project.dataValues.course = project.courseSet.find((course) => course.id === courseId);
      }
      delete project.dataValues.courseSet; // we delete the courseSet in a limited call

      // users don't get the checks of the tests and the texts of the tips
      const configFiles = [project.configFile, ...project.fileSet.filter(projectSrv.isConfigFile)].filter(Boolean);
      for (const file of configFiles) {
        file.setDataValue('content', projectSrv.filterConfigForUsers(file.content));
      }

      // the sample solution only after a successful submission and if the action isn't hidden
      const sampleSolution = await getSampleSolutionFile(projectId, userId, project.dataValues.course?.id ?? null);
      if (sampleSolution) project.dataValues.sampleSolution = sampleSolution;

      res.status(200).json(project);
    }
  } catch (err) {
    console.log(err);
    return res.status(500).json({ message: 'Error while fetching limited project data.' });
  }
};

/**
 * Returns the sample solution file of a project for a user: only after a successful submission
 * and only if the action sampleSolution isn't hidden; null otherwise.
 */
const getSampleSolutionFile = async function (projectId, userId, courseId) {
  const submission = await projectSrv.checkSubmission(projectId, userId, courseId);
  if (!submission) return null;

  const projectConfig = await projectSrv.getProjectConfig(projectId);
  const sampleSolutionHidden = await projectSrv.isActionHidden(projectId, projectConfig, courseId, 'sampleSolution');
  if (sampleSolutionHidden) return null;

  return db.File.findOne({ where: { ProjectId: projectId, filename: 'sampleSolution.html' } });
};

/**
 * Returns only the sample solution after a successful submission.
 */
const getSampleSolution = async function (req, res) {
  const projectId = req.params.projectId;
  const courseId = req.query.courseId ? Number(req.query.courseId) : null;

  try {
    const isValidCourse = await isCourseOfProject(courseId, projectId);
    if (!isValidCourse) {
      return res.status(400).json({ msg: 'The project is not part of the course.' });
    }

    const sampleSolution = await getSampleSolutionFile(projectId, req.user.id, courseId);
    if (!sampleSolution) return res.status(404).json({ msg: 'No sample solution found.' });

    res.status(200).json(sampleSolution.content);
  } catch (err) {
    console.log('Error while fetching sample solution: ' + err.message);
    return res.status(500).json({ message: 'Error while fetching sample solution.' });
  }
};

/**
 * Get the version of a project as stored by a user (who's not the owner).
 * The user is identified via the auth cookie and NOT via the parameter :userId in the Url.
 * Assume: valid projectId
 * Assume: user is authenticated
 */
const getUserProject = async function (req, res) {
  // Note: we actually don't use the :username from the Url.
  // The user is identified via the authorization cookie.
  // That also gives us direct access to the user's id which we use to lookup the user's version of the project.

  const projectId = req.params.projectId;
  const userId = req.user.id;

  // no course: null
  const courseId = req.query.courseId || null;

  try {
    const userProject = await db.UserProject.findOne({
      where: { projectId: projectId, userId: userId, courseId: courseId },
      include: [
        {
          model: db.Course,
          as: 'course',
          attributes: ['id', 'coursename'],
          include: [{ model: db.CourseOption, as: 'courseOptions', attributes: ['option', 'value'] }],
        },
      ],
    });

    // no project found, so we return a 404
    if (!userProject) {
      return res.status(404).json({ msg: "The current user doesn't have a version stored for project " + projectId });
    }

    // check for successful submission
    const submission = await db.Submission.findOne({
      where: { projectId: projectId, userId: userId, testResult: 1, courseId: courseId },
      order: [['createdAt', 'DESC']],
    });

    // remove the sampleSolution from the files array > to do: redundant check because of existing users sample solution is still stored in userprojects table
    // the IDE uses codeboard.json of the project, older versions stored the full one
    const isProjectFile = (file) => file.filename === 'sampleSolution.html' || projectSrv.isConfigFile(file);
    const userFiles = JSON.parse(userProject.files).filter((file) => !isProjectFile(file));

    // send back the user's version of the project
    res.status(200).json({
      project: {
        lastUId: userProject.lastUId,
        userProjectId: userProject.id,
      },
      course: userProject.course,
      files: userFiles,
      projectCompleted: !!submission,
      lastSubmissionHasReview: !!(submission && submission.hasCodeReview),
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'Error while fetching the user version of the project.' });
  }
};

/**
 * Function to update the settings of a project.
 * Requires: user is authenticated, user is project owner.
 */
const putProjectSettings = async function (req, res) {
  const error = validateProject(req.body);
  if (error) return res.status(400).json({ message: error });

  const ownerNames = req.body.ownerSet;
  const userNames = req.body.userSet ?? [];
  if (!Array.isArray(ownerNames) || !ownerNames.length || !Array.isArray(userNames)) {
    return res.status(400).json({ message: 'A project needs at least one owner.' });
  }

  try {
    // Unknown usernames
    const names = [...new Set([...ownerNames, ...userNames])];
    const users = await db.User.findAll({
      where: { username: { [Sequelize.Op.in]: names } },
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
    const selectedCourseIds = (req.body.courseSet ?? []).map(Number).filter((id) => ownCourseIds.includes(id));

    await prj.update({
      projectname: req.body.projectname.trim(),
      description: req.body.description,
      language: req.body.language,
      isPrivate: !!req.body.isPrivate,
      isSubmissionAllowed: !!req.body.isSubmissionAllowed,
      isLtiAllowed: !!req.body.isLtiAllowed,
      ltiKey: req.body.ltiKey,
      ltiSecret: req.body.ltiSecret,
    });
    await prj.setCourseSet([...otherCourseIds, ...selectedCourseIds]);
    await prj.setOwnerSet(usersByName(ownerNames));
    await prj.setUserSet(usersByName(userNames));

    logSrv.addPageLog(logSrv.events.updateProjectProfileEvent(req));
    res.status(200).json({ message: 'Project data saved.' });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'Error while updating project settings' });
  }
};

/**
 * Deletes a project.
 * Assumes: a valid projectId
 * Assumes: the user calling has the right to delete a project (e.g. is the owner)
 */
const deleteProject = function (req, res) {
  // get the projectId from the request
  var projectId = req.params.projectId;

  // TODO: the sequelize destroy() will delete a project and it's associated files
  // but it does not clean up the projectsOwners table or the projectsUsers table
  // this might be a bug that fixed in a newer version with onDelete: 'CASCADE'
  // TODO: test once upgrade to newer sequelizejs version

  db.Project.findByPk(projectId)
    .then(function (prj) {
      // note: it's save to assume that the project exists because the route middelware checks it
      // delete the project
      return prj.destroy();
    })
    .then(function () {
      // the project was deleted successfully
      res.status(200).json({ msg: 'Project deletion successful.' });
    })
    .catch(function (err) {
      console.log(err);
      res.status(500).json({ msg: 'Failure while trying to delete the project.' });
    });
};

/**
 * Creates a new project for the authenticated user.
 * Assumes: user is authenticated
 */
const createProjectForUser = async function (req, res) {
  const error = validateProject(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const project = await db.Project.create({
      projectname: req.body.projectname.trim(),
      description: req.body.description,
      language: req.body.language,
      isPrivate: !!req.body.isPrivate,
      lastUId: 20, // TODO: this needs to be calculated based on the number of files in the project
    });

    const files = await templateSrv.createProjectFromTemplate(project.language);
    if (!Array.isArray(files)) throw new Error('No template for ' + project.language);

    await project.setFileSet(files);
    await project.setOwnerSet([req.user.id]);

    logSrv.addPageLog(logSrv.events.createProjectEvent(req, project.id));
    res.status(201).json({ message: 'Successfully created project.', id: project.id });
  } catch (err) {
    console.log(err);
    logSrv.addPageLog(logSrv.events.failedCreateProjectEvent(req));
    res.status(500).json({ message: 'Error while create project for user.' });
  }
};

/**
 * Updates a project that is identified through the :projectId in the URL.
 * @param req must have at least the properties 'files' with an array of files and 'project' that has information
 * about the 'lastUId'. Note that the function expects the files array to represent the full project. Files that
 * are not part of the request are treated as if they were deleted by the user and will be deleted from the database.
 * @param res a json response which is either 200 or 500
 */
const putProject = async function (req, res) {
  // get the projectId
  const projectId = req.params.projectId;
  const files = Array.isArray(req.body.files) ? req.body.files : [];

  // the project can't be compiled or run without codeboard.json
  if (!files.some((file) => file.path === 'Root' && file.filename === 'codeboard.json' && !file.isFolder)) {
    return res.status(400).json({ message: 'The project must contain the file Root/codeboard.json.' });
  }
  if (!Number.isInteger(req.body.project?.lastUId)) {
    return res.status(400).json({ message: 'The project must contain a lastUId.' });
  }

  try {
    // all or nothing, a failed query must not leave a half saved project
    await db.sequelize.transaction(async (transaction) => {
      // first we need to find out all the ids of the files that belong to project
      const project = await db.Project.findOne({
        where: { id: projectId },
        include: [{ model: db.File, as: 'fileSet', attributes: ['id'] }],
        transaction,
      });

      // files with 'id > 0' belong to a file in the db and should be updated, files with 'id < 0' are new
      const filesToUpdate = files.filter((file) => file.id > 0);
      const newFiles = files.filter((file) => file.id < 0);

      // delete the files that are missing from the request
      const fileIdsToDelete = _.difference(
        project.fileSet.map((file) => file.id),
        filesToUpdate.map((file) => file.id),
      );
      await projectSrv.removeFilesFromProject(fileIdsToDelete, project, transaction);

      await projectSrv.updateExistingFiles(filesToUpdate, project, transaction);
      await projectSrv.addNewFiles(newFiles, project, transaction);

      // we need to update the lastUId that was send as part of the request
      project.lastUId = req.body.project.lastUId;
      await project.save({ transaction });
    });

    res.status(200).json({ message: 'Project successfully updated.' });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'Error while updating the project.' });
  }
};

/**
 * Save a a version of a project for a user must access project via a course (but not the owner of the project).
 * Assumes: a valid projectId
 * Assumes: the user is authenticated
 * Assumes: request body has lastUId info and files array
 */
const putProjectForUser = async function (req, res) {
  const projectId = req.params.projectId;
  const courseId = req.body.courseId ?? null;
  const userId = req.user.id;
  const msg = 'User project successfully saved.';

  try {
    const isValidCourse = await isCourseOfProject(courseId, projectId);
    if (!isValidCourse) {
      return res.status(400).json({ msg: 'The project is not part of the course.' });
    }

    const lastUId = req.body.project.lastUId;
    const files = JSON.stringify(req.body.files);

    // if the user already has a saved version of the project we need to update it
    // otherwise we need to create a new saved version for the user
    const [userProject, created] = await db.UserProject.findOrCreate({
      where: { projectId: projectId, userId: userId, courseId: courseId },
      defaults: { lastUId, files },
    });
    if (created) return res.status(201).json({ msg });

    await userProject.update({ lastUId, files });
    res.status(200).json({ msg });
  } catch (err) {
    res.status(500).json({ msg: 'Fehler beim Speichern einer User-Version: ' + JSON.stringify(err) });
  }
};

/**
 * Returns the projects for a user.
 * Depending if the user is looking at his own profile, a different set
 * of information is returned than when looking at some other users profile.
 */
const getUserProjects = async function (req, res) {
  // the part of the URI that has the user name
  const requestedUser = req.params.username;

  try {
    if (req.isAuthenticated() && requestedUser === req.user.username) {
      // the user is authenticated and wants his own projects
      const usr = await db.User.findOne({
        attributes: ['username', 'emailPublic', 'name', 'url', 'location', 'institution'],
        where: { username: req.user.username },
        include: [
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
        ],
      });
      return res.status(200).json(usr);
    }

    // only get the public information of the requested user
    const usr = await db.User.findAll({
      where: { username: requestedUser },
      attributes: ['username', 'emailPublic', 'name', 'url', 'location', 'institution'],
      include: [
        {
          model: db.Project,
          where: { isPrivate: false },
          required: false,
          as: 'ownerSet',
          include: [{ model: db.User, as: 'ownerSet', attributes: ['username'] }],
          attributes: ['id', 'projectname', 'language', 'description', 'createdAt', 'isPrivate'],
        },
      ],
    });

    if (usr.length === 0) return res.status(404).json({ msg: 'The requested user does not exist' });
    res.status(200).json(usr[0]);
  } catch (err) {
    console.log("Error retrieving user's project data: " + err);
    res.status(500).json({ message: 'Error while fetching user projects.' });
  }
};

// Start and stop only accept the containers this session got, the last ones are enough
const maxSessionContainers = 50;
const rememberContainer = function (req, result) {
  const containerId = result?.startUrl?.match(/^\/api\/startContainer\/[^/]+\/([^/?]+)\/start/)?.[1];
  if (!containerId) return;
  req.session.containerIds = [...(req.session.containerIds ?? []), containerId].slice(-maxSessionContainers);
};

/**
 * Post of a project; used for compilation, running, interfaceView, flatView, contractView,
 * classDescendants, classAncestors, classClients, classSuppliers, and featureCallers.
 * @param req req.body.action: action to perform
 * @param res
 */
const _runActionOnProject = function (req, res) {
  // the payload of the request
  var data = req.body;
  data.projectId = req.params.projectId;
  data.userId = req.user.id;

  // the actions that should be performed
  var action = data.action;

  // start the logs-timer to measure how long the request takes
  var start = logSrv.startTimer();

  // can we use this condition for compileandrun? Before the else condition was triggered
  // this is used for "Test (compile)" and "Run" (compileandrun) button
  if (action === 'compile' || action === 'compileandrun') {
    compilationSrv
      .compile(data)
      .then(function (result) {
        logSrv.addActionLog(req, start, data, '');
        rememberContainer(req, result);
        res.status(200).json(result);
      })
      .catch(function (err) {
        console.log('Error in compile: ' + JSON.stringify(err));

        // TODO: what and how are errors returned from the service?
        logSrv.addActionLog(req, start, data, ' error compiling ' + JSON.stringify(err));

        if (err && err.statusCode && err.msg) {
          res.status(err.statusCode).json({ output: err.msg });
        } else {
          res.status(500).json({ msg: 'Unknown error: ' + JSON.stringify(err) });
        }
      });
  } else if (action === 'test') {
    switch (data.testData.method) {
      case 'ioTest':
        ioTestingSrv
          .ioTestSingle(data)
          .then(function (testResult) {
            logSrv.addActionLog(req, start, data, '');
            res.send(testResult);
          })
          .catch(function (err) {
            logSrv.addActionLog(req, start, data, ' error testing ' + JSON.stringify(err));
            res.status(500).send(err);
          });
        break;

      // funktioniert nicht!!
      case 'unitTest':
        testingSrv
          .test(data, false)
          .then(function (result) {
            logSrv.addActionLog(req, start, data, '');
            res.send(result);
          })
          .catch(function (err) {
            logSrv.addActionLog(req, start, data, ' error testing ' + JSON.stringify(err));
            res.status(500).send(err);
          });
        break;

      default:
        res.status(500).json({ output: 'Keine Testdaten vorhanden' });
        break;
    }
  } else if (action === 'tool') {
    toolSrv
      .tool(data)
      .then(function (result) {
        logSrv.addActionLog(req, start, data, '');
        res.send(result);
      })
      .catch(function (err) {
        // the toolSrv will return an error object {statusCode:, msg: }
        if (err && err.statusCode && err.msg) {
          logSrv.addActionLog(req, start, data, ' error tool action ' + JSON.stringify(err));
          res.status(err.statusCode).json({ msg: err.msg });
        } else if (err && err.message && err.name) {
          // in case a connection to the server can't even be established
          res.status(500).json({ msg: err.message });
        }
      });
  } else {
    mantraSrv
      .executeCommand(data)
      .then(function (result) {
        logSrv.addActionLog(req, start, data, '');

        // TODO: with the new WS Mantra, we no longer have access to resut. How could we remove the testResult now?
        // check if the output contains a test result and if yes, we should remove it before sending it to the user
        //result.output = projectSrv.removeTestResult(result.output);

        // send the cleaned result
        rememberContainer(req, result);
        res.status(200).json(result);
      })
      .catch(function (err) {
        // and error was returned, e.g. a 404 that the project with the given id could not be run
        logSrv.addActionLog(req, start, data, ' error other action ' + JSON.stringify(err));

        if (err && err.statusCode && err.msg) {
          res.status(err.statusCode).json({ msg: err.msg });
        } else {
          res.status(500).json({ msg: 'Unknown error: ' + JSON.stringify(err) });
        }
      });
  }
};

/**
 * Executes an action (e.g. 'compile', 'run') on a project.
 * Because the caller has limited access to the project, the request will be merged with additional files or
 * data that is need to execute the requested action.
 * Assumes: projectId identifies a valid project
 * @param req request containing the files, the action etc.
 * @param res response that will be returned to the caller
 */
const runLimitedActionOnProject = async function (req, res) {
  // A run reuses the last compilation and needs no files
  if (req.body.action !== 'run') {
    try {
      const protectedFiles = await projectSrv.getProtectedFilesOfProject(req.params.projectId);
      req.body.files = projectSrv.getCombinedFiles(protectedFiles, req.body.files);
    } catch (err) {
      console.log(err);
      return res.status(500).json({ msg: 'Error while loading the project files.' });
    }
  }

  // Users only know the test by its number, the checks come from the project
  if (req.body.action === 'test') {
    try {
      const projectConfig = await projectSrv.getProjectConfig(req.params.projectId);
      const ioTests = [].concat(projectConfig.Testing?.ioTests ?? []);
      const projectTest = ioTests[req.body.testData?.index];
      if (!projectTest) return res.status(400).json({ msg: 'The test does not exist.' });
      req.body.testData = { ...projectTest, method: 'ioTest', id: req.body.testData.id };
    } catch (err) {
      console.log(err);
      return res.status(500).json({ msg: 'Error while loading the tests.' });
    }
  }

  _runActionOnProject(req, res);
};

/**
 * Executes an action (e.g. 'compile', 'run') on a project (as an owner).
 * @param req request containing the files, the action etc.
 * @param res response that will be returned to the caller
 */
var runActionOnProject = function (req, res) {
  // we don't have any additional files because the user should have send everything
  _runActionOnProject(req, res);
};

const startContainer = async function (req, res) {
  const isOwnContainer = (req.session.containerIds ?? []).includes(req.params.containerId);
  if (!isOwnContainer) return res.status(403).json({ msg: 'The container belongs to another session.' });

  try {
    await mantraSrv.startContainer(req.url, req.params.mantraId, req.params.containerId);
    res.status(200).json({ msg: 'Container started.' });
  } catch (err) {
    // no status code: Mantra not reachable
    res.status(err.statusCode ?? 500).json({ msg: 'The container could not be started.' });
  }
};

const stopContainer = async function (req, res) {
  const isOwnContainer = (req.session.containerIds ?? []).includes(req.params.containerId);
  if (!isOwnContainer) return res.status(403).json({ msg: 'The container belongs to another session.' });

  try {
    await mantraSrv.stopContainer(req.url, req.params.mantraId, req.params.containerId);
    res.status(200).json({ msg: 'Container stopped.' });
  } catch (err) {
    // no status code: Mantra not reachable
    res.status(err.statusCode ?? 500).json({ msg: 'The container could not be stopped.' });
  }
};

/**
 * Handles the initial POST request that comes from an
 * LTI tool consumer. The request contains various information
 * that we persist in the database as an LtiSession.
 * If the caller does not authenticate as a valid LTI tool consumer or
 * the called project does not allow for LTI access, a 401 is returned.
 * Assumes: - A :projectId in the route that is a valid project id.
 *          - The lti request is authorized
 */
const initLtiSession = function (req, res) {
  // the id of project
  var _projectId = req.params.projectId;

  // the contextId used to assign a session to a course
  var contextId = req.body.context_id;

  // check if a user is already logged in
  if (req.isAuthenticated() && typeof contextId !== 'undefined') {
    // look for a course with the contextId sent from moodle
    return db.Course.findOne({
      where: { contextId: contextId },
    }).then(function (course) {
      // create lti session
      return db.LtiSession.create({
        UserId: req.user.id,
        ProjectId: _projectId,
        lisResultSourcedid: req.body.lis_result_sourcedid,
        lisOutcomeServiceUrl: req.body.lis_outcome_service_url,
        oauthNonce: req.body.oauth_nonce,
        oauthTimestamp: req.body.oauth_timestamp,
        oauthConsumerKey: req.body.oauth_consumer_key,
        oauthSignatureMethod: req.body.oauth_signature_method,
        oauthVersion: req.body.oauth_version,
        oauthSignature: req.body.oauth_signature,
        CourseId: course !== null ? course.id : null,
      })
        .then(function (ltiSession) {
          if (ltiSession !== null) {
            return ltiSession;
          }
          const error = new Error('Error while creating an LTI session in the database.');
          error.statusCode = 500;
          return Promise.reject(error);
        })
        .then(function (ltiSession) {
          // we've store the information about this lti session, now we redirect
          // the redirect triggers a GET request for the project and has the parameters
          // the can be used to identify the lti session when the user submits her solution

          // encode the userId so we can put is a URL parameter
          var _userId = encodeURIComponent(req.body.user_id);

          // encode the return to course url so the user can return to the course page after successfully submitting solution
          var _returnUrl = encodeURIComponent(req.body.launch_presentation_return_url);

          // return a redirect; this will trigger a 'get' request for the project with parameters about the user and lti session
          var _uriParams = encodeURI(
            'ltiSessionId=' +
              ltiSession.id +
              '&ltiUserId=' +
              _userId +
              '&ltiNonce=' +
              req.body.oauth_nonce +
              '&ltiReturnUrl=' +
              _returnUrl,
          );

          // LTI allows the tool consumer, e.g. edX, to send custom parameters as part of the initial
          // LTI request. Those custom parameters are part of the req.body and are prefixed with "custom_".
          // See also https://www.imsglobal.org/specs/ltiv1p1p1/implementation-guide#toc-3
          // We want to extract any custom parameter and rewrite them to normal URL query strings so Codeboard can handle them.
          // All LTI custom parameters will start with the keyword "custom_" so we look for those.
          for (var propertyInReqBody in req.body) {
            // remove the custom_project_id from the uri parameters as it is not needed in final uri
            if (propertyInReqBody.substring(0, 7) === 'custom_' && propertyInReqBody !== 'custom_project_id') {
              // get the parameter in from key=value (but remove the prefixed "custom_")
              var parameter = propertyInReqBody.substring(7) + '=' + req.body[propertyInReqBody];

              // append the parameter as a new uri parameter
              _uriParams += '&' + parameter;
            }
          }

          if (ltiSession.CourseId !== -1) {
            return res.redirect('/courses/' + ltiSession.CourseId + '/projects/' + _projectId + '?' + _uriParams);
          }
          return res.redirect('/projects/' + _projectId + '?' + _uriParams);
        })
        .catch(function (err) {
          console.log('Error in projectjs.initLtiSession: ' + JSON.stringify(err));

          if (err && err.statusCode === 401) {
            return res.status(401).json({
              msg: 'You are not authorized to access this page. Please check that this project allows for LTI access and that key/secret are correct.',
            });
          } else if (err && err.statusCode === 500) {
            return res.status(500).json({
              msg: 'Error while creating an LTI session. Please try again. If the error persists, please contact support.',
            });
          }
          return res.status(520).json({
            msg: 'An unknown error occurred. Please try again. If the error persists, please contact support.',
          });
        });
    });
  } else {
    return res.status(401).json({ msg: 'You are not authorized to access this course.' });
  }
};

/**
 * todo löschen sobal neue funktion steht
 *
 * Handles the initial POST request that comes from an
 * LTI tool consumer. The request contains various information
 * that we persist in the database as an LtiSession.
 * If the caller does not authenticate as a valid LTI tool consumer or
 * the called project does not allow for LTI access, a 401 is returned.
 * Assumes: - A :projectId in the route that is a valid project id.
 *          - The lti request is authorized
 */
const _initLtiSession = function (req, res) {
  // the id of project
  var _projectId = req.params.projectId;

  // the lti POST might have a query string such as: /lti/project/17?view=1.0-2.1
  // we want to forward the query string as part of our redirect
  // to do this we rely on Node 'url' package to get access to the unparsed query string (using expressjs we would only get the parsed version)
  // see also: http://expressjs.com/4x/api.html#req.originalUrl
  // see also: https://nodejs.org/api/http.html#http_message_url
  var queryString = require('url').parse(req.originalUrl).query;

  /**
   * Function to check if a request from an LTI request for a project is authorized.
   * @param req the request that was send by the LTI tool consumer (e.g. edX or Moodle)
   * @return {boolean} returns true it the oauth_signature matches with the LTI settings
   */
  var isRequestAuthorized = function (req, ltiSecret) {
    // get all the properties of the body, except for the one that's 'oauth_signature'
    var _parameters = {};

    for (var property in req.body) {
      if (property !== 'oauth_signature') {
        _parameters[property] = req.body[property];
      }
    }

    // for oauth we need the method that was used for this request
    var _httpMethod = req.method;

    // Note: usually we would get the protocol through 'req.protocol'; in production we're behind a load balancer and thus LTI-Tool-Consumers use https but req.protocol will be http
    var protocol = req.protocol;
    if (process.env.NODE_ENV && process.env.NODE_ENV === 'production') {
      protocol = 'https';
    }
    // for oauth we need the full url that was used for this request
    var _url = protocol + '://' + req.get('host') + req.originalUrl;

    // for oauth we need the secret from the database (the lti key is part of the request already)
    var _consumerSecret = ltiSecret;
    // for oauth we need to put the tokenSecret property, even if we don't use it
    var _tokenSecret = '';

    // generate the signature for the request
    var _encodedSignature = oauthSignature.generate(_httpMethod, _url, _parameters, _consumerSecret, _tokenSecret);

    // check if the signature of the request matches the signature we calculated
    // Note: we decode the percentage encoding of the the calculated signature
    return req.body.oauth_signature === oauthSignature.Rfc3986.prototype.decode(_encodedSignature);
  };

  // after retrieving a project form the DB, we need to keep a reference to the project object
  var _prj;
  // after creating a ltiSession in the DB, we need to keep the reference to the ltiSession object
  var _ltiSession;

  // start by looking up the project details, especially regarding the lti settings
  db.Project.findByPk(_projectId)
    .then(function (prj) {
      // check if lti is enabled for this project and if the caller is authorized by knowing the key and secret
      if (!prj.isLtiAllowed || !isRequestAuthorized(req, prj.ltiSecret)) {
        // the caller is not an authorized LTI tool consumer
        const error = new Error(
          'The project does not allow access via LTI or the provided key/secret combination is wrong.',
        );
        error.statusCode = 401;
        return Promise.reject(error);
      } else {
        // store a reference to the project object
        _prj = prj;

        // the caller is an authorized LTI tool consumer so we create a db entry for the request
        return db.LtiSession.create({
          userId: req.body.user_id,
          lisResultSourcedid: req.body.lis_result_sourcedid,
          lisOutcomeServiceUrl: req.body.lis_outcome_service_url,
          oauthNonce: req.body.oauth_nonce,
          oauthTimestamp: req.body.oauth_timestamp,
          oauthConsumerKey: req.body.oauth_consumer_key,
          oauthSignatureMethod: req.body.oauth_signature_method,
          oauthVersion: req.body.oauth_version,
          oauthSignature: req.body.oauth_signature,
        });
      }
    })
    .then(function (ltiSession) {
      // we need to associate a project with each ltiSession (through a foreign key)
      if (ltiSession !== null) {
        _ltiSession = ltiSession;
        return ltiSession.setProject(_prj);
      } else {
        const error = new Error('Error while creating an LTI session in the database.');
        error.statusCode = 500;
        return Promise.reject(error);
      }
    })
    .then(function () {
      // we've store the information about this lti session, now we redirect
      // the redirect triggers a GET request for the project and has the parameters
      // the can be used to identify the lti session when the user submits her solution

      // encode the userId so we can put is a URL parameter
      var _userId = encodeURIComponent(req.body.user_id);

      // return a redirect; this will trigger a 'get' request for the project with parameters about the user and lti session
      var _uriParams = encodeURI(
        'ltiSessionId=' + _ltiSession.id + '&ltiUserId=' + _userId + '&ltiNonce=' + req.body.oauth_nonce,
      );

      // LTI allows the tool consumer, e.g. edX, to send custom parameters as part of the initial
      // LTI request. Those custom parameters are part of the req.body and are prefixed with "custom_".
      // See also https://www.imsglobal.org/specs/ltiv1p1p1/implementation-guide#toc-3
      // We want to extract any custom parameter and rewrite them to normal URL query strings so Codeboard can handle them.
      // All LTI custom parameters will start with the keyword "custom_" so we look for those.
      for (var propertyInReqBody in req.body) {
        if (propertyInReqBody.substr(0, 7) === 'custom_') {
          // get the parameter in from key=value (but remove the prefixed "custom_")
          var parameter = propertyInReqBody.substr(7) + '=' + req.body[propertyInReqBody];

          // append the parameter as a new uri parameter
          _uriParams += '&' + parameter;
        }
      }

      res.redirect('/projects/' + _projectId + '?' + _uriParams);
    })
    .catch(function (err) {
      console.log('Error in projectjs.initLtiSession: ' + JSON.stringify(err));

      if (err && err.statusCode === 401) {
        res.status(401).json({
          msg: 'You are not authorized to access this page. Please check that this project allows for LTI access and that key/secret are correct.',
        });
      } else if (err && err.statusCode === 500) {
        res.status(500).json({
          msg: 'Error while creating an LTI session. Please try again. If the error persists, please contact support.',
        });
      } else {
        res
          .status(520)
          .json({ msg: 'An unknown error occurred. Please try again. If the error persists, please contact support.' });
      }
    });
};

/**
 * Handles a new submission.
 * Assumes: a valid projectId in the route at :projectId
 */
const submit = async function (req, res, isOwner) {
  const projectId = req.params.projectId;
  const courseId = req.body.courseId ?? null;
  const userId = req.user.id;
  const data = Object.assign(req.body, { projectId, userId, courseId });

  try {
    const isValidCourse = await isCourseOfProject(courseId, projectId);
    if (!isValidCourse) {
      return res.status(400).json({ msg: 'The project is not part of the course.' });
    }

    const protectedFiles = await projectSrv.getProtectedFilesOfProject(projectId);
    const hiddenFileSet = protectedFiles.filter((file) => file.isHidden);
    data.files = projectSrv.getCombinedFiles(protectedFiles, req.body.files);

    const { ioTests } = await ioTestingSrv.testProjectForSubmission(data);
    const numTestsPassed = ioTests.filter((test) => test.status === 'success').length;
    const result = ioTests.length ? (1 / ioTests.length) * numTestsPassed : 0;

    // the grade only goes to Moodle if it's at least as good as the best one so far
    const submissions = await submissionSrv.getSubmissions(projectId, userId, courseId, [['testResult', 'DESC']]);
    const submitToLti = submissions.length === 0 || submissions[0].testResult <= result;

    const submissionRecord = {
      projectId: projectId,
      hasResult: ioTests.length > 0,
      testResult: result,
      numTestsPassed: numTestsPassed,
      numTestsFailed: ioTests.length - numTestsPassed,
      userId: userId,
      ltiSessionId: req.body.hasLtiData ? req.body.ltiData.ltiSessionId : -1,
      userFilesDump: JSON.stringify(data.filesInDefaultFormat),
      hiddenFilesDump: JSON.stringify(isOwner ? [] : hiddenFileSet),
      courseId: courseId,
    };

    logSrv.addPageLog(logSrv.events.submitEvent(req));

    // owners test their project, their submissions are not stored
    if (isOwner) {
      return res.status(200).json({
        msg: 'Your solution was successfully submitted but not stored in the db.',
        data: submissionRecord,
      });
    }

    const submission = await db.Submission.create(submissionRecord);
    if (submitToLti && submission.hasResult && submission.ltiSessionId !== -1) {
      const ltiUserId = req.body.ltiData.ltiUserId || -1;
      const ltiNonce = req.body.ltiData.ltiNonce || -1;
      const lti = await ltiSrv.submitGradeToLtiToolConsumer(
        projectId,
        submission.ltiSessionId,
        ltiUserId,
        ltiNonce,
        submission.testResult,
      );
      return res.status(lti.success ? 200 : 500).json({ msg: lti.msg, data: submission.dataValues });
    }

    res.status(200).json({ msg: 'Your solution was successfully submitted.', data: submission.dataValues });
  } catch (err) {
    if (err && err.statusCode && err.msg) {
      // all Mantra API calls would provide a statusCode and msg in case an error happend
      res.status(err.statusCode).json({ msg: err.msg });
    } else {
      // something else must have thrown the error. try to return the best error message possible
      res.status(500).json({ msg: err?.msg ?? String(err) });
    }
  }
};

const createSubmission = (req, res) => submit(req, res, false);
const createOwnerSubmission = (req, res) => submit(req, res, true);

/**
 * Returns all submissions for a given projectId.
 * Assumes: a valid :projectId
 * Assumes: it's established that the request was made a legit owner of the project
 */
const getAllSubmissions = function (req, res) {
  // get the projectId from the Url path
  var projectId = req.params.projectId;
  // there could be a query ?view=compact
  var _viewQuery = typeof req.query.view !== 'undefined' ? req.query.view : null;
  // there could be a query ?userId=someUserId
  var _userIdQuery = typeof req.query.userId !== 'undefined' ? req.query.userId : null;

  submissionSrv
    .getAllSubmissionsForProject(projectId, _viewQuery, _userIdQuery)
    .then(function (data) {
      res.status(200).json(data);
    })
    .catch(function (err) {
      console.log(err);
      res.status(500).json({ msg: 'Error while fetching submission data.' });
    });
};

const getSubmission = function (req, res) {
  var submissionId = req.params.submissionId;

  submissionSrv
    .getSubmissionById(submissionId)
    .then(function (submission) {
      // we could add this information here or on the client; what's better?
      submission.userRole = 'submission';

      res.status(200).json(submission);
    })
    .catch(function (err) {
      res.status(500).json({ msg: 'Error retrieving the submission with id ' + submissionId });
    });
};

// todo eigene Controller/Services für Help erstellen

/**
 * Create a new help request
 * @author Janick Michot
 *
 * @param req
 * @param res
 */
const helpRequest = async function (req, res, isOwner) {
  const projectId = req.params.projectId;
  const data = req.body;
  const courseId = data.courseId ?? null;
  const question = typeof data.question === 'string' ? data.question.trim() : '';
  if (!question || question.length > 2000) {
    return res.status(400).json({ msg: 'The question must have 1 to 2000 characters.' });
  }

  try {
    const isValidCourse = await isCourseOfProject(courseId, projectId);
    if (!isValidCourse) {
      return res.status(400).json({ msg: 'The project is not part of the course.' });
    }

    // we store the hidden files as part of a helpRequest
    // this guarantees that a teacher can check a submission exactly as it was when a student submitted
    // owners already have the hidden files in their own files
    const hiddenFileSet = isOwner ? [] : await projectSrv.getAllHiddenFilesOfProject(projectId, false);

    const helpRequest = await db.HelpRequest.create({
      status: 'unanswered',
      userFilesDump: JSON.stringify(data.filesInDefaultFormat),
      hiddenFilesDump: JSON.stringify(hiddenFileSet),
      projectId: projectId,
      userId: req.user.id,
      ltiSessionId: data.hasLtiData ? data.ltiData.ltiSessionId : -1,
      courseId: courseId,
    });

    // The question in the chat, the owners get a mail
    const chatLine = await chatSrv.addChatLine(req.user.username, projectId, {
      author: req.user.username,
      messageType: 'helpRequest',
      helpRequestId: helpRequest.id,
      message: JSON.stringify({
        cardHeader: 'Hilfe angefragt',
        cardBody: question,
        cardType: 'help',
        cardReference: `/projects/${projectId}/helprequests/${helpRequest.id}`,
      }),
    });
    if (!chatLine) throw new Error('The question could not be stored.');

    res.status(200).json(chatLine);
  } catch (err) {
    console.log(err);
    res.status(500).json({ msg: 'Error while create a help request.' });
  }
};

const createHelpRequest = (req, res) => helpRequest(req, res, false);
const createOwnerHelpRequest = (req, res) => helpRequest(req, res, true);

/**
 * Sends the next tip of codeboard.json (Help.tips) that the user hasn't got yet, as a chat line from Roby.
 * Assumes: the user has access to the project (route)
 */
const hint = async function (req, res, isOwner) {
  const projectId = req.params.projectId;
  const courseId = req.body.courseId ?? null;

  try {
    const isValidCourse = await isCourseOfProject(courseId, projectId);
    if (!isValidCourse) {
      return res.status(400).json({ msg: 'The project is not part of the course.' });
    }

    const projectConfig = await projectSrv.getProjectConfig(projectId);
    const areTipsHidden = await projectSrv.isActionHidden(projectId, projectConfig, courseId, 'tips');
    if (!isOwner && areTipsHidden) {
      return res.status(403).json({ msg: 'Tips are disabled for this project.' });
    }

    const tips = [].concat(projectConfig.Help?.tips ?? []);
    const sent = await chatSrv.getSentTipIndexes(req.user.id, projectId, tips);
    const tipIndex = tips.findIndex((tip, index) => !sent.includes(index));
    if (tipIndex === -1) return res.status(409).json({ msg: 'All tips have been sent.' });

    const tip = tips[tipIndex];
    const chatLine = await chatSrv.addChatLine(req.user.username, projectId, {
      author: config.avatarSettings.name,
      messageType: 'hint',
      message: JSON.stringify({
        cardHeader: tip.name,
        cardBody: tip.note,
        cardType: 'tip',
        cardReference: null,
        tipSent: true,
        tipIndex: tipIndex,
      }),
    });
    if (!chatLine) throw new Error('The tip could not be stored.');

    res.status(200).json(chatLine);
  } catch (err) {
    console.log(err);
    res.status(500).json({ msg: 'Error while sending a tip.' });
  }
};

const requestHint = (req, res) => hint(req, res, false);
const requestOwnerHint = (req, res) => hint(req, res, true);

/**
 * Updates the status of a help request of the project
 *
 * @author Janick Michot
 *
 * @param req
 * @param res
 */
const updateHelpRequest = async function (req, res) {
  const { helpRequestId, status } = req.body ?? {};
  if (!helpRequestId || !['answered', 'unanswered'].includes(status)) {
    return res.status(400).json({ msg: 'Invalid help request or status.' });
  }

  try {
    const helpRequest = await db.HelpRequest.findOne({ where: { id: helpRequestId, projectId: req.params.projectId } });
    if (!helpRequest) return res.status(404).json({ msg: 'Help request not found.' });

    await helpRequest.update({ status });
    res.status(200).json(helpRequest);
  } catch (err) {
    console.log(err);
    res.status(500).json({ msg: 'Error while updating a help request.' });
  }
};

/**
 * Returns all help requests for a given projectId.
 * Assumes: a valid :projectId
 * Assumes: it's established that the request was made a legit owner of the project
 * @author Janick
 */
const getAllHelpRequests = function (req, res) {
  // get the projectId from the Url path
  var projectId = req.params.projectId;
  // there could be a query ?view=compact
  var _viewQuery = typeof req.query.view !== 'undefined' ? req.query.view : null;
  // there could be a query ?userId=someUserId
  var _userIdQuery = typeof req.query.userId !== 'undefined' ? req.query.userId : null;

  helpRequestSrv
    .getAllHelpRequestsForProject(projectId, _viewQuery, _userIdQuery)
    .then(function (data) {
      let promises = [];
      var orderBy = [
        ['testResult', 'DESC'],
        ['updatedAt', 'DESC'],
      ];
      data.forEach(function (helprequest) {
        var promise = submissionSrv
          .getSubmissions(projectId, helprequest.userId, null, orderBy)
          .then(function (submissions) {
            helprequest.dataValues.bestSubmission = submissions[0];
          });
        promises.push(promise);
      });

      // promise all and return data
      return Promise.all(promises).then(() => data);
    })
    .then(function (data) {
      res.status(200).json(data);
    })
    .catch(function (err) {
      console.log(err);
      res.status(500).json({ msg: 'Error while fetching submission data.' });
    });
};

/**
 *
 * @author Janick Michot
 * @param req
 * @param res
 */
const getHelpRequest = function (req, res) {
  let helpRequestId = req.params.helpRequestId;
  helpRequestSrv
    .getHelpRequestById(helpRequestId)
    .then(function (helpRequest) {
      helpRequest.userRole = 'help';
      res.status(200).json(helpRequest);
    })
    .catch(function (err) {
      console.log(err);
      res.status(500).json({ msg: 'Error retrieving the submission with id ' + helpRequestId });
    });
};

const getAllUserProjectsForProject = function (req, res) {
  var _projectId = req.params.projectId;

  db.UserProject.findAll({
    attributes: ['id', 'updatedAt', 'isLastStoredByOwner', 'projectId'],
    where: { projectId: _projectId },
    include: [
      { model: db.User, as: 'user', attributes: [['id', 'userId'], 'username'] },
      { model: db.Project, as: 'project', attributes: [['id', 'projectId'], 'projectname'] },
    ],
    order: [['updatedAt', 'asc']],
  }).then(function (result) {
    res.status(200).json(result);
  });
};

/**
 * Gets the a userproject (a version of a project that was saved by user) and combines it with hidden files
 * and other project information such that is a full project that can be inspected by an owner.
 *
 * Assumes: the combination of :projectId and :userprojectId is valid (the two must be from the same row in in the db)
 * (check implemented in mw.isValidProjectIdAndUserprojectIdCombo)
 *
 * @param req
 * @param res
 */
const getUserProjectForProject = function (req, res) {
  // extract the projectId from the route
  var _projectId = req.params.projectId;

  // extract the userprojectId from the route
  var _userprojectId = req.params.userprojectId;

  // variable to store the userProject retrieved from the DB
  var _userProject;

  db.UserProject.findOne({
    where: { id: _userprojectId },
    attributes: ['id', 'lastUId', 'files', 'updatedAt'],
    include: [
      {
        model: db.Project,
        as: 'project',
        attributes: ['id', 'projectname', 'language', 'description', 'isSubmissionAllowed'],
      },
      { model: db.User, as: 'user', attributes: ['id', 'username'] },
      { model: db.Course, as: 'course', attributes: ['id', 'coursename'], required: false },
    ],
  })
    .then(function (aUserProject) {
      // save the userProject
      _userProject = aUserProject;

      // the userProject will not contain any hidden files; we need to fetch them separately
      return db.Project.findOne({
        where: { id: _projectId },
        include: [
          {
            model: db.File,
            as: 'fileSet',
            where: { isHidden: true }, // Note: here we only get hidden files because we combine those with the non-hidden files that the user stored.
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
    })
    .then(function (aProjectHiddenFiles) {
      // check if there are any hidden files: if yes, make the part of the project property
      if (aProjectHiddenFiles) {
        _userProject.project.fileSet = aProjectHiddenFiles.fileSet;
      } else {
        // attach an empty array so we can concatenate arrays later on
        _userProject.project.fileSet = [];
      }

      return _userProject;
    })
    .then(function (aFullUserProject) {
      if (!aFullUserProject) {
        // result shouldn't be null or any false value but we check to catch unexpected problems
        const error = new Error(
          'Error retrieving userProject with id ' + _userprojectId + ' for project with id ' + _projectId,
        );
        error.statusCode = 500;
        return Promise.reject(error);
      } else {
        // we have a userProject; now construct the payload in a format that's expected by the client
        var _payload = {
          userprojectId: aFullUserProject.id,
          projectId: aFullUserProject.project.id,
          projectname: aFullUserProject.project.projectname,
          language: aFullUserProject.project.language,
          description: aFullUserProject.project.description,
          lastUId: aFullUserProject.lastUId,
          isSubmissionAllowed: false,
          fileSet: JSON.parse(aFullUserProject.files).concat(aFullUserProject.project.fileSet),
          course: aFullUserProject.course,
          userRole: 'userproject',
          username: aFullUserProject.user.username,
          updatedAt: aFullUserProject.updatedAt,
        };

        // the uniqueIds of user files and hidden files might overlap; we recalculate them
        var fixedIds = projectSrv.recalculateUniqueIds(_payload.fileSet);

        // update the payload with the recalculated file ids
        _payload.fileSet = fixedIds.fileSet;
        _payload.lastUId = fixedIds.lastUId;

        res.status(200).json(_payload);
      }
    })
    .catch(function (err) {
      console.log(err);
      res.status(500).json({ msg: err.msg });
    });
};

module.exports = {
  isAuthorizedOwner,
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
  requestOwnerHint,
};
