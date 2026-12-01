/**
 * Created by Martin on 09/09/14.
 * This service is used for logs and project statistics (actions on project, accesses and submissions). It uses mongoDB.
 */

'use strict';

// Application Config
const config = require('../config/config');
const mongoose = require('mongoose');

// Connect to database -> already done in server.js

// compilation schema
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

const compilerModel = mongoose.model('compilerlog', compilerSchema); // todo angepasst

const compileActions = ['compile', 'compileandrun'];
const runActions = ['run', 'compileandrun'];

const pageViewSchema = new Schema({
  pageCode: String, //page    : String,
  date: Date,
  userName: String,
  projectId: String,
  description: String,
});

const pageViewModel = mongoose.model('pageviewlog', pageViewSchema);
var events = {};

/**
 * Stores the time when the request started
 */
var startTimer = function () {
  return new Date();
};

/**
 * Returns the user name stored in the Req object, if any
 * @param req
 * @returns {*}
 */
function getUserName(req) {
  // default user name
  var usrName = '#anonymous';

  // if the user is logged in, we can get her user name
  if (req.user != undefined && req.user != null) {
    usrName = req.user.username;
  } else if (req.body.hasLtiData) {
    // we don't know the username but can get the lti-username
    usrName = 'lti-' + req.body.ltiData.ltiUserId;
  }

  return usrName;
}

/**
 * Logs an action (compile, run, test, tool) in the collection compilerLog
 * @param req: request object where the store username, projectId
 * @param data: compilation data: id, language, and action
 * @param desc: usually nul, except an error occurs
 * @param error: indicates if there was an error; if not, it is empty
 */
var addActionLog = function (req, startTime, data, error) {
  var id = data.id;
  var language = data.language;
  var action = data.action;

  var logData = '';
  if (data.files != null) {
    logData = logData + ' - number of files ' + data.files.length;
  }

  var description;
  if (data.id == undefined || (data.language == 'Eiffel' && data.clean)) {
    description = 'first time' + error + logData;
  } else {
    description = 'other' + error + logData;
  }

  // the id of project
  var projectId = req.params.projectId;
  var userName = getUserName(req);

  var endTime = new Date();
  var log = new compilerModel({
    id: id,
    projectId: projectId,
    startTime: startTime,
    endTime: endTime,
    time: Math.abs(endTime - startTime) / 1000,
    userName: userName,
    language: language,
    action: action,
    description: description,
  });
  log
    .save()
    .then((res) => {})
    .catch((err) => {
      console.log('Error in the log: ' + err);
    });
};

/**
 * Creates a log for accessing to a page. This function expects an object
 * with fields pageCode, page, date, and description.
 * @param log
 */
var addPageLog = function (log) {
  var log = new pageViewModel(log);

  log
    .save()
    .then((res) => {})
    .catch((err) => {
      console.log('Error in the log: ' + err);
    });
};

/**
 * Show a summary of the compilation logs aggregated per day.
 * If projectId is undefined, it gets the summary for all projects, otherwise
 * it gets the summary for the 'projectId'
 */
var showCompilationPerDayLogs = function (startDate, endDate, projectId, res) {
  var startDate1 = new Date(startDate);
  var endDate1 = new Date(endDate);
  startDate1.setHours(0, 0, 0, 0);
  endDate1.setHours(23, 59, 59, 59);

  var inputStartDate = new Date(startDate1.toISOString());
  var inputEndDate = new Date(endDate1.toISOString());

  var result = {};
  const filterCompiler = {
    $match: {
      $and: [
        { action: { $in: compileActions } },
        { endTime: { $gte: inputStartDate, $lte: inputEndDate } },
        { projectId: parseInt(projectId) },
      ],
    },
  };
  const filterRun = {
    $match: {
      $and: [
        { action: { $in: runActions } },
        { endTime: { $gte: inputStartDate, $lte: inputEndDate } },
        { projectId: parseInt(projectId) },
      ],
    },
  };
  const filterTest = {
    $match: {
      $and: [
        { action: 'test' },
        { endTime: { $gte: inputStartDate, $lte: inputEndDate } },
        { projectId: parseInt(projectId) },
      ],
    },
  };
  const filterTool = {
    $match: {
      $and: [
        { action: 'tool' },
        { endTime: { $gte: inputStartDate, $lte: inputEndDate } },
        { projectId: parseInt(projectId) },
      ],
    },
  };
  compilerModel
    .aggregate([
      filterCompiler,
      {
        $group: {
          _id: { year: { $year: '$startTime' }, month: { $month: '$startTime' }, day: { $dayOfMonth: '$startTime' } },
          totalTime: { $sum: '$time' },
          averageTime: { $avg: '$time' },
          min: { $min: '$time' },
          max: { $max: '$time' },
          count: { $sum: 1 },
        },
      },
    ])
    .then(function (compilerLogs) {
      result.compilerLogs = compilerLogs; // store 'compile' logs
      compilerModel
        .aggregate([
          filterRun,
          {
            $group: {
              _id: {
                year: { $year: '$startTime' },
                month: { $month: '$startTime' },
                day: { $dayOfMonth: '$startTime' },
              },
              totalTime: { $sum: '$time' },
              averageTime: { $avg: '$time' },
              min: { $min: '$time' },
              max: { $max: '$time' },
              count: { $sum: 1 },
            },
          },
        ])
        .then(function (compilerLogs) {
          result.compilerRunLogs = compilerLogs; // store 'run' logs
          compilerModel
            .aggregate([
              filterTest,
              {
                $group: {
                  _id: {
                    year: { $year: '$startTime' },
                    month: { $month: '$startTime' },
                    day: { $dayOfMonth: '$startTime' },
                  },
                  totalTime: { $sum: '$time' },
                  averageTime: { $avg: '$time' },
                  min: { $min: '$time' },
                  max: { $max: '$time' },
                  count: { $sum: 1 },
                },
              },
            ])
            .then(function (compilerLogs) {
              result.compilerTestLogs = compilerLogs; // store 'test' logs
              compilerModel
                .aggregate([
                  filterTool,
                  {
                    $group: {
                      _id: {
                        year: { $year: '$startTime' },
                        month: { $month: '$startTime' },
                        day: { $dayOfMonth: '$startTime' },
                      },
                      totalTime: { $sum: '$time' },
                      averageTime: { $avg: '$time' },
                      min: { $min: '$time' },
                      max: { $max: '$time' },
                      count: { $sum: 1 },
                    },
                  },
                ])
                .then(function (compilerLogs) {
                  result.compilerToolLogs = compilerLogs; // store 'tool' logs
                  res.send(result);
                })
                .catch(function (err) {
                  console.log('Error DB');
                  res.sendStatus(500);
                });
            })
            .catch(function (err) {
              console.log('Error DB');
              res.sendStatus(500);
            });
        })
        .catch(function (err) {
          console.log('Error DB');
          res.sendStatus(500);
        });
    })
    .catch(function (err) {
      console.log('Error DB');
      res.sendStatus(500);
    });
};

/**
 * Show a summary of the compilation logs aggregated per hour (and day)
 */
var showCompilerActivityPerProject = function (projectId, startDate, endDate, res) {
  var startDate1 = new Date(startDate);
  var endDate1 = new Date(endDate);
  startDate1.setHours(0, 0, 0, 0);
  endDate1.setHours(23, 59, 59, 59);

  var inputStartDate = new Date(startDate1.toISOString());
  var inputEndDate = new Date(endDate1.toISOString());

  var result = {};
  compilerModel
    .aggregate([
      {
        $match: {
          $and: [
            { projectId: projectId },
            { action: { $in: compileActions } },
            { endTime: { $gte: inputStartDate, $lte: inputEndDate } },
          ],
        },
      },
      {
        $group: {
          _id: '$userName',
          lastDate: { $last: '$startTime' },
          lastProject: { $last: '$projectId' },
          countProjectAccess: { $sum: 1 },
        },
      },
    ])
    .then(function (compilerLogs) {
      result.compilerLogs = compilerLogs;
      compilerModel
        .aggregate([
          {
            $match: {
              $and: [
                { projectId: projectId },
                { action: { $in: runActions } },
                { endTime: { $gte: inputStartDate, $lte: inputEndDate } },
              ],
            },
          },
          {
            $group: {
              _id: '$userName',
              lastDate: { $last: '$startTime' },
              lastProject: { $last: '$projectId' },
              countProjectAccess: { $sum: 1 },
            },
          },
        ])
        .then(function (compilerRunLogs) {
          result.compilerRunLogs = compilerRunLogs;
          res.send(result);
        })
        .catch(function (err) {
          console.log('Error DB');
          res.sendStatus(500);
        });
    })
    .catch(function (err) {
      console.log('Error DB');
      res.sendStatus(500);
    });
};

/**
 * Show a summary of the project access for a particular projectId, grouped by user
 */
var showProjectAccessPerProject = function (projectId, startDate, endDate, res) {
  var startDate1 = new Date(startDate);
  var endDate1 = new Date(endDate);
  startDate1.setHours(0, 0, 0, 0);
  endDate1.setHours(23, 59, 59, 59);

  var inputStartDate = new Date(startDate1.toISOString());
  var inputEndDate = new Date(endDate1.toISOString());
  var filter = {
    $match: {
      $and: [
        { projectId: projectId },
        { $or: [{ pageCode: '11' }, { pageCode: '9' }] },
        { date: { $gte: inputStartDate, $lte: inputEndDate } },
      ],
    },
  };

  var result = {};
  pageViewModel
    .aggregate([
      filter,
      {
        $group: {
          _id: '$userName',
          lastDate: { $last: '$date' },
          lastProject: { $last: '$projectId' },
          countProjectAccess: { $sum: 1 },
        },
      },
    ])
    .then(function (projectAccess) {
      result.projectAccess = projectAccess;
      res.send(result);
    })
    .catch(function (err) {
      console.log('Error DB');
      res.sendStatus(500);
    });
};

/**
 * Shows the submitions done per project
 * @param projectId
 * @param res
 */
var showSubmitPerProject = function (projectId, startDate, endDate, res) {
  var startDate1 = new Date(startDate);
  var endDate1 = new Date(endDate);
  startDate1.setHours(0, 0, 0, 0);
  endDate1.setHours(23, 59, 59, 59);

  var inputStartDate = new Date(startDate1.toISOString());
  var inputEndDate = new Date(endDate1.toISOString());

  var result = {};
  pageViewModel
    .aggregate([
      {
        $match: {
          $and: [{ projectId: projectId }, { pageCode: '16' }, { date: { $gte: inputStartDate, $lte: inputEndDate } }],
        },
      },
      {
        $group: {
          _id: '$userName',
          lastDate: { $last: '$date' },
          lastProject: { $last: '$projectId' },
          countProjectAccess: { $sum: 1 },
        },
      },
    ])
    .then(function (submissions) {
      result.submitLogs = submissions;
      res.send(result);
    })
    .catch(function (err) {
      console.log('Error DB');
      res.sendStatus(500);
    });
};

var showProjectAccessPerDayLogs = function (startDate, endDate, projectId, res) {
  var startDate1 = new Date(startDate);
  var endDate1 = new Date(endDate);
  startDate1.setHours(0, 0, 0, 0);
  endDate1.setHours(23, 59, 59, 59);

  var inputStartDate = new Date(startDate1.toISOString());
  var inputEndDate = new Date(endDate1.toISOString());
  const filter = {
    $and: [
      { $or: [{ pageCode: '11' }, { pageCode: '9' }] },
      { date: { $gte: inputStartDate, $lte: inputEndDate } },
      { projectId: projectId },
    ],
  };
  var result = {};
  pageViewModel
    .aggregate([
      { $match: filter },
      {
        $group: {
          _id: { year: { $year: '$date' }, month: { $month: '$date' }, day: { $dayOfMonth: '$date' } },
          count: { $sum: 1 },
        },
      },
    ])
    .then(function (accesses) {
      result.projectAccessPerDay = accesses;
      res.send(result);
    })
    .catch(function (err) {
      console.log('Error DB');
      res.sendStatus(500);
    });
};

/**
 * Log for creating a new user
 * @param user
 * @returns {{pageCode: number, date: Date, userName: string}}
 */
events.createUserEvent = function (req) {
  return {
    pageCode: 1, //'successful user creation',
    date: new Date(),
    userName: req.body.username,
  };
};

/**
 * Log for fail user creation
 * @param user
 * @returns {pageCode: number, date: Date, user: string}}
 */
events.failCreateUserEvent = function (req) {
  return {
    pageCode: 2, //'fail user creation',
    date: new Date(),
    userName: req.body.username,
  };
};

events.signinEvent = function (req, user) {
  return {
    pageCode: 3, // 'sign in',
    date: new Date(),
    userName: user,
  };
};

events.failedSigninEvent = function (req) {
  return {
    pageCode: 4, // 'failed sign in',
    date: new Date(),
    userName: req.body.username,
    description: 'wrong password',
  };
};

events.signoutEvent = function (req) {
  return {
    pageCode: 5, //'sign out',
    date: new Date(),
    userName: getUserName(req),
  };
};

events.createProjectEvent = function (req, pr) {
  return {
    pageCode: 6, // 'create project
    date: new Date(),
    userName: getUserName(req),
    projectId: pr,
  };
};

events.failedCreateProjectEvent = function (req) {
  return {
    pageCode: 7, // 'failed create project
    date: new Date(),
    userName: getUserName(req),
    projectId: req.body.projectname,
  };
};

// TODO: refactor
events.modifyProjectEvent = function (us, pr) {
  return {
    pageCode: 8, // 'modify project
    date: new Date(),
    userName: us,
    projectId: pr,
  };
};

events.openFullProjectEvent = function (req) {
  return {
    pageCode: 9, // 'open a full project (even with hiden files)
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  };
};

events.openNonExistingProjectEvent = function (req) {
  return {
    pageCode: 10, // 'open non existing project
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  };
};

events.openLimitedProjectEvent = function (req) {
  return {
    pageCode: 11, // 'open limited project'
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  };
};

events.updateUserProfileEvent = function (req) {
  return {
    pageCode: 13, // 'update user profile'
    date: new Date(),
    userName: req.params.username,
  };
};

events.accessProjectProfileEvent = function (req) {
  return {
    pageCode: 14, // 'access project profile'
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  };
};

events.updateProjectProfileEvent = function (req) {
  return {
    pageCode: 15, // 'update project profile'
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  };
};

events.submitEvent = function (req) {
  return {
    pageCode: 16, // 'submit project'
    date: new Date(),
    userName: getUserName(req),
    projectId: req.params.projectId,
  };
};

events.resetPasswordEvent = function (req, user) {
  return {
    pageCode: 17, // 'sign in',
    date: new Date(),
    userName: getUserName(req),
  };
};

events.failedLtiSigninEvent = function (req) {
  return {
    pageCode: 18, // 'failed lti authentication',
    date: new Date(),
    ltiUserId: req.body.user_id,
    description: 'LTI authentication failed',
  };
};

events.LtiSigninEvent = function (req, user) {
  return {
    pageCode: 19, // 'lti authentication',
    date: new Date(),
    ltiUserId: req.body.user_id,
  };
};

// export the service functions
exports.addActionLog = addActionLog;
exports.addPageLog = addPageLog;
exports.startTimer = startTimer;
exports.showCompilationPerDayLogs = showCompilationPerDayLogs;
exports.showProjectAccessPerProject = showProjectAccessPerProject;
exports.showCompilerActivityPerProject = showCompilerActivityPerProject;
exports.showSubmitPerProject = showSubmitPerProject;
exports.showProjectAccessPerDayLogs = showProjectAccessPerDayLogs;
exports.events = events;
