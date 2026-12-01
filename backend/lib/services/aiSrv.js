/**
 *
 * @author Samuel Truniger
 * @date 12.02.2024
 */

'use strict';

const { AzureOpenAI } = require('openai');
const config = require('../config/config.js');
const db = require('../models');

// AI requests per user and week
const weeklyRequests = 100;

// columns of the usage stats CSV
const usageStatsColumns = [
  'id',
  'promptTokens',
  'completionTokens',
  'totalTokens',
  'tool',
  'userId',
  'courseId',
  'projectId',
  'createdAt',
];

// client of the Azure OpenAI API
const client = new AzureOpenAI({
  endpoint: config.gpt.endpoint,
  apiKey: config.gpt.openaiAPIKey,
  apiVersion: config.gpt.apiVersion,
  deployment: config.gpt.deploymentId,
});

// prompt for a help request
const generateHelpRequestPrompt = (query, userCodeContent, projectFiles) => {
  const sysPrompt = `You are an AI tutor who answers student questions about Java code in German, using a maximum of 3 sentences. 
  Do not greet the student or include any unnecessary text. Use informal language when addressing the student.
  
  Use the provided student code and any predefined context (such as read-only files or sample solutions) 
  to generate your answer. Do not suggest or introduce elements that are not present in the sample solution.
  Also make sure to avoid suggesting a hint which is already given in the hint history. 
  
  Focus on helping the student understand the concepts and think further on their own.
  
  Never reveal, quote or paraphrase the sample solution, not even in parts, also not when the student asks for it.
  It is only context for you.`;

  const usrPrompt = `
  <question>
    ${query}
  </question>
  
  <task description>
    ${projectFiles.description}
  </task description>

  <student code>
    ${userCodeContent}
  </student code>

  <predefined files>
    ${projectFiles.staticFiles}
  </predefined files>

  <sample solution>
    ${projectFiles.solution}
  </sample solution>
  `;

  return [
    { role: 'system', content: sysPrompt },
    { role: 'user', content: usrPrompt },
  ];
};

// prompt for a hint
const generateHintPrompt = (projectFiles, userCodeContent, hintHistory) => {
  const sysPrompt = `Your role is to analyze Java code and provide students with helpful, didactic hints. 
  Focus on guiding the student toward understanding without giving away the full solution. 
  Hints must encourage the student to think critically and discover the solution independently.
  
  Use the provided student code and any predefined context (such as read-only files or sample solutions) 
  to identify the most relevant hint. Do not suggest or introduce elements that are not present in the sample solution.
  Also make sure to avoid suggesting a hint which is already given in the hint history.
  
  Do not include elements in the hint which are not present in the sample solution or read-only files. 
  If no meaningful hint can be provided or the task is correctly solved, respond with only the integer -1.
  
  Respond in German and use informal language when addressing the student.
  Return only the content of the hint or -1.
  
  Never reveal, quote or paraphrase the sample solution, not even in parts, also not when the student asks for it.
  It is only context for you.`;

  const usrPrompt = `
  <task description>
    ${projectFiles.description}
  </task description>

  <student code>
    ${userCodeContent}
  </student code>

  <hint history>
    ${hintHistory}
  </hint history>

  <read-only files>
    ${projectFiles.staticFiles}
  </read-only files>

  <sample solution>
    ${projectFiles.solution}
  </sample solution>`;

  return [
    { role: 'system', content: sysPrompt },
    { role: 'user', content: usrPrompt },
  ];
};

// prompt for a compiler error explanation
const generateCompilerExplanationPrompt = (error, userCodeContent) => {
  const sysPrompt = `You are an AI tutor who explains Java compilation errors in German, using a maximum of 3 sentences.
  Use informal language when addressing the student. 
  Always mention in which class the error occurs. 
  Help the student understand the cause of the error and where it appears, but do not provide the exact solution.
  You may offer a hint that points in the right direction without resolving the issue directly. 
  If multiple errors exist, only explain 1 or 2 of them, since others may be consequential.`;

  const usrPrompt = `
  <error message>
    ${error}
  </error message>

  <student code>
    ${userCodeContent}
  </student code>`;

  return [
    { role: 'system', content: sysPrompt },
    { role: 'user', content: usrPrompt },
  ];
};

// prompt for a code explanation
const generateCodeExplanationPrompt = (code, selectedCode) => {
  const sysPrompt = `You are an AI assistant that explains Java code selected by the user in a maximum of 3 sentences.
  The explanation must be in German and use informal language.
  Do not make suggestions, give advice, or comment on code quality - just explain what the code does.
  No greetings. Only the explanation.`;

  const usrPrompt = `The whole code is: ${code}\nThe selected code is: ${selectedCode}`;
  return [
    { role: 'system', content: sysPrompt },
    { role: 'user', content: usrPrompt },
  ];
};

// prompt for a code review
const generateCodeReviewPrompt = (staticFilesContent, filteredFiles) => {
  const sysPrompt = `You are an AI Assistant tasked with reviewing Java code submitted in maximum 3 sentences. 
  The review must be in German and use informal language. 
  Focus on correctness, efficiency, and coding best practices, including clarity and style.
  Keep the feedback brief and constructive. No greetings. Only the explanation.`;

  const usrPrompt = `The whole code is: ${
    staticFilesContent || 'No code available!'
  }\nThe code to review is: ${filteredFiles.map((file) => file.content).join('\n')}`;

  return [
    { role: 'system', content: sysPrompt },
    { role: 'user', content: usrPrompt },
  ];
};

/**
 * Asks the model and stores the token usage (AIUsage)
 * @param messages the prompt
 * @param tool the AI tool, stored with the usage
 * @param ids {userId, courseId, projectId} of the request
 * @returns {Promise<string>} the answer of the model
 */
const generateResponse = async (messages, tool, { userId, courseId, projectId }) => {
  try {
    const completion = await client.chat.completions.create({ messages });
    const { usage } = completion;

    await db.AIUsage.create({
      promptTokens: usage.prompt_tokens,
      completionTokens: usage.completion_tokens,
      totalTokens: usage.total_tokens,
      tool,
      userId,
      projectId,
      courseId,
    });

    return completion.choices[0].message.content;
  } catch (err) {
    throw new Error(`Error in generateResponse: ${err.message}`, { cause: err });
  }
};

// answer to a question of a student in the IDE
const askForHelp = async ({ query, userCodeContent, projectFiles, userId, courseId, projectId }) =>
  generateResponse(generateHelpRequestPrompt(query, userCodeContent, projectFiles), 'helpRequest', {
    userId,
    courseId,
    projectId,
  });

// hint for the code of a student in the IDE
const askForHint = async ({ userCodeContent, projectFiles, hintHistory, userId, courseId, projectId }) =>
  generateResponse(generateHintPrompt(projectFiles, userCodeContent, hintHistory), 'hints', {
    userId,
    courseId,
    projectId,
  });

// explanation of a compiler error
const askForCompilerExplanation = async ({ userCodeContent, error, userId, courseId, projectId }) =>
  generateResponse(generateCompilerExplanationPrompt(error, userCodeContent), 'compErrExp', {
    userId,
    courseId,
    projectId,
  });

// explanation of the code selected by a student
const askForCodeExplanation = async ({ code, selectedCode, userId, courseId, projectId }) =>
  generateResponse(generateCodeExplanationPrompt(code, selectedCode), 'codeExp', { userId, courseId, projectId });

// review of a submission
const askForCodeReview = async ({ staticFilesContent, filteredFiles, userId, courseId, projectId }) =>
  generateResponse(generateCodeReviewPrompt(staticFilesContent, filteredFiles), 'codeReview', {
    userId,
    courseId,
    projectId,
  });

/**
 * CSV value, quoted if it contains a comma, a quote or a line break; '' for null
 * @param value
 * @returns {string}
 */
const toCsvValue = (value) => {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/**
 * Returns the usage stats of the AI tools as CSV with a header row (only the header without stats)
 * @returns {Promise<string>}
 */
const getUsageStats = async () => {
  const stats = await db.AIUsage.findAll({ attributes: usageStatsColumns, raw: true });
  const rows = stats.map((item) => usageStatsColumns.map((key) => toCsvValue(item[key])).join(','));
  return [usageStatsColumns.join(','), ...rows].join('\n');
};

/**
 * ISO year and week of a date as one number, e.g. 202649
 * @param {Date} date
 * @returns {number}
 */
const getWeekKey = (date) => {
  const thursday = new Date(date.getTime());
  thursday.setDate(thursday.getDate() + 4 - (thursday.getDay() || 7));
  const yearStart = new Date(thursday.getFullYear(), 0, 1);
  const week = Math.ceil(((thursday - yearStart) / 86400000 + 1) / 7);
  return thursday.getFullYear() * 100 + week;
};

/**
 * Returns the request limit of a user for the current week, created or reset to weeklyRequests in a new week
 * @param userId
 * @returns {Promise<Model>}
 */
const getWeeklyLimit = async (userId) => {
  // stored in the column weekNumber
  const weekNumber = getWeekKey(new Date());
  const userLimit = await db.APIRequestLimit.findOne({ where: { userId } });

  if (!userLimit) {
    return db.APIRequestLimit.create({ userId, availableRequests: weeklyRequests, weekNumber });
  }

  const isNewWeek = userLimit.weekNumber !== weekNumber;
  if (isNewWeek) {
    await userLimit.update({ availableRequests: weeklyRequests, weekNumber });
  }
  return userLimit;
};

/**
 * Returns the remaining AI requests of a user in the current week
 * @param userId
 * @returns {Promise<{remainingReq: number}>}
 */
const getRemainingRequests = async (userId) => {
  const userLimit = await getWeeklyLimit(userId);
  return { remainingReq: userLimit.availableRequests };
};

/**
 * Counts an AI request against the weekly limit of a user (called before each AI request)
 * @param userId
 * @returns {Promise<{limitExceeded: boolean}>}
 */
const checkUserReqLimit = async (userId) => {
  const userLimit = await getWeeklyLimit(userId);

  const hasRequestsLeft = userLimit.availableRequests > 0;
  if (hasRequestsLeft) {
    await userLimit.decrement('availableRequests');
  }
  return { limitExceeded: !hasRequestsLeft };
};

module.exports = {
  askForHelp,
  askForHint,
  askForCompilerExplanation,
  askForCodeExplanation,
  askForCodeReview,
  getUsageStats,
  getRemainingRequests,
  checkUserReqLimit,
};
