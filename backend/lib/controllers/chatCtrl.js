'use strict';

/**
 * Controller for the chat of a project.
 *
 * @author Janick Michot
 * @date 27.12.2019
 */

const db = require('../models');
const chatSrv = require('../services/chatSrv.js');
const userSrv = require('../services/userSrv.js');
const { logRequestError } = require('../logger.js');

/**
 * Answer of a project owner in the chat of a user: refers to the newest help request of the user
 * and marks the open ones as answered.
 * Assumes: the request is from an owner of the project (route)
 * @param req req.body.message the answer as plain text
 * @param res
 */
const addChatLine = async (req, res) => {
  const { username, projectId } = req.params;
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  if (!message) return res.status(400).json({ message: 'The answer is empty.' });

  try {
    const user = await userSrv.getUser(username);
    const helpRequest = user
      ? await db.HelpRequest.findOne({ where: { projectId, userId: user.id }, order: [['createdAt', 'DESC']] })
      : null;
    if (!helpRequest) return res.status(404).json({ message: 'The user has no help request for this project.' });

    await db.HelpRequest.update(
      { status: 'answered' },
      { where: { projectId, userId: user.id, status: 'unanswered' } },
    );
    const chatLine = await chatSrv.addChatLine(username, projectId, {
      author: req.user.username,
      message,
      messageType: 'helpRequestAnswer',
      helpRequestId: helpRequest.id,
    });

    res.status(200).json(chatLine);
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while sending the answer.' });
  }
};

/**
 * Returns all chat lines of a user and project
 * @param req
 * @param res
 */
const getChatHistory = async (req, res) => {
  try {
    const chatLines = await chatSrv.getChatLines(req.params.username, req.params.projectId);
    res.status(200).json({ data: chatLines });
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while loading the chat.' });
  }
};

module.exports = {
  addChatLine,
  getChatHistory,
};
