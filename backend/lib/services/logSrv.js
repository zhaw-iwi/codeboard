/**
 * Created by Martin on 09/09/14.
 * Logs and project statistics (actions on projects, page accesses and submissions) in MongoDB.
 */

'use strict';

const mongoose = require('mongoose');
const { logError } = require('../logger.js');

const Schema = mongoose.Schema;

const compilerSchema = new Schema({
  id: String,
  projectId: Number,
  startTime: Date,
  endTime: Date,
  time: Number,
  userName: String,
  language: String,
  action: String,
  description: String,
});

const compilerModel = mongoose.model('compilerlog', compilerSchema);

// Python has no compiler: its compile action runs the program
const isPython = /^Python/;
const compilations = { action: { $in: ['compile', 'compileandrun'] }, language: { $not: isPython } };
const runs = { $or: [{ action: { $in: ['run', 'compileandrun'] } }, { action: 'compile', language: isPython }] };

const pageViewSchema = new Schema({
  pageCode: String,
  date: Date,
  userName: String,
  projectId: String,
  description: String,
});

const pageViewModel = mongoose.model('pageviewlog', pageViewSchema);

// open a limited or a full project
const projectAccess = { $or: [{ pageCode: '11' }, { pageCode: '9' }] };

const startTimer = () => new Date();

// username, 'lti-<id>' for LTI requests without login
const getUserName = (req) => {
  if (req.user) return req.user.username;
  if (req.body?.hasLtiData) return 'lti-' + req.body.ltiData.ltiUserId;
  return '#anonymous';
};

/**
 * Logs an action (compile, run, test, tool) on a project; doesn't wait for the save.
 * @param req request of the action
 * @param startTime start of the action (startTimer)
 * @param data the action payload: id, language, action, files
 * @param error '' or a description of the error
 */
const addActionLog = (req, startTime, data, error) => {
  const endTime = new Date();
  const fileCount = data.files ? ' - number of files ' + data.files.length : '';
  const isFirstTime = data.id == null;

  const log = new compilerModel({
    id: data.id,
    projectId: req.params.projectId,
    startTime,
    endTime,
    time: Math.abs(endTime - startTime) / 1000,
    userName: getUserName(req),
    language: data.language,
    action: data.action,
    description: (isFirstTime ? 'first time' : 'other') + error + fileCount,
  });
  log.save().catch((err) => {
    logError('Error in the Mongo action log', err);
  });
};

/**
 * Logs a page event (see events); doesn't wait for the save.
 * @param event { pageCode, date, userName, projectId, description }
 */
const addPageLog = (event) => {
  new pageViewModel(event).save().catch((err) => {
    logError('Error in the Mongo action log', err);
  });
};

// whole days in server time
const dateRange = (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const isValid = !isNaN(start) && !isNaN(end);
  if (!isValid) throw new RangeError(`Invalid date range: ${startDate} - ${endDate}`);

  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);
  return { $gte: start, $lte: end };
};

const perDay = (dateField) => ({
  year: { $year: dateField },
  month: { $month: dateField },
  day: { $dayOfMonth: dateField },
});

const perUser = (dateField) => ({
  _id: '$userName',
  lastDate: { $max: dateField },
  lastProject: { $last: '$projectId' },
  countProjectAccess: { $sum: 1 },
});

const compilerStatsPerDay = (actions, projectId, range) =>
  compilerModel.aggregate([
    { $match: { $and: [actions, { endTime: range }, { projectId: parseInt(projectId) }] } },
    {
      $group: {
        _id: perDay('$startTime'),
        totalTime: { $sum: '$time' },
        averageTime: { $avg: '$time' },
        min: { $min: '$time' },
        max: { $max: '$time' },
        count: { $sum: 1 },
      },
    },
  ]);

const compilerUsers = (actions, projectId, range) =>
  compilerModel.aggregate([
    { $match: { $and: [{ projectId: parseInt(projectId) }, actions, { endTime: range }] } },
    { $group: perUser('$startTime') },
  ]);

/**
 * Compilations and runs of a project per day.
 */
const showCompilationPerDayLogs = async (projectId, startDate, endDate) => {
  const range = dateRange(startDate, endDate);
  return {
    compilerLogs: await compilerStatsPerDay(compilations, projectId, range),
    compilerRunLogs: await compilerStatsPerDay(runs, projectId, range),
  };
};

/**
 * Compilations and runs of a project per user.
 */
const showCompilerActivityPerProject = async (projectId, startDate, endDate) => {
  const range = dateRange(startDate, endDate);
  return {
    compilerLogs: await compilerUsers(compilations, projectId, range),
    compilerRunLogs: await compilerUsers(runs, projectId, range),
  };
};

/**
 * Accesses of a project per user.
 */
const showProjectAccessPerProject = async (projectId, startDate, endDate) => {
  const range = dateRange(startDate, endDate);
  return {
    projectAccess: await pageViewModel.aggregate([
      { $match: { $and: [{ projectId: String(projectId) }, projectAccess, { date: range }] } },
      { $group: perUser('$date') },
    ]),
  };
};

/**
 * Submissions of a project per user.
 */
const showSubmitPerProject = async (projectId, startDate, endDate) => {
  const range = dateRange(startDate, endDate);
  return {
    submitLogs: await pageViewModel.aggregate([
      { $match: { $and: [{ projectId: String(projectId) }, { pageCode: '16' }, { date: range }] } },
      { $group: perUser('$date') },
    ]),
  };
};

/**
 * Accesses of a project per day.
 */
const showProjectAccessPerDayLogs = async (projectId, startDate, endDate) => {
  const range = dateRange(startDate, endDate);
  return {
    projectAccessPerDay: await pageViewModel.aggregate([
      { $match: { $and: [projectAccess, { date: range }, { projectId: String(projectId) }] } },
      { $group: { _id: perDay('$date'), count: { $sum: 1 } } },
    ]),
  };
};

// page events for addPageLog
const events = {
  signinEvent: (req, user) => ({
    pageCode: 3, // sign in
    date: new Date(),
    userName: user,
  }),

  failedSigninEvent: (req) => ({
    pageCode: 4, // failed sign in
    date: new Date(),
    userName: req.body.username,
    description: 'wrong password',
  }),

  signoutEvent: (req) => ({
    pageCode: 5, // sign out
    date: new Date(),
    userName: getUserName(req),
  }),

  createProjectEvent: (req, projectId) => ({
    pageCode: 6, // create project
    date: new Date(),
    userName: getUserName(req),
    projectId,
  }),

  failedCreateProjectEvent: (req) => ({
    pageCode: 7, // failed create project
    date: new Date(),
    userName: getUserName(req),
    projectId: req.body.projectname,
  }),

  openFullProjectEvent: (req) => ({
    pageCode: 9, // open a full project (with hidden files)
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  }),

  openNonExistingProjectEvent: (req) => ({
    pageCode: 10, // open non existing project
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  }),

  openLimitedProjectEvent: (req) => ({
    pageCode: 11, // open limited project
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  }),

  updateUserProfileEvent: (req) => ({
    pageCode: 13, // update user profile
    date: new Date(),
    userName: req.params.username,
  }),

  accessProjectProfileEvent: (req) => ({
    pageCode: 14, // access project profile
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  }),

  updateProjectProfileEvent: (req) => ({
    pageCode: 15, // update project profile
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  }),

  submitEvent: (req) => ({
    pageCode: 16, // submit project
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  }),

  failedLtiSigninEvent: (req) => ({
    pageCode: 18, // failed lti authentication
    date: new Date(),
    userName: req.body.user_id,
    description: 'LTI authentication failed',
  }),

  LtiSigninEvent: (req, user) => ({
    pageCode: 19, // lti authentication
    date: new Date(),
    userName: user,
  }),
};

module.exports = {
  addActionLog,
  addPageLog,
  startTimer,
  showCompilationPerDayLogs,
  showProjectAccessPerProject,
  showCompilerActivityPerProject,
  showSubmitPerProject,
  showProjectAccessPerDayLogs,
  events,
};
