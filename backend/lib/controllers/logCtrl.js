'use strict';

/**
 * Created by Martin on 22/09/14.
 */

const logSrv = require('../services/logSrv.js');

/**
 * Get compilation log summary per day. If the requests has a projectId defined, then
 * returns the summary for that projectID, otherwise it returns it for all projects
 * @param req
 * @param res
 */
const getCompilationPerDayLogs = function (req, res) {
  var projectId = req.params.projectId;
  logSrv.showCompilationPerDayLogs(req.query.startDateLogs, req.query.endDateLogs, projectId, res);
};

/**
 * Get project access log summary per project
 * @param req
 * @param res
 */
const getProjectAccessPerProjectLogs = function (req, res) {
  var projectId = req.params.projectId;
  logSrv.showProjectAccessPerProject(projectId, req.query.startDateLogs, req.query.endDateLogs, res);
};

/**
 * Get compilation summary per project
 * @param req
 * @param res
 */
const getCompilerActivityPerProjectLogs = function (req, res) {
  var projectId = parseInt(req.params.projectId);
  logSrv.showCompilerActivityPerProject(projectId, req.query.startDateLogs, req.query.endDateLogs, res);
};

/**
 * Get submit summary per project
 * @param req
 * @param res
 */
const getSubmitPerProjectLogs = function (req, res) {
  var projectId = req.params.projectId;
  logSrv.showSubmitPerProject(projectId, req.query.startDateLogs, req.query.endDateLogs, res);
};

/**
 * Get the project access per day (for all projects)
 * @param req
 * @param res
 */
const getProjectAccessPerDayLogs = function (req, res) {
  var projectId = req.params.projectId;
  logSrv.showProjectAccessPerDayLogs(req.query.startDateLogs, req.query.endDateLogs, projectId, res);
};

// export the service functions
module.exports = {
  getProjectAccessPerProjectLogs,
  getCompilerActivityPerProjectLogs,
  getSubmitPerProjectLogs,
  getCompilationPerDayLogs,
  getProjectAccessPerDayLogs,
};
