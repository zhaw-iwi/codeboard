/**
 *
 * @author Janick Michot
 * @date 27.12.2019
 */

'use strict';

const { ChatLine, User, HelpRequest, Course, Project } = require('../models');
const userSrv = require('../services/userSrv.js');
const mailSrv = require('../services/mailSrv.js');
const config = require('../config/config.js');
const { logError } = require('../logger.js');

/**
 * Returns a chat line with user, author, subject (help request) and project
 *
 * @param chatLineId
 * @returns {Promise<Model|null>}
 */
const getChatLine = async (chatLineId) =>
  ChatLine.findOne({
    where: { id: chatLineId },
    include: [
      { model: User, as: 'user', attributes: ['username', 'name', 'email', 'emailPublic'] },
      { model: User, as: 'author', attributes: ['username'] },
      {
        model: HelpRequest,
        as: 'subject',
        required: false,
        attributes: ['status'],
        include: [{ model: Course, as: 'course', attributes: ['id', 'coursename'] }],
      },
      { model: Project, as: 'project', attributes: ['projectname'] },
    ],
  });

/**
 * Returns the hints (types hint and hintChatbot) of a user for a project as a list for AI prompts, oldest first
 * (all AI tips have the title AI-Tipp, so they can't be keyed by it)
 *
 * @param userId
 * @param projectId
 * @returns {Promise<string>}
 */
const getHintChatLinesForProject = async (userId, projectId) => {
  const hints = await ChatLine.findAll({
    where: { userId, ProjectId: projectId, type: ['hint', 'hintChatbot'] },
    attributes: ['message'],
    order: [['id', 'ASC']],
  });

  const hintTexts = [];
  for (const hint of hints) {
    try {
      const { cardHeader, cardBody } = JSON.parse(hint.message) ?? {};
      if (cardHeader && cardBody) {
        hintTexts.push(`- ${cardHeader}: ${cardBody}`);
      }
    } catch {
      // skip messages that aren't JSON
    }
  }
  return hintTexts.length ? hintTexts.join('\n') : 'No hints yet';
};

/**
 * Returns the indexes of the tips of codeboard.json (Help.tips) the user has got:
 * by tipIndex, older chat lines by the tip name
 *
 * @param userId
 * @param projectId
 * @param tips Help.tips of codeboard.json
 * @returns {Promise<number[]>}
 */
const getSentTipIndexes = async (userId, projectId, tips) => {
  const hints = await ChatLine.findAll({
    where: { userId, ProjectId: projectId, type: 'hint' },
    attributes: ['message'],
  });
  return hints.map((hint) => {
    try {
      const { tipIndex, cardHeader } = JSON.parse(hint.message) ?? {};
      return Number.isInteger(tipIndex) ? tipIndex : tips.findIndex((tip) => tip.name === cardHeader);
    } catch {
      return -1;
    }
  });
};

/**
 * Number of tips the user has got for the project, from codeboard.json and the AI
 * @param userId
 * @param projectId
 * @returns {Promise<number>}
 */
const countHintChatLines = async (userId, projectId) =>
  ChatLine.count({ where: { userId, ProjectId: projectId, type: ['hint', 'hintChatbot'] } });

/**
 * Returns all chat lines of a user for a project, [] for an unknown user
 *
 * @param username
 * @param projectId
 * @returns {Promise<Model[]>}
 */
const getChatLines = async (username, projectId) => {
  const projectUser = await userSrv.getUser(username);
  if (!projectUser) return [];

  return ChatLine.findAll({
    where: { userId: projectUser.id, ProjectId: projectId },
    include: [
      { model: User, as: 'user', attributes: ['username', 'name'] },
      { model: User, as: 'author', attributes: ['username', 'name'] },
      { model: HelpRequest, as: 'subject', attributes: ['status'] },
    ],
    order: [['id', 'ASC']],
  });
};

/**
 * Mails about a new chat line, fire-and-forget: errors are logged
 * - answer by a teacher (author isn't the user, not the AI avatar): mail to the student
 * - help request by the student (author is the user, not helpChatbot): mail to the teachers
 * @param chatLine chat line from getChatLine
 */
const sendChatLineMail = (chatLine) => {
  try {
    const userName = chatLine.user.name || chatLine.user.username;
    const isByUser = chatLine.authorId === chatLine.userId;
    const isTeacherAnswer = !isByUser && chatLine.author.username !== config.avatarSettings.name;
    const isHelpRequest = isByUser && chatLine.type !== 'helpChatbot';

    if (isTeacherAnswer) {
      mailSrv
        .sendTeacherAddedAnswerMail(
          chatLine.user.emailPublic || chatLine.user.email,
          userName,
          chatLine.project.projectname,
        )
        .catch((err) => logError('Error sending the answer mail', err));
    } else if (isHelpRequest) {
      mailSrv
        .sendStudentRequestsHelpMail(
          userName,
          chatLine.project.projectname,
          chatLine.subject.course ? chatLine.subject.course.coursename : false,
          JSON.parse(chatLine.message).cardReference,
        )
        .catch((err) => logError('Error sending the help request mail', err));
    }
  } catch (err) {
    logError('Error preparing the chat line mail', err);
  }
};

/**
 * Creates a new chat line and sends the mails about it
 *
 * @param user username of the user the chat line belongs to
 * @param projectId
 * @param options obj{author, message, messageType, helpRequestId}; author is a username
 * @returns {Promise<Model>} the stored chat line from getChatLine
 */
const addChatLine = async (user, projectId, options = {}) => {
  const [author, projectUser] = await Promise.all([userSrv.getUser(options.author), userSrv.getUser(user)]);
  if (!author || !projectUser) {
    throw new Error('Unknown user or author of the chat line.');
  }

  const newChatLine = ChatLine.build({
    userId: projectUser.id,
    ProjectId: projectId,
    authorId: author.id,
    type: options.messageType,
    message: options.message,
  });

  // subject (help request)
  if (options.helpRequestId > 0) {
    await newChatLine.setSubject(options.helpRequestId, { save: false });
  }

  const savedChatLine = await newChatLine.save();

  // reload with subject
  const chatLine = await getChatLine(savedChatLine.id);
  sendChatLineMail(chatLine);
  return chatLine;
};

module.exports = {
  getChatLine,
  getHintChatLinesForProject,
  getSentTipIndexes,
  countHintChatLines,
  getChatLines,
  addChatLine,
};
