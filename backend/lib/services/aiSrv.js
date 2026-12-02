/**
 *
 * @author Samuel Truniger
 * @date 12.02.2024
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { AzureOpenAI } = require('openai');
const config = require('../config/config.js');
const db = require('../models');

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
  // the IDE waits for the answer; the SDK default is 10 minutes with 2 retries
  timeout: 60 * 1000,
  maxRetries: 1,
});

// prompts of the AI tools in lib/prompts/<name>.md, read once at startup
const readPrompt = (name) => fs.readFileSync(path.join(__dirname, '../prompts', `${name}.md`), 'utf8').trim();
const rules = { answerRules: readPrompt('answerRules'), solutionRules: readPrompt('solutionRules') };

/**
 * Replaces the placeholders {{name}} of a prompt
 * @param template the text of a prompt file
 * @param values e.g. {language, answerRules, solutionRules}
 * @returns {string}
 */
const fillPrompt = (template, values) =>
  template.replace(/\{\{(\w+)\}\}/g, (placeholder, key) => {
    // a typo would send "undefined" to the model
    const isKnown = key in values;
    if (!isKnown) throw new Error(`Unknown prompt placeholder ${placeholder}`);
    return values[key];
  });

// system prompt and the context as sections like <student code>...</student code>
const toMessages = (system, context) => [
  { role: 'system', content: system },
  {
    role: 'user',
    content: Object.entries(context)
      .map(([name, text]) => `<${name}>\n${text}\n</${name}>`)
      .join('\n\n'),
  },
];

/**
 * The AI tools: the name stored in AIUsage, the system prompt (lib/prompts) with the placeholders {{language}},
 * {{answerRules}} and {{solutionRules}}, and the sections of the user prompt.
 * The sections get the code of the student as code and projectSrv.getProjectFiles as project.
 */
const tools = {
  // question of a student
  help: {
    usageName: 'helpRequest',
    system: readPrompt('help'),
    context: ({ question, code, project }) => ({
      question,
      'task description': project.description,
      'student code': code,
      'predefined files': project.staticFiles,
      'sample solution': project.solution,
    }),
  },
  // tip for the current code
  hint: {
    usageName: 'hints',
    system: readPrompt('hint'),
    context: ({ code, project, hintHistory }) => ({
      'task description': project.description,
      'student code': code,
      'hint history': hintHistory,
      'predefined files': project.staticFiles,
      'sample solution': project.solution,
    }),
    responseFormat: {
      type: 'json_schema',
      json_schema: {
        name: 'hint',
        strict: true,
        schema: {
          type: 'object',
          properties: { hint: { type: ['string', 'null'], description: 'The hint, null if there is none' } },
          required: ['hint'],
          additionalProperties: false,
        },
      },
    },
  },
  // explanation of a compiler output
  compilerExplanation: {
    usageName: 'compErrExp',
    system: readPrompt('compilerExplanation'),
    context: ({ output, code, project }) => ({
      'compiler output': output,
      'student code': code,
      'predefined files': project.staticFiles,
    }),
  },
  // explanation of the code selected by a student
  codeExplanation: {
    usageName: 'codeExp',
    system: readPrompt('codeExplanation'),
    context: ({ selection, code, project }) => ({
      'selected code': selection,
      'student code': code,
      'predefined files': project.staticFiles,
    }),
  },
  // review of a submission that passed all tests
  codeReview: {
    usageName: 'codeReview',
    system: readPrompt('codeReview'),
    context: ({ code, project }) => ({
      'task description': project.description,
      'student code': code,
      'predefined files': project.staticFiles,
      'sample solution': project.solution,
    }),
  },
};

/**
 * Asks the model with the prompt of an AI tool and stores the token usage (AIUsage)
 * @param tool a key of tools
 * @param input the values of the tool's sections, with project (projectSrv.getProjectFiles)
 * @param ids {userId, courseId, projectId} of the request
 * @returns {Promise<string|Object>} the answer of the model, parsed for tools with structured output
 */
const ask = async (tool, input, { userId, courseId, projectId }) => {
  const { usageName, system, context, responseFormat } = tools[tool];
  const messages = toMessages(fillPrompt(system, { ...rules, language: input.project.language }), context(input));
  try {
    const completion = await client.chat.completions.create({ messages, response_format: responseFormat });
    const { usage } = completion;

    await db.AIUsage.create({
      promptTokens: usage.prompt_tokens,
      completionTokens: usage.completion_tokens,
      totalTokens: usage.total_tokens,
      tool: usageName,
      userId,
      projectId,
      courseId,
    });

    const { content } = completion.choices[0].message;
    return responseFormat ? JSON.parse(content) : content;
  } catch (err) {
    throw new Error(`AI request ${tool} failed: ${err.message}`, { cause: err });
  }
};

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
 * Returns the request limit of a user for the current week, created or reset to the weekly limit in a new week
 * @param userId
 * @returns {Promise<Model>}
 */
const getWeeklyLimit = async (userId) => {
  // stored in the column weekNumber
  const weekNumber = getWeekKey(new Date());
  const userLimit = await db.APIRequestLimit.findOne({ where: { userId } });

  if (!userLimit) {
    return db.APIRequestLimit.create({ userId, availableRequests: config.gpt.weeklyRequests, weekNumber });
  }

  const isNewWeek = userLimit.weekNumber !== weekNumber;
  if (isNewWeek) {
    await userLimit.update({ availableRequests: config.gpt.weeklyRequests, weekNumber });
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
  ask,
  getUsageStats,
  getRemainingRequests,
  checkUserReqLimit,
};
