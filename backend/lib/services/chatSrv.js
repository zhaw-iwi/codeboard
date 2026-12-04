/**
 *
 * @author Janick Michot
 * @date 27.12.2019
 */

'use strict';

const { Op } = require('sequelize');
const { ChatLine } = require('../models');
const userSrv = require('../services/userSrv.js');

const hintTypes = ['hint', 'hintChatbot'];

/**
 * Where clause for the lines of a course and the lines without a course (outside a course, or older than the column)
 * @param courseId null for the lines without a course only
 */
const inCourse = (courseId) => ({ courseId: { [Op.or]: [courseId ?? null, null] } });

/**
 * Returns the tips (codeboard.json and AI) of a user for a project as a list for AI prompts, oldest first
 *
 * @param userId
 * @param projectId
 * @param courseId
 * @returns {Promise<string>}
 */
const getHintChatLinesForProject = async (userId, projectId, courseId) => {
  const hints = await ChatLine.findAll({
    where: { userId, ProjectId: projectId, type: hintTypes, ...inCourse(courseId) },
    attributes: ['title', 'message'],
    order: [['id', 'ASC']],
  });
  if (!hints.length) return 'No hints yet';
  return hints.map((hint) => `- ${hint.title}: ${hint.message}`).join('\n');
};

/**
 * Returns the indexes of the tips of codeboard.json (Help.tips) the user has got
 *
 * @param userId
 * @param projectId
 * @param courseId
 * @returns {Promise<number[]>}
 */
const getSentTipIndexes = async (userId, projectId, courseId) => {
  const hints = await ChatLine.findAll({
    where: { userId, ProjectId: projectId, type: 'hint', ...inCourse(courseId) },
    attributes: ['tipIndex'],
  });
  return hints.map((hint) => hint.tipIndex);
};

/**
 * Number of tips the user has got for the project, from codeboard.json and the AI
 * @param userId
 * @param projectId
 * @param courseId
 * @returns {Promise<number>}
 */
const countHintChatLines = async (userId, projectId, courseId) =>
  ChatLine.count({ where: { userId, ProjectId: projectId, type: hintTypes, ...inCourse(courseId) } });

/**
 * Returns the chat lines of a user for a project, [] for an unknown user
 *
 * @param username
 * @param projectId
 * @param courseWhere inCourse(courseId), or {} for the lines of all courses
 * @returns {Promise<Model[]>}
 */
const getChatLines = async (username, projectId, courseWhere) => {
  const projectUser = await userSrv.getUser(username);
  if (!projectUser) return [];

  return ChatLine.findAll({
    where: { userId: projectUser.id, ProjectId: projectId, ...courseWhere },
    order: [['id', 'ASC']],
  });
};

/**
 * Creates a new chat line
 *
 * @param username user the chat line belongs to
 * @param projectId
 * @param line {author, type, title, message, tipIndex, questionId, courseId}; author is a username,
 *   without a title the line gets the name of its author (answers)
 * @param options e.g. {transaction}
 * @returns {Promise<Model>} the stored chat line
 */
const addChatLine = async (username, projectId, line, options = {}) => {
  const [author, projectUser] = await Promise.all([
    userSrv.getUser(line.author, ['id', 'username', 'name']),
    userSrv.getUser(username, ['id']),
  ]);
  if (!author || !projectUser) {
    throw new Error('Unknown user or author of the chat line.');
  }

  return ChatLine.create(
    {
      userId: projectUser.id,
      ProjectId: projectId,
      authorId: author.id,
      type: line.type,
      title: line.title ?? (author.name || author.username),
      message: line.message,
      tipIndex: line.tipIndex ?? null,
      questionId: line.questionId ?? null,
      courseId: line.courseId ?? null,
    },
    options,
  );
};

module.exports = {
  inCourse,
  getHintChatLinesForProject,
  getSentTipIndexes,
  countHintChatLines,
  getChatLines,
  addChatLine,
};
