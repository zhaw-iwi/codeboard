/**
 * Todo: ChatLine Service verwenden anstatt alles direkt hier zu definieren..
 *
 *
 * @author Janick Michot
 * @date 27.12.2019
 */

'use strict';

const db = require('../models');
const chatSrv = require('../services/chatSrv.js');
const userSrv = require('../services/userSrv.js');
const compilationSrv = require('../services/compilationSrv.js');

/**
 * Answer of a project owner in the chat of a user: refers to the newest help request of the user
 * and marks the open ones as answered.
 * Assumes: the request is from an owner of the project (route)
 * @param req req.body.message the answer as plain text
 * @param res
 */
const addChatLine = async function (req, res) {
  const { username, projectId } = req.params;
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  if (!message) return res.status(400).json({ msg: 'The answer is empty.' });

  try {
    const user = await userSrv.getUser(username);
    const helpRequest = user
      ? await db.HelpRequest.findOne({ where: { projectId, userId: user.id }, order: [['createdAt', 'DESC']] })
      : null;
    if (!helpRequest) return res.status(404).json({ msg: 'The user has no help request for this project.' });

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
    if (!chatLine) throw new Error('The answer could not be stored.');

    res.status(200).json(chatLine);
  } catch (err) {
    console.log(err);
    res.status(500).json({ msg: 'Error while sending the answer.' });
  }
};

/**
 * Function to retrieve all chat messages for a certain user and project
 * @param req
 * @param res
 */
const getChatHistory = function (req, res) {
  chatSrv
    .getChatLines(req.params.username, req.params.projectId)
    .then(function (chatLines) {
      res.status(200).json({ data: chatLines });
    })
    .catch(function (error) {
      console.log(error);
      res.status(500).json(error);
    });
};

/**
 * This methods is only used as long as we dont have a general chatLine rating system.
 * todo replace by a general chatLine rating system
 * @param req.params.chatLineId   ACHTUNG: enspricht im Moment nicht einer ChatLineId, sondern CompilationErrorId
 * @param req.body.rating
 * @param res
 */
const rateErrorCompilationMessage = function (req, res) {
  compilationSrv
    .rateCompilationErrorMessage(req.params.chatLineId, req.body.rating)
    .then(function (updated) {
      if (updated) {
        res.sendStatus(200);
      } else {
        res.sendStatus(404);
      }
    })
    .catch(function (error) {
      res.status(500).json(error);
    });
};

module.exports = {
  addChatLine: addChatLine,
  getChatHistory: getChatHistory,
  rateErrorCompilationMessage: rateErrorCompilationMessage,
};
