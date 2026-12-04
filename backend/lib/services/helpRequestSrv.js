/**
 * This is our custom service for handling help requests
 *
 * @author Janick Michot
 *
 */

'use strict';

const db = require('../models');
const mailSrv = require('./mailSrv.js');
const { logError } = require('../logger.js');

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
 * Retrieves the help requests of every user.
 *
 * @param args {Object} projectId, courseId, userId: the filters of the query
 * @return {Promise<Model[]>}
 */
const findHelpRequests = async (args) =>
  db.HelpRequest.findAll({
    attributes: [
      ['id', 'helpRequestId'],
      [db.sequelize.col('user.id'), 'userId'],
      'id',
      'ltiSessionId',
      'status',
      'createdAt',
      'updatedAt',
      'projectId',
      'courseId',
    ],
    where: getWhereClause(args),
    order: ['updatedAt'],
    include: [
      { model: db.User, as: 'user', attributes: [['id', 'userId'], 'username'] },
      { model: db.Project, as: 'project', attributes: [['id', 'projectId'], 'projectname'] },
    ],
  });

/**
 * Returns help request data for a given project.
 * @param projectId {Number} the projectId for which to retrieve the help request data
 * @param restrictToUserId {String} restrict the help request data to a particular userId; if not needed put null
 * @return {Promise<Model[]>}
 */
const getAllHelpRequestsForProject = async (projectId, restrictToUserId) =>
  findHelpRequests({ projectId, userId: toId(restrictToUserId) });

/**
 * Returns help request data for a given course.
 * @param courseId {Number} the courseId for which to retrieve the help request data
 * @param restrictToUserId {String} restrict the help request data to a particular userId; if not needed put null
 * @return {Promise<Model[]>}
 */
const getAllHelpRequestsForCourse = async (courseId, restrictToUserId) =>
  findHelpRequests({ courseId, userId: toId(restrictToUserId) });

/**
 * Returns help request data for a given course and a given project.
 * @param courseId {Number} the courseId for which to retrieve the help request data
 * @param projectId {Number} the projectId for which to retrieve the help request data
 * @param restrictToUserId {String} restrict the help request data to a particular userId; if not needed put null
 * @return {Promise<Model[]>}
 */
const getAllHelpRequestsForCourseProject = async (courseId, projectId, restrictToUserId) =>
  findHelpRequests({ courseId, projectId, userId: toId(restrictToUserId) });

/**
 * Returns a help request by its id, {} if there's none
 * @param helpRequestId
 * @returns {Promise<Object>}
 */
const getHelpRequestById = async (helpRequestId) => {
  const helpRequest = await db.HelpRequest.findOne({
    attributes: [
      ['id', 'helpRequestId'],
      'ltiSessionId',
      'status',
      'createdAt',
      'updatedAt',
      'projectId',
      'userFilesDump',
      'hiddenFilesDump',
    ],
    where: { id: helpRequestId },
    include: [
      { model: db.User, as: 'user', attributes: [['id', 'userId'], 'username'] },
      { model: db.Project, as: 'project', attributes: ['id', 'projectname', 'language'] },
    ],
  });

  const result = {};

  if (helpRequest !== null) {
    result.helpRequestId = helpRequest.get('helpRequestId');
    result.isLtiHelp = helpRequest.ltiSessionId !== -1;
    result.createdAt = helpRequest.createdAt;
    result.updatedAt = helpRequest.updatedAt;
    result.projectName = helpRequest.project.projectname;
    result.status = helpRequest.status;

    result.userFilesDump = JSON.parse(helpRequest.userFilesDump);
    result.hiddenFilesDump = JSON.parse(helpRequest.hiddenFilesDump);

    result.project = {
      projectId: helpRequest.project.id,
      projectname: helpRequest.project.projectname,
      language: helpRequest.project.language,
    };

    result.user = helpRequest.user;
  }

  return result;
};

// Help request with what its mails need
const getForMail = (helpRequestId) =>
  db.HelpRequest.findByPk(helpRequestId, {
    attributes: ['id', 'projectId'],
    include: [
      { model: db.User, as: 'user', attributes: ['username', 'name', 'email', 'emailPublic'] },
      { model: db.Project, as: 'project', attributes: ['projectname'] },
      { model: db.Course, as: 'course', attributes: ['coursename'] },
    ],
  });

/**
 * Mail to the teachers about a new help request, fire-and-forget: errors are logged
 * @param helpRequestId
 */
const sendHelpRequestMail = async (helpRequestId) => {
  try {
    const { id, projectId, user, project, course } = await getForMail(helpRequestId);
    await mailSrv.sendStudentRequestsHelpMail(
      user.name || user.username,
      project.projectname,
      course?.coursename ?? false,
      `/projects/${projectId}/helprequests/${id}`,
    );
  } catch (err) {
    logError('Error sending the help request mail', err);
  }
};

/**
 * Mail to the student about the answer of a teacher, fire-and-forget: errors are logged
 * @param helpRequestId
 */
const sendAnswerMail = async (helpRequestId) => {
  try {
    const { user, project } = await getForMail(helpRequestId);
    const email = user.emailPublic || user.email;
    await mailSrv.sendTeacherAddedAnswerMail(email, user.name || user.username, project.projectname);
  } catch (err) {
    logError('Error sending the answer mail', err);
  }
};

module.exports = {
  sendHelpRequestMail,
  sendAnswerMail,
  getAllHelpRequestsForProject,
  getHelpRequestById,
  getAllHelpRequestsForCourse,
  getAllHelpRequestsForCourseProject,
};
