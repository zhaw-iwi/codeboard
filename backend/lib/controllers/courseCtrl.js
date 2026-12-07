'use strict';

/**
 * Controller for the courses.
 *
 * @author Janick Michot
 * @date 06.02.2020
 */

const { Op } = require('sequelize');
const db = require('../models');
const helpRequestSrv = require('../services/helpRequestSrv.js');
const submissionSrv = require('../services/submissionSrv.js');
const projectSrv = require('../services/projectSrv.js');
const { logRequestError } = require('../logger.js');

/**
 * Returns an error message if the course name, context ID or disabled actions are invalid
 */
const validateCourse = (body) => {
  if (typeof body?.coursename !== 'string' || !body.coursename.trim()) return 'Course name is required.';
  if (!String(body.contextId ?? '').trim()) return 'Context ID is required.';
  const isActionList = projectSrv.isActionList(body.userDisabledActions);
  if (!isActionList) return 'userDisabledActions must be a list of action names.';
  return null;
};

/**
 * Creates a new course for the authenticated user.
 * Assumes: user is authenticated
 */
const createCourseForUser = async (req, res) => {
  const error = validateCourse(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const course = await db.Course.create({
      coursename: req.body.coursename.trim(),
      description: req.body.description || '',
      contextId: String(req.body.contextId).trim(),
      userDisabledActions: req.body.userDisabledActions,
      ltiKey: String(req.body.ltiKey ?? '').trim(),
      ltiSecret: String(req.body.ltiSecret ?? '').trim(),
    });
    await course.setCourseOwnerSet([req.user.id]);

    res.status(201).json({ message: 'Successfully created course.', id: course.id });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ message: 'Context ID already in use.' });
    }
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while creating the course.' });
  }
};

/**
 * Returns the user and the courses he owns (courseOwnerSet)
 * @param req
 * @param res
 */
const getUserCourses = async (req, res) => {
  try {
    const usr = await db.User.findOne({
      attributes: ['id', 'username'],
      where: { username: req.user.username },
      include: [
        {
          model: db.Course,
          as: 'courseOwnerSet',
          required: false,
          attributes: ['id', 'coursename', 'description', 'contextId', 'createdAt'],
        },
      ],
    });
    res.status(200).json(usr);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while loading the courses.' });
  }
};

/**
 * Returns a course with its projects
 * @param req
 * @param res
 */
const getCourseProjects = async (req, res) => {
  try {
    const courseProjects = await db.Course.findOne({
      where: { id: req.params.courseId },
      attributes: ['id', 'coursename', 'description', 'contextId'],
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
    if (!courseProjects) return res.status(404).json({ message: 'Course not found.' });

    res.status(200).json(courseProjects);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while loading the projects of the course.' });
  }
};

/**
 * Returns all help requests of a course, each with the best submission of the user.
 * Optional query: ?userId=someUserId
 * Assumes: a valid :courseId
 * Assumes: it's established that the request was made a legit owner of the course
 * @author Janick Michot
 */
const getCourseHelpRequests = async (req, res) => {
  const courseId = req.params.courseId;
  const userId = req.query.userId ?? null;

  try {
    const data = await helpRequestSrv.getAllHelpRequestsForCourse(courseId, userId);
    const orderBy = [
      ['testResult', 'DESC'],
      ['updatedAt', 'DESC'],
    ];
    // Best submission per help request
    await Promise.all(
      data.map(async (helpRequest) => {
        const submissions = await submissionSrv.getSubmissions(
          helpRequest.projectId,
          helpRequest.userId,
          courseId,
          orderBy,
        );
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
 * Returns all help requests of a project in a course.
 * Optional query: ?userId=someUserId
 * Assumes: a valid :courseId and a valid :projectId
 * Assumes: it's established that the request was made a legit owner of the course and project
 * @author Janick Michot
 */
const getCourseProjectHelpRequests = async (req, res) => {
  const { courseId, projectId } = req.params;
  const userId = req.query.userId ?? null;

  try {
    const data = await helpRequestSrv.getAllHelpRequestsForCourseProject(courseId, projectId, userId);
    res.status(200).json(data);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching help request data.' });
  }
};

/**
 * Returns all submissions of a course.
 * Optional query: ?userId=someUserId
 * Assumes: a valid :courseId
 * Assumes: it's established that the request was made a legit owner of the course
 * @author Janick Michot
 */
const getCourseSubmissions = async (req, res) => {
  const courseId = req.params.courseId;
  const userId = req.query.userId ?? null;

  try {
    const data = await submissionSrv.getAllSubmissionsForCourse(courseId, userId);
    res.status(200).json(data);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching submission data.' });
  }
};

/**
 * Returns all submissions of a project in a course.
 * Optional query: ?userId=someUserId
 * Assumes: a valid :courseId and a valid :projectId
 * Assumes: it's established that the request was made a legit owner of the course and project
 * @author Janick Michot
 */
const getCourseProjectSubmissions = async (req, res) => {
  const { courseId, projectId } = req.params;
  const userId = req.query.userId ?? null;

  try {
    const data = await submissionSrv.getAllSubmissionsForCourseProject(courseId, projectId, userId);
    res.status(200).json(data);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching submission data.' });
  }
};

/**
 * Returns the versions of all projects that users saved in a course
 * @param req
 * @param res
 */
const getCourseUserProjects = async (req, res) => {
  try {
    const result = await db.UserProject.findAll({
      attributes: ['id', 'updatedAt', 'isLastStoredByOwner', 'projectId'],
      where: { courseId: req.params.courseId },
      include: [
        { model: db.User, as: 'user', attributes: [['id', 'userId'], 'username'] },
        { model: db.Project, as: 'project', attributes: [['id', 'projectId'], 'projectname'] },
      ],
      order: [['user', 'username', 'asc']],
    });
    res.status(200).json(result);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching the user projects of the course.' });
  }
};

/**
 * Returns the versions of a project that users saved in a course
 * @param req
 * @param res
 */
const getCourseProjectUserProjects = async (req, res) => {
  const { courseId, projectId } = req.params;

  try {
    const result = await db.UserProject.findAll({
      attributes: ['id', 'updatedAt', 'isLastStoredByOwner', 'projectId'],
      where: { courseId, projectId },
      include: [
        { model: db.User, as: 'user', attributes: [['id', 'userId'], 'username'] },
        { model: db.Project, as: 'project', attributes: [['id', 'projectId'], 'projectname'] },
      ],
      order: [['updatedAt', 'asc']],
    });
    res.status(200).json(result);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while fetching the user projects of the project.' });
  }
};

/**
 * Returns the data that is relevant for the settings of a course.
 * Assumes: user is authenticated, user is course owner
 */
const getCourseSettings = async (req, res) => {
  try {
    const course = await db.Course.findOne({
      where: { id: req.params.courseId },
      attributes: ['id', 'coursename', 'description', 'contextId', 'userDisabledActions', 'ltiKey', 'ltiSecret'],
      include: [{ model: db.Project, as: 'projectSet', attributes: ['id', 'projectname', 'userEnabledActions'] }],
    });
    res.status(200).json(course);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while loading the course settings.' });
  }
};

/**
 * Updates the settings of a course; adds only projects the user owns.
 * Requires: user is authenticated, user is course owner.
 */
const putCourseSettings = async (req, res) => {
  const error = validateCourse(req.body);
  if (error) return res.status(400).json({ message: error });

  const projectIds = (Array.isArray(req.body.projectIds) ? req.body.projectIds : [])
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);

  try {
    const course = await db.Course.findByPk(req.params.courseId, {
      include: [{ model: db.Project, as: 'projectSet', attributes: ['id'], through: { attributes: [] } }],
    });
    await course.update({
      coursename: req.body.coursename.trim(),
      description: req.body.description || '',
      contextId: String(req.body.contextId).trim(),
      userDisabledActions: req.body.userDisabledActions,
      ltiKey: String(req.body.ltiKey ?? '').trim(),
      ltiSecret: String(req.body.ltiSecret ?? '').trim(),
    });

    // Only own projects can be added (the course opens them to its LTI students); linked ones may stay
    const linkedIds = course.projectSet.map((project) => project.id);
    const projects = await db.Project.findAll({
      where: { id: { [Op.in]: projectIds } },
      attributes: ['id'],
      include: [{ model: db.User, as: 'ownerSet', attributes: ['id'], through: { attributes: [] } }],
    });
    const allowedProjects = projects.filter(
      (project) => linkedIds.includes(project.id) || project.ownerSet.some((owner) => owner.id === req.user.id),
    );
    await course.setProjectSet(allowedProjects);

    res.status(200).json({
      message: 'Course settings updated.',
      projectIds: allowedProjects.map((project) => project.id),
    });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ message: 'Context ID already in use.' });
    }
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while updating the course settings.' });
  }
};

/**
 * Copies a course with its settings, owners and the linked projects the user owns.
 * The copy has no context ID (unique): the owner sets the one of the new Moodle course in the settings.
 */
const duplicateCourse = async (req, res) => {
  try {
    const course = await db.Course.findByPk(req.params.courseId, {
      include: [
        { model: db.User, as: 'courseOwnerSet', attributes: ['id'], through: { attributes: [] } },
        {
          model: db.Project,
          as: 'projectSet',
          attributes: ['id'],
          through: { attributes: [] },
          include: [{ model: db.User, as: 'ownerSet', attributes: ['id'], through: { attributes: [] } }],
        },
      ],
    });

    // only copy own projects
    const isOwnProject = (project) => project.ownerSet.some((owner) => owner.id === req.user.id);
    const ownProjects = course.projectSet.filter(isOwnProject);

    const copy = await db.sequelize.transaction(async (transaction) => {
      const newCourse = await db.Course.create(
        {
          coursename: `${course.coursename} (copy)`,
          description: course.description,
          contextId: null,
          userDisabledActions: course.userDisabledActions,
          ltiKey: course.ltiKey,
          ltiSecret: course.ltiSecret,
        },
        { transaction },
      );
      await newCourse.setCourseOwnerSet(course.courseOwnerSet, { transaction });
      await newCourse.setProjectSet(ownProjects, { transaction });
      return newCourse;
    });

    res.status(201).json({
      message: 'Course duplicated.',
      id: copy.id,
      skippedProjects: course.projectSet.length - ownProjects.length,
    });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while duplicating the course.' });
  }
};

/**
 * Deletes a course.
 * Assumes: a valid courseId
 * Assumes: the user calling has the right to delete the course (e.g. is the owner)
 */
const deleteCourse = async (req, res) => {
  try {
    const course = await db.Course.findByPk(req.params.courseId);
    await course.destroy();
    res.status(200).json({ message: 'Course successfully deleted.' });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while deleting the course.' });
  }
};

module.exports = {
  createCourseForUser,
  getUserCourses,
  getCourseProjects,
  getCourseHelpRequests,
  getCourseSubmissions,
  getCourseUserProjects,
  getCourseProjectHelpRequests,
  getCourseProjectSubmissions,
  getCourseProjectUserProjects,
  getCourseSettings,
  duplicateCourse,
  putCourseSettings,
  deleteCourse,
};
