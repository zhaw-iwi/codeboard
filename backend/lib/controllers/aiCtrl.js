'use strict';

/**
 * Created by Samuel Truniger.
 *
 * Controller for the AI tools of the IDE. The routes check the access to the project;
 * Roby's answers are written to the chat here.
 */

const config = require('../config/config.js');
const projectSrv = require('../services/projectSrv.js');
const courseSrv = require('../services/courseSrv.js');
const aiSrv = require('../services/aiSrv.js');
const chatSrv = require('../services/chatSrv.js');
const submissionSrv = require('../services/submissionSrv.js');

const maxQuestionLength = 2000;
const maxSelectionLength = 3000;
const maxCompilerOutputLength = 5000;

const trimmed = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * Checks the course and the hidden actions of the request.
 * Sends the error and returns null if a check fails.
 * @param actions IDE actions that must not be hidden for the user
 */
const checkProject = async function (req, res, actions) {
  const projectId = req.params.projectId;
  const courseId = req.body.courseId ?? null;

  const isValidCourse = await courseSrv.isCourseOfProject(courseId, projectId);
  if (!isValidCourse) {
    res.status(400).json({ msg: 'The project is not part of the course.' });
    return null;
  }

  const projectConfig = await projectSrv.getProjectConfig(projectId);
  for (const action of actions) {
    const isHidden = await projectSrv.isActionHidden(projectId, projectConfig, courseId, action);
    if (isHidden) {
      res.status(403).json({ msg: 'This AI tool is disabled for the project.' });
      return null;
    }
  }

  return { projectId, courseId, projectConfig, userId: req.user.id, username: req.user.username };
};

/**
 * Counts the request against the weekly limit. Sends 429 and returns false if the limit is reached.
 */
const useRequest = async function (ctx, res) {
  const limit = await aiSrv.checkUserReqLimit(ctx.userId);
  if (limit?.limitExceeded) {
    res.status(429).json({ msg: 'The weekly limit of AI requests is reached.', limitExceeded: true });
    return false;
  }
  return true;
};

const remainingRequests = async (userId) => (await aiSrv.getRemainingRequests(userId)).remainingReq;

// Saved versions and the usage stats use -1 for no course
const userCode = (ctx) => projectSrv.getAllChangeableUserFiles(ctx.userId, ctx.courseId ?? -1, ctx.projectId);

const addRobyLine = async function (ctx, messageType, message) {
  const chatLine = await chatSrv.addChatLine(ctx.username, ctx.projectId, {
    author: config.avatarSettings.name,
    messageType,
    message,
  });
  if (!chatLine) throw new Error('The chat line could not be stored.');
  return chatLine;
};

// Question of the student to the AI; the question and the answer are stored as chat lines
const getHelp = async function (req, res) {
  const question = trimmed(req.body.question);
  if (!question || question.length > maxQuestionLength) {
    return res.status(400).json({ msg: `The question must have 1 to ${maxQuestionLength} characters.` });
  }

  try {
    const ctx = await checkProject(req, res, ['ai-qa']);
    if (!ctx) return;
    const hasRequestLeft = await useRequest(ctx, res);
    if (!hasRequestLeft) return;

    const answer = await aiSrv.askForHelp({
      query: question,
      userCodeContent: await userCode(ctx),
      projectFiles: await projectSrv.getProjectFiles(ctx.projectId),
      userId: ctx.userId,
      courseId: ctx.courseId ?? -1,
      projectId: ctx.projectId,
    });

    // The reference links the answer to its question
    const reference = `chatbot-${Date.now()}`;
    const questionLine = await chatSrv.addChatLine(ctx.username, ctx.projectId, {
      author: ctx.username,
      messageType: 'helpChatbot',
      message: JSON.stringify({
        cardHeader: 'Hilfe angefragt (chatbot)',
        cardBody: question,
        cardType: 'helpChatbot',
        cardReference: reference,
      }),
    });
    if (!questionLine) throw new Error('The question could not be stored.');
    const answerLine = await addRobyLine(
      ctx,
      'helpChatbotAnswer',
      JSON.stringify({ cardHeader: null, cardBody: answer, cardType: 'helpChatbotAnswer', cardReference: reference }),
    );

    res.status(200).json({ lines: [questionLine, answerLine], remainingRequests: await remainingRequests(ctx.userId) });
  } catch (err) {
    console.log('Error during ai help request: ', { error: err.message });
    res.status(500).json({ msg: 'An error occurred while fetching the help using AI.' });
  }
};

// Tip of the AI for the current code; counts towards Help.tipLimit (default 5) like the tips of codeboard.json
const getRelevantHint = async function (req, res) {
  try {
    const ctx = await checkProject(req, res, ['tips', 'ai-hints']);
    if (!ctx) return;

    const tipLimit = ctx.projectConfig.Help?.tipLimit || 5;
    const sentTips = await chatSrv.countHintChatLines(ctx.userId, ctx.projectId);
    if (sentTips >= tipLimit) {
      return res.status(409).json({ msg: 'All tips have been sent.' });
    }
    const hasRequestLeft = await useRequest(ctx, res);
    if (!hasRequestLeft) return;

    const hint = await aiSrv.askForHint({
      userCodeContent: await userCode(ctx),
      projectFiles: await projectSrv.getProjectFiles(ctx.projectId),
      hintHistory: await chatSrv.getHintChatLinesForProject(ctx.userId, ctx.projectId),
      userId: ctx.userId,
      courseId: ctx.courseId ?? -1,
      projectId: ctx.projectId,
    });

    // -1: no relevant tip for the current code
    const hasHint = !['', '-1'].includes(trimmed(hint));
    const line = hasHint
      ? await addRobyLine(
          ctx,
          'hintChatbot',
          JSON.stringify({
            cardHeader: 'AI-Tipp',
            cardBody: hint,
            cardType: 'tip',
            cardReference: null,
            tipSent: null,
            tipIndex: null,
          }),
        )
      : null;

    res.status(200).json({ line, remainingRequests: await remainingRequests(ctx.userId) });
  } catch (err) {
    console.log('Error during ai hint selection: ', { error: err.message });
    res.status(500).json({ msg: 'An error occurred while fetching the relevant hint using AI.' });
  }
};

// Explanation of a compiler output; not stored
const getCompilerExplanation = async function (req, res) {
  const output = trimmed(req.body.output).slice(0, maxCompilerOutputLength);
  if (!output) return res.status(400).json({ msg: 'No compiler output.' });

  try {
    const ctx = await checkProject(req, res, ['compiler', 'ai-compiler']);
    if (!ctx) return;
    const hasRequestLeft = await useRequest(ctx, res);
    if (!hasRequestLeft) return;

    const answer = await aiSrv.askForCompilerExplanation({
      userCodeContent: await userCode(ctx),
      error: output,
      userId: ctx.userId,
      courseId: ctx.courseId ?? -1,
      projectId: ctx.projectId,
    });

    res.status(200).json({ answer, remainingRequests: await remainingRequests(ctx.userId) });
  } catch (err) {
    console.log('Error during ai compiler explanation: ', { error: err.message });
    res
      .status(500)
      .json({ msg: 'An error occurred while fetching the explanation for the compiler-messages using AI.' });
  }
};

// Explanation of the selected code with the saved version as context; not stored
const getCodeExplanation = async function (req, res) {
  const selection = trimmed(req.body.selection);
  if (!selection || selection.length > maxSelectionLength) {
    return res.status(400).json({ msg: `The selected code must have 1 to ${maxSelectionLength} characters.` });
  }

  try {
    const ctx = await checkProject(req, res, ['explanation']);
    if (!ctx) return;
    const hasRequestLeft = await useRequest(ctx, res);
    if (!hasRequestLeft) return;

    const answer = await aiSrv.askForCodeExplanation({
      code: await userCode(ctx),
      selectedCode: selection,
      userId: ctx.userId,
      courseId: ctx.courseId ?? -1,
      projectId: ctx.projectId,
    });

    res.status(200).json({ answer, remainingRequests: await remainingRequests(ctx.userId) });
  } catch (err) {
    console.log('Error during ai code explanation: ', { error: err.message });
    res.status(500).json({ msg: 'An error occurred while fetching the explanation for the code using AI.' });
  }
};

// Review of the last submission if it passed all tests; once per submission, stored as a chat line
const getCodeReview = async function (req, res) {
  try {
    const ctx = await checkProject(req, res, ['codeReview']);
    if (!ctx) return;

    const submission = await submissionSrv
      .getUserSubmissionForProjectInCourse(ctx.courseId, ctx.projectId, ctx.userId)
      .catch(() => null);
    const canReview =
      submission && submission.numTestsPassed > 0 && submission.numTestsFailed === 0 && !submission.hasCodeReview;
    if (!canReview) {
      return res.status(403).json({ msg: 'Only a new submission that passed all tests can be reviewed.' });
    }
    const hasRequestLeft = await useRequest(ctx, res);
    if (!hasRequestLeft) return;

    const staticFiles = await projectSrv.getAllStaticFilesOfProject(ctx.projectId);
    const filteredFiles = JSON.parse(submission.userFilesDump).filter((file) => !file.isStatic && !file.isFolder);

    const review = await aiSrv.askForCodeReview({
      staticFilesContent: staticFiles.map((file) => file.content).join('\n'),
      filteredFiles,
      userId: ctx.userId,
      courseId: ctx.courseId ?? -1,
      projectId: ctx.projectId,
    });

    // Marked only after a review, a failed AI call can be repeated
    await submission.update({ hasCodeReview: true });
    const line = await addRobyLine(ctx, 'codeReview', review);

    res.status(200).json({ line, remainingRequests: await remainingRequests(ctx.userId) });
  } catch (err) {
    console.log('Error during ai code review: ', { error: err.message });
    res.status(500).json({ msg: 'An error occurred while reviewing the code using AI.' });
  }
};

// function to get the usage stats of the GPT based helper systems
const getUsageStats = async function (req, res) {
  try {
    const csvStats = await aiSrv.getUsageStats();
    // set headers to force the file download
    res.setHeader('Content-disposition', 'attachment; filename=usage-stats.csv');
    res.set('Content-Type', 'text/csv');
    return res.status(200).send(csvStats);
  } catch (err) {
    console.error('Error fetching AI usage stats: ', { error: err.message });
    res.status(500).json({ message: 'An error occurred while fetching the AI usage stats.' });
  }
};

/**
 * Function to retrieve the request limit for a user.
 * This functionis called from from the client to get the remaining
 * requests for the user on each page load.
 * @param req
 * @param res
 */
const getRemainingRequests = async function (req, res) {
  const { username } = req.params;
  if (req.user.username !== username) {
    return res.status(403).json({ message: 'Forbidden' });
  }
  const userId = req.user.id;
  const limit = await aiSrv.getRemainingRequests(userId);
  return res.status(200).json(limit);
};

module.exports = {
  getHelp,
  getRelevantHint,
  getCompilerExplanation,
  getCodeExplanation,
  getCodeReview,
  getUsageStats,
  getRemainingRequests,
};
