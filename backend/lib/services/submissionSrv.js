/**
 * Created by hce on 9/9/14.
 *
 * This service module provides a number of
 * utility functions for submissions of program solutions.
 *
 */
'use strict';

const { Op } = require('sequelize');
const db = require('../models');

const defaultOrder = [['createdAt', 'DESC']];

/**
 * An id (e.g. the ?userId of a request) as a number, null if it isn't one
 * @param id
 */
const toId = (id) => (isNaN(Number(id)) ? null : Number(id));

/**
 * Where clause for the given filters (projectId, courseId, userId); filters without a value are left out
 * @param args {Object} projectId, courseId, userId
 */
const getWhereClause = (args) => {
  const where = {};
  if (args.projectId) where.projectId = args.projectId;
  if (args.courseId) where.courseId = args.courseId;
  if (args.userId) where.userId = args.userId;
  return where;
};

/**
 * Retrieves the submissions of every user.
 *
 * @param args {Object} projectId, courseId, userId: the filters of the query
 * @param orderBy order of the submissions, newest first by default
 * @return {Promise<Model[]>}
 */
const findSubmissions = async (args, orderBy = null) =>
  db.Submission.findAll({
    attributes: [
      ['id', 'submissionId'],
      'id',
      'ltiSessionId',
      'hasResult',
      'testResult',
      'numTestsPassed',
      'numTestsFailed',
      'createdAt',
      'updatedAt',
      'projectId',
      'courseId',
    ],
    where: getWhereClause(args),
    include: [
      { model: db.User, as: 'user', attributes: [['id', 'userId'], 'username'] },
      { model: db.Project, as: 'project', attributes: [['id', 'projectId'], 'projectname'] },
    ],
    order: orderBy ?? defaultOrder,
  });

/**
 * Retrieves the submissions of a project
 * @param projectId
 * @param userId only the submissions of this user; null for all users
 * @param courseId only the submissions of this course; null for all courses
 * @param orderBy order of the submissions, newest first by default
 * @return {Promise<Model[]>}
 */
const getSubmissions = async (projectId, userId = null, courseId = null, orderBy = null) =>
  findSubmissions({ projectId, userId: toId(userId), courseId: toId(courseId) }, orderBy);

/**
 * Retrieves submission data for a given project.
 * @param projectId {Number} the projectId for which to retrieve the submission data
 * @param restrictToUserId {String} restrict the submission data to a particular userId; if not needed put null
 * @return {Promise<Model[]>}
 */
const getAllSubmissionsForProject = async (projectId, restrictToUserId) =>
  findSubmissions({ projectId, userId: toId(restrictToUserId) });

/**
 * Returns submission data for a given course.
 * @param courseId {Number} the courseId for which to retrieve the submission data
 * @param restrictToUserId {String} restrict the submission data to a particular userId; if not needed put null
 * @return {Promise<Model[]>}
 */
const getAllSubmissionsForCourse = async (courseId, restrictToUserId) =>
  findSubmissions({ courseId, userId: toId(restrictToUserId) });

/**
 * Returns submission data for a given course and a given project.
 * @param courseId {Number} the courseId for which to retrieve the submission data
 * @param projectId {Number} the projectId for which to retrieve the submission data
 * @param restrictToUserId {String} restrict the submission data to a particular userId; if not needed put null
 * @return {Promise<Model[]>}
 */
const getAllSubmissionsForCourseProject = async (courseId, projectId, restrictToUserId) =>
  findSubmissions({ courseId, projectId, userId: toId(restrictToUserId) });

/**
 * Returns a submission by its id, {} if there's none
 * @param submissionId
 * @returns {Promise<Object>}
 */
const getSubmissionById = async (submissionId) => {
  const submission = await db.Submission.findOne({
    attributes: [
      ['id', 'submissionId'],
      'ltiSessionId',
      'hasResult',
      'testResult',
      'numTestsPassed',
      'numTestsFailed',
      'createdAt',
      'updatedAt',
      'projectId',
      'userFilesDump',
      'hiddenFilesDump',
    ],
    where: { id: submissionId },
    include: [
      { model: db.User, as: 'user', attributes: [['id', 'userId'], 'username'] },
      { model: db.Project, as: 'project', attributes: ['id', 'projectname', 'language'] },
    ],
  });

  const result = {};

  if (submission !== null) {
    result.submissionId = submission.get('submissionId'); // get() because of https://github.com/sequelize/sequelize/issues/2360
    result.hasResult = submission.hasResult;
    result.testResult = submission.testResult;
    result.numTestsPassed = submission.numTestsPassed;
    result.numTestsFailed = submission.numTestsFailed;
    result.isLtiSubmission = submission.ltiSessionId !== -1;
    result.createdAt = submission.createdAt;
    result.updatedAt = submission.updatedAt;

    result.userFilesDump = JSON.parse(submission.userFilesDump);
    result.hiddenFilesDump = JSON.parse(submission.hiddenFilesDump);

    result.project = {
      projectId: submission.project.id,
      projectname: submission.project.projectname,
      language: submission.project.language,
    };

    result.user = submission.user;
  }

  return result;
};

/**
 * Returns the newest submission of a user that passed all tests, null if there's none
 * @param courseId null for submissions without a course
 * @param projectId
 * @param userId
 * @returns {Promise<Model|null>}
 */
const getLastSuccessfulSubmission = async (courseId, projectId, userId) =>
  db.Submission.findOne({
    where: { userId, projectId, courseId, numTestsFailed: 0, numTestsPassed: { [Op.gt]: 0 } },
    order: defaultOrder,
  });

/**
 * Returns the best test result of a user's project in the LTI activity of an LTI session, null if there's none.
 * The tool consumer keeps one grade per lis_result_sourcedid, i.e. one user in one activity.
 * @param projectId
 * @param userId
 * @param ltiSessionId
 * @returns {Promise<number|null>}
 */
const getBestLtiResult = async (projectId, userId, ltiSessionId) => {
  const ltiSession = await db.LtiSession.findByPk(ltiSessionId);
  if (!ltiSession) return null;

  return db.Submission.max('testResult', {
    where: { projectId, userId },
    include: [
      {
        model: db.LtiSession,
        as: 'ltiSession',
        attributes: [],
        where: { lisResultSourcedid: ltiSession.lisResultSourcedid },
      },
    ],
  });
};

module.exports = {
  getAllSubmissionsForProject,
  getSubmissionById,
  getAllSubmissionsForCourseProject,
  getAllSubmissionsForCourse,
  getSubmissions,
  getLastSuccessfulSubmission,
  getBestLtiResult,
};
