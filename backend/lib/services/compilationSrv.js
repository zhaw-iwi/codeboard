/**
 * Service used to compile a project.
 *
 * @author Janick Michot
 * @date 08.10.2020
 */

'use strict';

const mantraSrv = require('./mantraSrv.js');

/**
 * Compiles a project with Mantra.
 * @param data
 * @returns {Promise<Object>} the result of Mantra
 */
const compile = (data) => mantraSrv.executeCommand(data);

module.exports = {
  compile,
};
