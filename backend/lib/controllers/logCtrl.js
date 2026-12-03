'use strict';

/**
 * Created by Martin on 22/09/14.
 *
 * Controller for the statistics of a project.
 */

const logSrv = require('../services/logSrv.js');
const { logRequestError } = require('../logger.js');

const hasValidDates = ({ startDateLogs, endDateLogs }) =>
  !Number.isNaN(Date.parse(startDateLogs)) && !Number.isNaN(Date.parse(endDateLogs));

/**
 * Handler that answers with the statistics of a project in the period ?startDateLogs to ?endDateLogs
 * @param show logSrv function (projectId, startDate, endDate)
 */
const statsHandler = (show) => async (req, res) => {
  if (!hasValidDates(req.query)) return res.status(400).json({ message: 'Invalid start or end date.' });

  const { startDateLogs, endDateLogs } = req.query;
  try {
    res.status(200).json(await show(req.params.projectId, startDateLogs, endDateLogs));
  } catch (err) {
    logRequestError(req, err);
    res.status(500).json({ message: 'Error while loading the statistics.' });
  }
};

module.exports = {
  getProjectAccessPerProjectLogs: statsHandler(logSrv.showProjectAccessPerProject),
  getCompilerActivityPerProjectLogs: statsHandler(logSrv.showCompilerActivityPerProject),
  getSubmitPerProjectLogs: statsHandler(logSrv.showSubmitPerProject),
  getCompilationPerDayLogs: statsHandler(logSrv.showCompilationPerDayLogs),
  getProjectAccessPerDayLogs: statsHandler(logSrv.showProjectAccessPerDayLogs),
};
