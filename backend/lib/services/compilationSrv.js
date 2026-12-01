/**
 * Service used to compile a project.
 * The primary use of this service is to store the users version.
 * on compilation errors. This data is then used in the context of an students work
 * to evaluate and develop improved automatic assistance.
 *
 * @author Janick Michot
 * @date 08.10.2020
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { CompilationError, User, Project, Course } = require('../models');
const projectSrv = require('./projectSrv');
const mantraSrv = require('./mantraSrv');
const bluebird = require('bluebird');
const { postAsync, getAsync } = bluebird.promisifyAll(require('request'));
const config = require('../config/config.js');

/**
 * Saves the input together with the corresponding output to the database.
 * This function is called if a compilation error occurs.
 * We store the hidden files to guarantee the user version is exactly as it was when a student submitted
 *
 * @param userId
 * @param projectId
 * @param courseId
 * @param filesInDefaultFormat
 * @param output
 */
const createCompilationError = async function (projectId, userId, courseId, filesInDefaultFormat = [], output) {
  // get all non-hidden files (static is ok)
  const userFilesDump = filesInDefaultFormat
    .filter((file) => !file.isFolder && !file.isHidden)
    .map((file) => ({ filename: file.path + '/' + file.filename, content: file.content }));

  // the hidden files always come from the project
  const hiddenFileSet = await projectSrv.getAllHiddenFilesOfProject(projectId, false);
  return CompilationError.create({
    output: JSON.stringify(output),
    userFilesDump: JSON.stringify(userFilesDump),
    hiddenFilesDump: JSON.stringify(hiddenFileSet),
    projectId: projectId,
    userId: userId,
    courseId: courseId,
    responseMessage: '',
  });
};

/**
 * This method defines what happens when a compilation error occurs (test-button => action: "compile").
 * At the moment this method is only used for compilations without websocket. So. data.stream = false todo
 * The error is stored (storeCompilationErrors); the IDE asks the AI routes for an explanation.
 *
 * @param aCompilationError
 * @param data
 */
const onCompilationError = async function (aCompilationError, data) {
  if (!aCompilationError.compilationError) return aCompilationError;

  if (config.storeCompilationErrors) {
    try {
      const compilationError = await createCompilationError(
        data.projectId,
        data.userId,
        data.courseId,
        data.filesInDefaultFormat,
        aCompilationError.output,
      );
      aCompilationError.compilationErrorId = compilationError.id;
    } catch (err) {
      console.log('Error while storing the compilation error: ' + err);
    }
  }

  return aCompilationError;
};

/**
 * Updates a compilationErrorRecord in order to set a rating
 * @param compilationErrorId
 * @param rating
 * @returns {*}
 */
const rateCompilationErrorMessage = function (compilationErrorId, rating) {
  if (!config.storeCompilationErrors) return false;
  return CompilationError.update(
    {
      rating: rating,
    },
    {
      where: { id: compilationErrorId },
    },
  );
};

/**
 * Compile project by calling the mantra srv.
 * This function should not change the compile result.
 * Additional functions are or can be implemented here.
 * @param data
 */
const compile = function (data) {
  return mantraSrv.compile(data).then(function (compResult) {
    // this condition is only true for tests (test-button) with compilation errors
    if (compResult.compilationError && data.stream === false) {
      // without the help message, the compilation result is still valid
      return onCompilationError(compResult, data).catch(function (err) {
        console.log(err);
        return compResult;
      });
    }
    return compResult;
  });
};

module.exports = {
  compile,
  rateCompilationErrorMessage,
};
