'use strict';

/**
 * The controller for handling requests related
 * to a courses.
 *
 * @author Janick Michot
 * @date 06.02.2020
 */

const db = require('../models');
const helpRequestSrv = require('../services/helpRequestSrv.js');
const submissionSrv = require('../services/submissionSrv.js');
const courseSrv = require('../services/courseSrv');
const Sequelize = require('sequelize');
const Op = Sequelize.Op;

/**
 * Returns an error message if the course name or context ID is invalid
 */
const validateCourse = function (body) {
  if (typeof body?.coursename !== 'string' || !body.coursename.trim()) return 'Course name is required.';
  if (!String(body.contextId ?? '').trim()) return 'Context ID is required.';
  return null;
};

/**
 * Creates a new course for the authenticated user.
 * Assumes: user is authenticated
 */
const createCourseForUser = async function (req, res) {
  const error = validateCourse(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const course = await db.Course.create({
      coursename: req.body.coursename.trim(),
      description: req.body.description || '',
      contextId: String(req.body.contextId).trim(),
    });
    await course.setCourseOwnerSet([req.user.id]);
    await courseSrv.saveDisabledActions(course.id, req.body.courseOptions?.userDisabledActions);

    res.status(201).json({ message: 'Successfully created course.', id: course.id });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ message: 'Context ID already in use.' });
    }
    console.log('Error while creating course: ', { error: err.message });
    res.status(500).json({ message: 'Error while creating the course.' });
  }
};

/**
 * Get user and all his own courses (courseOwnerSet)
 * @param req
 * @param res
 */
const getUserCourses = async function (req, res) {
  try {
    const usr = await db.User.findOne({
      attributes: ['id', 'username'],
      where: { username: req.user.username },
      include: [{ model: db.Course, as: 'courseOwnerSet', required: false }],
    });
    res.status(200).json(usr);
  } catch (err) {
    console.log('Error while loading courses: ', { error: err.message });
    res.status(500).json({ message: 'Failed to load courses.' });
  }
};

/**
 * Get all projects of a requested course
 * @param req
 * @param res
 */
const getCourseProjects = async function (req, res) {
  try {
    const courseId = req.params.courseId;

    const courseProjects = await db.Course.findOne({
      where: { id: courseId },
      include: [
        {
          model: db.Project,
          as: 'projectSet',
          required: false,
          attributes: ['id', 'projectname', 'language', 'description', 'createdAt', 'isPrivate'],
          include: [{ model: db.User, as: 'ownerSet', attributes: ['username'] }],
        },
      ],
    });

    if (courseProjects) {
      res.json(courseProjects);
    } else {
      res.status(404).json({ message: 'Course not found.' });
    }
  } catch (err) {
    console.log('Error while loading projects of course: ', { error: err.message });
    res.status(500).json({ message: 'Failed to load projects of the course.' });
  }
};

/**
 * Returns a course (as owner)
 * @param req
 * @param res
 */
const getCourse = function (req, res) {
  // extract the id from the route
  var courseId = req.params.courseId;

  // if course id doesn't exist, show 404
  db.Course.findOne({
    where: { id: courseId },
    attributes: [['id', 'courseId'], 'coursename', 'description'],
    include: [{ model: db.CourseOption, as: 'courseOptions' }],
  })
    .then(function (course) {
      if (course) {
        course.dataValues.userRole = 'owner';
        res.status(200).json(course);
      } else {
        res.status(404).json({ message: 'The course does not exist.' });
      }
    })
    .catch(function (err) {
      console.log(err);
      res.sendStatus(500);
    });
};

/**
 * Returns all help requests for a given courseId.
 * Assumes: a valid :courseId
 * Assumes: it's established that the request was made a legit owner of the course
 * @author Janick Michot
 */
const getCourseHelpRequests = function (req, res) {
  // get the projectId from the Url path
  var courseId = req.params.courseId;
  // there could be a query ?view=compact
  var _viewQuery = typeof req.query.view !== 'undefined' ? req.query.view : null;
  // there could be a query ?userId=someUserId
  var _userIdQuery = typeof req.query.userId !== 'undefined' ? req.query.userId : null;

  helpRequestSrv
    .getAllHelpRequestsForCourse(courseId, _viewQuery, _userIdQuery)
    .then(function (data) {
      let promises = [];
      var orderBy = [
        ['testResult', 'DESC'],
        ['updatedAt', 'DESC'],
      ];
      data.forEach(function (helprequest) {
        var promise = submissionSrv
          .getSubmissions(helprequest.projectId, helprequest.userId, courseId, orderBy)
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
 * Returns all help requests for a given courseId and a given projectId
 * Assumes: a valid :courseId and a valid :projectId
 * Assumes: it's established that the request was made a legit owner of the course and project
 * @author Janick Michot
 */
const getCourseProjectHelpRequests = function (req, res) {
  // get the courseId from the Url path
  var courseId = req.params.courseId;
  // get the projectId from the Url path
  var projectId = req.params.projectId;
  // there could be a query ?view=compact
  var _viewQuery = typeof req.query.view !== 'undefined' ? req.query.view : null;
  // there could be a query ?userId=someUserId
  var _userIdQuery = typeof req.query.userId !== 'undefined' ? req.query.userId : null;

  helpRequestSrv
    .getAllHelpRequestsForCourseProject(courseId, projectId, _viewQuery, _userIdQuery)
    .then(function (data) {
      res.status(200).json(data);
    })
    .catch(function (err) {
      console.log(err);
      res.status(500).json({ msg: 'Error while fetching help request data.' });
    });
};

/**
 * Returns all help requests for a given courseId.
 * Assumes: a valid :courseId
 * Assumes: it's established that the request was made a legit owner of the course
 * @author Janick Michot
 */
const getCourseSubmissions = function (req, res) {
  // get the projectId from the Url path
  var courseId = req.params.courseId;
  // there could be a query ?view=compact
  var _viewQuery = typeof req.query.view !== 'undefined' ? req.query.view : null;
  // there could be a query ?userId=someUserId
  var _userIdQuery = typeof req.query.userId !== 'undefined' ? req.query.userId : null;

  submissionSrv
    .getAllSubmissionsForCourse(courseId, _viewQuery, _userIdQuery)
    .then(function (data) {
      res.status(200).json(data);
    })
    .catch(function (err) {
      console.log(err);
      res.status(500).json({ msg: 'Error while fetching help request data.' });
    });
};

/**
 * Returns all submissions for a given courseId and a given projectId
 * Assumes: a valid :courseId and a valid :projectId
 * Assumes: it's established that the request was made a legit owner of the course and project
 * @author Janick Michot
 */
const getCourseProjectSubmissions = function (req, res) {
  // get the courseId from the Url path
  var courseId = req.params.courseId;
  // get the projectId from the Url path
  var projectId = req.params.projectId;
  // there could be a query ?view=compact
  var _viewQuery = typeof req.query.view !== 'undefined' ? req.query.view : null;
  // there could be a query ?userId=someUserId
  var _userIdQuery = typeof req.query.userId !== 'undefined' ? req.query.userId : null;

  submissionSrv
    .getAllSubmissionsForCourseProject(courseId, projectId, _viewQuery, _userIdQuery)
    .then(function (data) {
      res.status(200).json(data);
    })
    .catch(function (err) {
      console.log(err);
      res.status(500).json({ msg: 'Error while fetching help request data.' });
    });
};

/**
 * Get all projects by a given courseId
 * @param req
 * @param res
 */
const getCourseUserProjects = function (req, res) {
  var _courseId = req.params.courseId;

  db.UserProject.findAll({
    attributes: ['id', 'updatedAt', 'isLastStoredByOwner', 'projectId'],
    where: { courseId: _courseId },
    include: [
      { model: db.User, as: 'user', attributes: [['id', 'userId'], 'username'] },
      { model: db.Project, as: 'project', attributes: [['id', 'projectId'], 'projectname'] },
    ],
    order: [['user', 'username', 'asc']],
  }).then(function (result) {
    res.status(200).json(result);
  });
};

/**
 * Get a specific project in a given course
 * @param req
 * @param res
 */
const getCourseProjectUserProjects = function (req, res) {
  var _courseId = req.params.courseId,
    _projectId = req.params.projectId;

  db.UserProject.findAll({
    attributes: ['id', 'updatedAt', 'isLastStoredByOwner', 'projectId'],
    where: { courseId: _courseId, projectId: _projectId },
    include: [
      { model: db.User, as: 'user', attributes: [['id', 'userId'], 'username'] },
      { model: db.Project, as: 'project', attributes: [['id', 'projectId'], 'projectname'] },
    ],
    order: [['updatedAt', 'asc']],
  })
    .then(function (result) {
      res.status(200).json(result);
    })
    .catch(function (err) {
      res.sendStatus(404);
    });
};

/**
 * Returns the data that is relevant for the settings of a project.
 * Assumes: user is authenticated, user is project owner
 */
const getCourseSettings = async function (req, res) {
  try {
    const course = await db.Course.findOne({
      where: { id: req.params.courseId },
      attributes: ['id', 'coursename', 'description', 'contextId'],
      include: [
        { model: db.CourseOption, as: 'courseOptions', attributes: ['option', 'value'] },
        { model: db.Project, as: 'projectSet', attributes: ['id', 'projectname'] },
      ],
    });
    res.status(200).json(course);
  } catch (err) {
    console.log('Error while loading course settings: ', { error: err.message });
    res.sendStatus(500);
  }
};

/**
 * Function to update the settings of a course.
 * Requires: user is authenticated, user is course owner.
 */
const putCourseSettings = async function (req, res) {
  const error = validateCourse(req.body);
  if (error) return res.status(400).json({ message: error });

  const projectIds = (Array.isArray(req.body.projectIds) ? req.body.projectIds : [])
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);

  try {
    const course = await db.Course.findByPk(req.params.courseId);
    await course.update({
      coursename: req.body.coursename.trim(),
      description: req.body.description || '',
      contextId: String(req.body.contextId).trim(),
    });
    await courseSrv.saveDisabledActions(course.id, req.body.courseOptions?.userDisabledActions);

    const projects = await db.Project.findAll({ where: { id: { [Op.in]: projectIds } }, attributes: ['id'] });
    await course.setProjectSet(projects);

    res.status(200).json({ msg: 'Course settings updated', projectIds: projects.map((project) => project.id) });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ message: 'Context ID already in use.' });
    }
    console.log('Error while updating course settings: ', { error: err.message });
    res.status(500).json({ message: 'Error while updating the course settings.' });
  }
};

/**
 * Deletes a course.
 * Assumes: a valid projectId
 * Assumes: the user calling has the right to delete a project (e.g. is the owner)
 */
const deleteCourse = function (req, res) {
  db.Course.findByPk(req.params.courseId)
    .then(function (prj) {
      return prj.destroy();
    })
    .then(function () {
      res.status(200).json({ msg: 'Course successfully deleted.' });
    })
    .catch(function (err) {
      res.status(500).json({ msg: 'Error while trying to delete the course.' });
    });
};

module.exports = {
  createCourseForUser,
  getUserCourses,
  getCourseProjects,
  getCourse,
  getCourseHelpRequests,
  getCourseSubmissions,
  getCourseUserProjects,
  getCourseProjectHelpRequests,
  getCourseProjectSubmissions,
  getCourseProjectUserProjects,
  getCourseSettings,
  putCourseSettings,
  deleteCourse,
};
