'use strict';

/**
 * Controller for the chat of a project.
 *
 * @author Janick Michot
 * @date 27.12.2019
 */

const { Op } = require('sequelize');
const db = require('../models');
const chatSrv = require('../services/chatSrv.js');
const helpRequestSrv = require('../services/helpRequestSrv.js');
const { logRequestError } = require('../logger.js');

/**
 * Answer of a project owner to a help request, shown under its question in the chat of the user.
 * The help request and the older open ones of the user in the same course are marked as answered; newer ones stay
 * open
 * @param req req.params.helpRequestId, req.body.message the answer as plain text
 * @param res
 */
const addHelpRequestAnswer = async (req, res) => {
  const { projectId, helpRequestId } = req.params;
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  if (!message) return res.status(400).json({ message: 'The answer is empty.' });

  try {
    const helpRequest = await db.HelpRequest.findByPk(helpRequestId, {
      include: [
        { model: db.User, as: 'user', attributes: ['username'] },
        { model: db.ChatLine, as: 'chatLine', attributes: ['courseId'] },
      ],
    });
    if (!helpRequest?.user) return res.status(404).json({ message: 'The user of the help request no longer exists.' });

    const chatLine = await db.sequelize.transaction(async (t) => {
      const line = await chatSrv.addChatLine(
        helpRequest.user.username,
        projectId,
        {
          author: req.user.username,
          type: 'helpRequestAnswer',
          message,
          questionId: helpRequest.chatLineId,
          courseId: helpRequest.chatLine?.courseId,
        },
        { transaction: t },
      );
      await db.HelpRequest.update(
        { status: 'answered' },
        {
          where: {
            projectId,
            userId: helpRequest.userId,
            courseId: helpRequest.courseId,
            status: 'unanswered',
            id: { [Op.lte]: helpRequest.id },
          },
          transaction: t,
        },
      );
      return line;
    });
    helpRequestSrv.sendAnswerMail(helpRequest.id);

    res.status(200).json(chatLine);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while sending the answer.' });
  }
};

/**
 * Sends the chat lines of a user and project
 * @param courseWhere chatSrv.inCourse(courseId), or {} for all courses
 */
const sendChatLines = async (req, res, courseWhere) => {
  try {
    const chatLines = await chatSrv.getChatLines(req.params.username, req.params.projectId, courseWhere);
    res.status(200).json({ data: chatLines });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while loading the chat.' });
  }
};

// Owners see the lines of all courses
const getChatHistory = (req, res) => sendChatLines(req, res, {});

// The user sees the lines of the current course (query courseId) and the lines without a course
const getOwnChatHistory = (req, res) => sendChatLines(req, res, chatSrv.inCourse(req.query.courseId));

module.exports = {
  addHelpRequestAnswer,
  getChatHistory,
  getOwnChatHistory,
};
