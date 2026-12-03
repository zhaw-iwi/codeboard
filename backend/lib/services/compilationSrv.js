/**
 * Service used to compile a project.
 * Besides compiling, it stores the user's version on compilation errors. This data is used
 * to evaluate and develop improved automatic assistance.
 *
 * @author Janick Michot
 * @date 08.10.2020
 */

'use strict';

const { CompilationError } = require('../models');
const projectSrv = require('./projectSrv.js');
const mantraSrv = require('./mantraSrv.js');
const config = require('../config/config.js');
const { logError } = require('../logger.js');

/**
 * Stores a compilation error with the user files and the hidden files of the project,
 * so the user version is exactly as it was when the student compiled.
 *
 * @param projectId
 * @param userId
 * @param courseId
 * @param filesInDefaultFormat the files of the compilation
 * @param output the output of the compiler
 * @returns {Promise<Model>}
 */
const createCompilationError = async (projectId, userId, courseId, filesInDefaultFormat = [], output) => {
  // non-hidden files (static is ok)
  const userFilesDump = filesInDefaultFormat
    .filter((file) => !file.isFolder && !file.isHidden)
    .map((file) => ({ filename: file.path + '/' + file.filename, content: file.content }));

  // hidden files from the project
  const hiddenFileSet = await projectSrv.getAllHiddenFilesOfProject(projectId, false);
  return CompilationError.create({
    output: JSON.stringify(output),
    userFilesDump: JSON.stringify(userFilesDump),
    hiddenFilesDump: JSON.stringify(hiddenFileSet),
    projectId,
    userId,
    courseId,
  });
};

/**
 * Compiles a project with Mantra. A compilation error of a test (test button, no stream) is stored
 * (config.storeCompilationErrors) and its id added as compilationErrorId; a failed store is only logged.
 * @param data
 * @returns {Promise<Object>} the result of Mantra
 */
const compile = async (data) => {
  const compResult = await mantraSrv.executeCommand(data);
  const isTestCompilationError = compResult.compilationError && data.stream === false;
  if (isTestCompilationError && config.storeCompilationErrors) {
    try {
      const compilationError = await createCompilationError(
        data.projectId,
        data.userId,
        data.courseId,
        data.filesInDefaultFormat,
        compResult.output,
      );
      compResult.compilationErrorId = compilationError.id;
    } catch (err) {
      logError('Error while storing the compilation error', err);
    }
  }
  return compResult;
};

module.exports = {
  compile,
};
