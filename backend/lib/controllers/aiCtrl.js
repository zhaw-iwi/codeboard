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
const checkProject = async (req, res, actions) => {
  const projectId = req.params.projectId;
  const courseId = req.body.courseId ?? null;

  const isValidCourse = await courseSrv.isCourseOfProject(courseId, projectId);
  if (!isValidCourse) {
    res.status(400).json({ message: 'The project is not part of the course.' });
    return null;
  }

  const projectConfig = await projectSrv.getProjectConfig(projectId);
  for (const action of actions) {
    const isHidden = await projectSrv.isActionHidden(projectId, projectConfig, courseId, action);
    if (isHidden) {
      res.status(403).json({ message: 'This AI tool is disabled for the project.' });
      return null;
    }
  }

  return { projectId, courseId, projectConfig, userId: req.user.id, username: req.user.username };
};

/**
 * Counts the request against the weekly limit. Sends 429 and returns false if the limit is reached.
 */
const useRequest = async (ctx, res) => {
  const limit = await aiSrv.checkUserReqLimit(ctx.userId);
  if (limit?.limitExceeded) {
    res.status(429).json({ message: 'The weekly limit of AI requests is reached.', limitExceeded: true });
    return false;
  }
  return true;
};

const remainingRequests = async (userId) => (await aiSrv.getRemainingRequests(userId)).remainingReq;

const userCode = (ctx) => projectSrv.getAllChangeableUserFiles(ctx.userId, ctx.courseId, ctx.projectId);

const addRobyLine = (ctx, messageType, message) =>
  chatSrv.addChatLine(ctx.username, ctx.projectId, { author: config.avatarSettings.name, messageType, message });

// Question of the student to the AI; the question and the answer are stored as chat lines
const getHelp = async (req, res) => {
  const question = trimmed(req.body.question);
  if (!question || question.length > maxQuestionLength) {
    return res.status(400).json({ message: `The question must have 1 to ${maxQuestionLength} characters.` });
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
      courseId: ctx.courseId,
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
    const answerLine = await addRobyLine(
      ctx,
      'helpChatbotAnswer',
      JSON.stringify({ cardHeader: null, cardBody: answer, cardType: 'helpChatbotAnswer', cardReference: reference }),
    );

    res.status(200).json({ lines: [questionLine, answerLine], remainingRequests: await remainingRequests(ctx.userId) });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'An error occurred while fetching the help using AI.' });
  }
};

// Tip of the AI for the current code; counts towards Help.tipLimit (default 5) like the tips of codeboard.json
const getRelevantHint = async (req, res) => {
  try {
    const ctx = await checkProject(req, res, ['tips', 'ai-hints']);
    if (!ctx) return;

    const tipLimit = ctx.projectConfig.Help?.tipLimit || 5;
    const sentTips = await chatSrv.countHintChatLines(ctx.userId, ctx.projectId);
    if (sentTips >= tipLimit) {
      return res.status(409).json({ message: 'All tips have been sent.' });
    }
    const hasRequestLeft = await useRequest(ctx, res);
    if (!hasRequestLeft) return;

    const hint = await aiSrv.askForHint({
      userCodeContent: await userCode(ctx),
      projectFiles: await projectSrv.getProjectFiles(ctx.projectId),
      hintHistory: await chatSrv.getHintChatLinesForProject(ctx.userId, ctx.projectId),
      userId: ctx.userId,
      courseId: ctx.courseId,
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
    console.log(err);
    res.status(500).json({ message: 'An error occurred while fetching the relevant hint using AI.' });
  }
};

// Explanation of a compiler output; not stored
const getCompilerExplanation = async (req, res) => {
  const output = trimmed(req.body.output).slice(0, maxCompilerOutputLength);
  if (!output) return res.status(400).json({ message: 'No compiler output.' });

  try {
    const ctx = await checkProject(req, res, ['compiler', 'ai-compiler']);
    if (!ctx) return;
    const hasRequestLeft = await useRequest(ctx, res);
    if (!hasRequestLeft) return;

    const answer = await aiSrv.askForCompilerExplanation({
      userCodeContent: await userCode(ctx),
      error: output,
      userId: ctx.userId,
      courseId: ctx.courseId,
      projectId: ctx.projectId,
    });

    res.status(200).json({ answer, remainingRequests: await remainingRequests(ctx.userId) });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'An error occurred while explaining the compiler output using AI.' });
  }
};

// Explanation of the selected code with the saved version as context; not stored
const getCodeExplanation = async (req, res) => {
  const selection = trimmed(req.body.selection);
  if (!selection || selection.length > maxSelectionLength) {
    return res.status(400).json({ message: `The selected code must have 1 to ${maxSelectionLength} characters.` });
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
      courseId: ctx.courseId,
      projectId: ctx.projectId,
    });

    res.status(200).json({ answer, remainingRequests: await remainingRequests(ctx.userId) });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'An error occurred while explaining the code using AI.' });
  }
};

// Review of the last submission if it passed all tests; once per submission, stored as a chat line
const getCodeReview = async (req, res) => {
  try {
    const ctx = await checkProject(req, res, ['codeReview']);
    if (!ctx) return;

    const submission = await submissionSrv.getUserSubmissionForProjectInCourse(ctx.courseId, ctx.projectId, ctx.userId);
    const canReview =
      submission && submission.numTestsPassed > 0 && submission.numTestsFailed === 0 && !submission.hasCodeReview;
    if (!canReview) {
      return res.status(403).json({ message: 'Only a new submission that passed all tests can be reviewed.' });
    }
    const hasRequestLeft = await useRequest(ctx, res);
    if (!hasRequestLeft) return;

    const staticFiles = await projectSrv.getAllStaticFilesOfProject(ctx.projectId);
    const filteredFiles = JSON.parse(submission.userFilesDump).filter((file) => !file.isStatic && !file.isFolder);

    const review = await aiSrv.askForCodeReview({
      staticFilesContent: staticFiles.map((file) => file.content).join('\n'),
      filteredFiles,
      userId: ctx.userId,
      courseId: ctx.courseId,
      projectId: ctx.projectId,
    });

    // Marked only after a review, a failed AI call can be repeated
    await submission.update({ hasCodeReview: true });
    const line = await addRobyLine(ctx, 'codeReview', review);

    res.status(200).json({ line, remainingRequests: await remainingRequests(ctx.userId) });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'An error occurred while reviewing the code using AI.' });
  }
};

// Usage stats of the AI tools as CSV download
const getUsageStats = async (req, res) => {
  try {
    const csvStats = await aiSrv.getUsageStats();
    res.setHeader('Content-disposition', 'attachment; filename=usage-stats.csv');
    res.set('Content-Type', 'text/csv');
    res.status(200).send(csvStats);
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'An error occurred while fetching the AI usage stats.' });
  }
};

/**
 * Returns the remaining AI requests of the user, loaded by the IDE.
 * Assumes: user is authenticated and the user himself (route)
 * @param req
 * @param res
 */
const getRemainingRequests = async (req, res) => {
  try {
    const limit = await aiSrv.getRemainingRequests(req.user.id);
    res.status(200).json(limit);
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'Error while loading the remaining AI requests.' });
  }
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
