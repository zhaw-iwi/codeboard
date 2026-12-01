/**
 * Created by haches on 7/24/14.
 *
 * This service module provides a number of
 * utility functions for projects. Many of
 * them are perform database operations.
 *
 */

'use strict';

const db = require('../models');
const { Op } = require('sequelize');
const Promise = require('bluebird');

/**
 * Returns a promise that resolved to true if the projectId is valid.
 * @param projectId the id for which to check if a project exists
 * @param scope the scope for which to check a resource (project / course)
 * @returns {*|Promise} resolved to true or false
 */
const isValidProjectId = function (projectId) {
  return db.Project.findByPk(projectId).then(function (prj) {
    return prj !== null;
  });
};

/**
 * Returns a promise that resolves to true if the project with the given id is a public project.
 * @param projectId the id of the project to check
 * @returns {*|Promise} resolved to true or false
 */
const isPublicProject = function (projectId) {
  return db.Project.findByPk(projectId).then(function (prj) {
    var result = false;

    if (prj !== null && prj.isPrivate === false) {
      result = true;
    }

    return result;
  });
};

/**
 * Returns a promise that resolves to an array that contains
 * the usernames of the ownerSet of the project.
 * @param projectId the id of the project
 * @returns a promise that resovles to an array of usernames
 */
const getProjectOwners = function (projectId) {
  return db.Project.findOne({
    where: { id: projectId },
    include: [{ model: db.User, as: 'ownerSet', attributes: ['username'] }],
  }).then(function (prj) {
    var result = [];
    var owners = prj.ownerSet;

    for (var i = 0; i < owners.length; i++) {
      result.push(owners[i].username);
    }

    return result;
  });
};

/**
 * Returns a promise that resolves to an array that contains
 * the usernames of the userSet of the project.
 * @param projectId the id of the project
 * @returns a promise that resovles to an array of usernames
 */
const getProjectUsers = function (projectId) {
  return db.Project.findOne({
    where: { id: projectId },
    include: [{ model: db.User, as: 'userSet', attributes: ['username'] }],
  }).then(function (prj) {
    var result = [];

    var users = prj.userSet;
    for (var i = 0; i < users.length; i++) {
      result.push(users[i].username);
    }

    return result;
  });
};

/**
 * @description Returns a promise that resolves to true if given user is owner of given project.
 * @param projectId the id of the project to check
 * @param username the name of the user whom to check for ownership
 * @returns {*|Promise} resolves to true if user is an owner of the project
 */
const isProjectOwner = function (projectId, username) {
  return getProjectOwners(projectId).then(function (ownerArray) {
    var isOwner = ownerArray.some(function (element, index, array) {
      return element === username;
    });

    return isOwner;
  });
};

/**
 * @description Returns a promise that resolves to true if the user with given username is a user of given project.
 * @param projectId the id of the project to check
 * @param username the name of the user whom to check
 * @returns {*|Promise} resolves to true if user is a valid user of the project
 */
const isProjectUser = function (projectId, username) {
  return getProjectUsers(projectId).then(function (userArray) {
    var isUser = userArray.some(function (element, index, array) {
      return element === username;
    });

    return isUser;
  });
};

/**
 * Add new files and associate them with a project.
 * @param fileArray an array of files where each file contains the data necessary for creating an new file
 * @param project the project to update
 * @param transaction the transaction of the save
 * @returns a promise that resolves when all the new files have been created and added the project
 */
const addNewFiles = function (fileArray, project, transaction) {
  return db.File.bulkCreate(
    fileArray.map((data) => ({
      filename: data.filename,
      path: data.path,
      uniqueId: data.uniqueId,
      parentUId: data.parentUId,
      isFolder: data.isFolder,
      content: data.content,
      isHidden: data.isHidden,
      isStatic: data.isStatic,
      ProjectId: project.id,
    })),
    { transaction },
  );
};

/**
 * Updates files that are associated with a project.
 * @param fileArray an array of files where each file contains the data necessary for updateing a file.
 * Each file must have an 'id' property that relates to the database id of the file that should be updated.
 * @param project the project to update
 * @param transaction the transaction of the save
 * @returns a promise that resolves when all the files have been updated
 */
const updateExistingFiles = async function (fileArray, project, transaction) {
  // one after another, a failed query must not leave others running in a rolled back transaction
  for (const data of fileArray) {
    // Only files of this project
    const file = await db.File.findOne({ where: { id: data.id, ProjectId: project.id }, transaction });
    if (!file) continue;

    await file.update(
      {
        filename: data.filename,
        path: data.path,
        uniqueId: data.uniqueId,
        parentUId: data.parentUId,
        isFolder: data.isFolder,
        content: data.content,
        isHidden: data.isHidden,
        isStatic: data.isStatic,
      },
      { transaction },
    );
  }
};

/**
 * Deletes files from a project.
 * @param fileIdsToDelete an array with the ids of the files that should be deleted
 * @param project the project to which the files belong
 * @param transaction the transaction of the save
 * @returns {*|Promise} a promise that resolves once the files are deleted
 */
const removeFilesFromProject = function (fileIdsToDelete, project, transaction) {
  // delete all the files that the user deleted
  return db.File.destroy({ where: { id: fileIdsToDelete }, transaction });
};

/**
 * Gets the project description and sample solution for a project (used for AI prompts).
 * @param projectId the project id for which to retrieve the files
 * @returns {*|Promise}
 */
const getProjectFiles = async function (projectId) {
  const project = await db.Project.findOne({
    where: { id: projectId },
    attributes: ['id'],
    include: [
      {
        model: db.File,
        as: 'fileSet',
        where: { ProjectId: projectId },
        attributes: ['id', 'filename', 'path', 'content', 'isHidden', 'isStatic', 'ProjectId'],
        required: false,
      },
    ],
  });

  if (!project) {
    throw new Error('Project not found');
  }

  const result = {
    description: 'No project description available',
    solution: 'No sample solution available',
    staticFiles: 'No static files available',
  };

  // get project description and sample solution
  if (project.fileSet && project.fileSet.length > 0) {
    project.fileSet.forEach((file) => {
      if (file.filename === 'projectDescription.html') {
        // remove HTML tags
        result.description = file.content.replace(/(<([^>]+)>)/gi, '');
      } else if (file.filename === 'sampleSolution.html') {
        // remove HTML tags
        result.solution = file.content.replace(/(<([^>]+)>)/gi, '');
      }
    });
  }

  // get static files
  const staticFiles = project.fileSet.filter((file) => file.isStatic);
  if (staticFiles.length > 0) {
    staticFiles.forEach((file) => {
      result.staticFiles += file.content + '\n';
    });
  }

  return result;
};

/**
 * Returns a promise that resolves into an array containing all the project's hidden files.
 * @param {number} projectId the id of the project for which to retrieve the files.
 * @param {boolean} includeHiddenFolders if true, hidden folders are included, otherwise only hidden files are returned
 * @returns {*|Promise} a promise
 */
const getAllHiddenFilesOfProject = function (projectId, includeHiddenFolders) {
  // we certainly only want files or folders that are hidden
  var queryConstraint = {
    isHidden: true,
  };

  // depending on the argument, we only return hidden files but not hidden folders
  if (!includeHiddenFolders) {
    queryConstraint.isFolder = false;
  }

  return db.Project.findAll(
    // note: need to use findAll again because of the 'where' in the include; it's a bug in sequelize
    {
      where: { id: projectId },
      include: [{ model: db.File, as: 'fileSet', where: queryConstraint }],
    },
  ).then(function (prj) {
    // prj might have length 0 if the project has no hidden files
    if (prj.length === 0) {
      return [];
    } else {
      return prj[0].fileSet; // return the array that contains the hidden files as elements
    }
  });
};

const getAllStaticFilesOfProject = async function (projectId) {
  const staticFiles = await db.File.findAll({ where: { projectId: projectId, isStatic: 1 } });
  if (!staticFiles) {
    throw new Error('No static files found for the given project.');
  }
  return staticFiles;
};

/**
 * Returns the content of all files the user can change: from the saved version,
 * without one from the project (not the hidden files)
 * @param {string} userId the id of the current logged in user
 * @param {number|null} courseId the id of the course of the saved version, null for none
 * @param {number} projectId the id of the project for which to retrieve the files.
 * @returns {Promise<string>} the content of the changable user files
 */
const getAllChangeableUserFiles = async function (userId, courseId, projectId) {
  const userProject = await db.UserProject.findOne({
    where: { courseId: courseId, projectId: projectId, userId: userId },
    attributes: ['files'],
  });
  const files = userProject
    ? JSON.parse(userProject.files)
    : await db.File.findAll({
        where: { ProjectId: projectId, isHidden: false },
        attributes: ['content', 'isStatic', 'isFolder'],
      });

  return files
    .filter((file) => !file.isStatic && !file.isFolder)
    .map((file) => file.content + '\n')
    .join('');
};

/**
 * Returns the files users cannot change: hidden and static files and the project config.
 * @param projectId
 */
const getProtectedFilesOfProject = function (projectId) {
  return db.File.findAll({
    where: {
      ProjectId: projectId,
      isFolder: false,
      [Op.or]: [{ isHidden: true }, { isStatic: true }, { path: 'Root', filename: 'codeboard.json' }],
    },
  });
};

/**
 * Combines the files sent by a user with the protected project files; the project version always wins.
 * @param protectedFiles files from getProtectedFilesOfProject
 * @param userFiles the files sent by the user, as {filename: 'path/name', content}
 * @return {*} array of files in the form {'filename':'xx', 'content':'yy'}
 */
const getCombinedFiles = function (protectedFiles, userFiles) {
  const projectFiles = protectedFiles
    .filter((file) => !file.isFolder)
    .map((file) => ({ filename: file.path + '/' + file.filename, content: file.content }));

  // Users never provide the config, even if the project has none
  const protectedNames = new Set(['Root/codeboard.json', ...projectFiles.map((file) => file.filename)]);

  return (userFiles ?? []).filter((file) => !protectedNames.has(file.filename)).concat(projectFiles);
};

/**
 * Given an input string, the function checks if the string has
 * test-result pattern like '<!--@test=0;0;0;-->' and returns the
 * a new string that has the input without the pattern in front.
 * @param input some string, typcially generated by running a user program
 */
const removeTestResult = function (input) {
  var _result = input;

  // first we check for the result-string at the end

  // pattern to search for a result string at the end of the input
  var _endPattern = /<!--@test=\d*(\.\d+)?;\d*(\.\d+)?;\d*(\.\d+)?;?-->\n*$/;
  // check for a match
  var _endMatch = input.match(_endPattern); // will be null if not match is found

  if (_endMatch !== null) {
    // found a result string; get the length and remove it from the result
    _result = _result.slice(0, -_endMatch[0].length);
  }

  // next we check for the result-string at the beginning

  // the pattern to check in the beginning
  var _beginPattern = /^<!--@test=\d*(\.\d+)?;\d*(\.\d+)?;\d*(\.\d+)?;?-->/;
  // check for a match
  var _beginMatch = input.match(_beginPattern);

  if (_beginMatch !== null) {
    // found a result string at the beginning of the input
    _result = _result.slice(_beginMatch[0].length);
  }

  return _result;
};

/**
 * Extracts the results 0,0,0 from a string that start with with the pattern '<!--@test=0;0;0;-->'
 * @param input the string that from which to extract the results
 * @return {*} an array that contains the results or an empty array if the pattern can't be found
 */
const extractTestResult = function (input) {
  /** Helper function to extract the grades from a result string */
  var getResultArray = function (resultString) {
    // remove the prefix part (<!--@test=) and the postfix part (-->)
    var _resultString = resultString.substring(10, resultString.length - 3);
    // return the array with the individual grades
    return _resultString.split(';');
  };

  // pattern to search for a result string at the end of the input
  var _endPattern = /<!--@test=\d*(\.\d+)?;\d*(\.\d+)?;\d*(\.\d+)?;?-->(\r\n|\n)*$/;
  // check for a match
  var _endMatch = input.match(_endPattern); // will be null if not match is found

  if (_endMatch !== null) {
    // found a result string, extract the grade and test results and return as array
    return getResultArray(_endMatch[0]);
  } else {
    // there was no result string at the end; for legacy reasons we now check at the beginning of input string
    // NOTE: this 'else' part could be deleted if all projects have the result string at the end

    // the pattern to check in the beginning
    var _beginPattern = /^<!--@test=\d*(\.\d+)?;\d*(\.\d+)?;\d*(\.\d+)?;?-->/;
    // check for a match
    var _beginMatch = input.match(_beginPattern);

    if (_beginMatch !== null) {
      // found a result string at the beginning of the input
      return getResultArray(_beginMatch[0]);
    }
  }

  // found no matches for a result string, thus return an empty array
  return [];
};

/**
 * Given a full description the function returnes a shortened version.
 * @param fullProjectDescription the full description string (if null, the function returns an empty string).
 * @param shortLength the length of the shortened version
 * @return {String} the shortened description
 */
const getShortProjectDescription = function (fullProjectDescription, shortLength) {
  // if the description we got is null, we return an empty string; otherwise
  // we might return the full description, especially if it's shorter than 'shortLength'
  var result = fullProjectDescription === null ? '' : fullProjectDescription;

  // if the project has a description, we might have to modify it to be short enough
  if (fullProjectDescription !== null && fullProjectDescription.length > shortLength) {
    // the description is too long so we first cut it down to 250 characters
    result = fullProjectDescription.substring(0, shortLength - 1);
    // next, we try to find the last space character
    var lastSpace = result.lastIndexOf(' ');
    // now we shorten the string until that character so we don't have dangling words
    result = result.substring(0, lastSpace) + ' ...';
  }

  return result;
};

/**
 * Returns a submission if the requested user has successfully submitted his code.
 * @param prjId the id of the project
 * @param usrId the id of the requested user
 * @param crsId the id of the course
 * @return {String} the shortened description
 */
const checkSubmission = async function (prjId, usrId, crsId) {
  const hasSubmission = await db.Submission.findOne({
    where: { projectId: prjId, userId: usrId, testResult: 1, courseId: crsId },
  });

  return hasSubmission;
};

/**
 *
 * @param _fileArray
 * @return {{fileSet: *, lastUId: number}}
 */
const recalculateUniqueIds = function (_fileArray) {
  var fileArray = _fileArray;

  var pathToIdMap = {};

  var uniqueId = 1;

  pathToIdMap[''] = -1;
  pathToIdMap['Root'] = 0;

  // first, we need to sort the fileArray by the number of occurrences of '/' in the path
  // any sub-folder must have a higher uniqueId than it's parent-folder; that's an assumption by the ProjectFactory
  fileArray.sort(function compare(a, b) {
    var countA = (a.path.match(/\//g) || []).length;
    var countB = (b.path.match(/\//g) || []).length;

    if (countA < countB)
      //a is less than b by some ordering criterion
      return -1;
    if (countA > countB)
      //a is greater than b by the ordering criterion)
      return 1;
    // a must be equal to b
    return 0;
  });

  for (var i = 0; i < fileArray.length; i++) {
    if (fileArray[i].isFolder && fileArray[i].path.length > 0) {
      // give the folder a uniqueId
      fileArray[i].uniqueId = uniqueId;

      // how the path of the folder maps to the uniqueId
      pathToIdMap[fileArray[i].path + '/' + fileArray[i].filename] = uniqueId;

      // increase the uniqueId
      uniqueId++;
    }
  }

  // at this point, all folders have a uniqueId and we can look it up based on the path

  for (var i = 0; i < fileArray.length; i++) {
    if (!fileArray[i].isFolder) {
      // we're looking at a file; need to give it a uniqueId
      fileArray[i].uniqueId = uniqueId;

      // increase the uniqueId
      uniqueId++;
    }

    if (fileArray[i].uniqueId !== 0) {
      // don't set the parentUId for the root folder (root folder has no empty path and parentUId of -1)
      fileArray[i].parentUId = pathToIdMap[fileArray[i].path];
    }
  }

  return { fileSet: fileArray, lastUId: uniqueId };
};

// export the service functions
/**
 * Returns the parsed Root/codeboard.json of a project, {} if it's missing or invalid.
 * @param projectId
 */
const getProjectConfig = async function (projectId) {
  const configFile = await db.File.findOne({
    where: { ProjectId: projectId, path: 'Root', filename: 'codeboard.json', isFolder: false },
    attributes: ['content'],
  });
  try {
    return JSON.parse(configFile?.content) ?? {};
  } catch {
    return {};
  }
};

const isConfigFile = (file) => file.path === 'Root' && file.filename === 'codeboard.json' && !file.isFolder;

/**
 * codeboard.json for users: the tests without their checks (they run with the checks of the project)
 * and the tips only by name (the server sends them one by one)
 * @param content the content of codeboard.json
 * @returns {string}
 */
const filterConfigForUsers = function (content) {
  let config;
  try {
    config = JSON.parse(content);
  } catch {
    return '{}';
  }
  if (config?.Testing?.ioTests) {
    config.Testing.ioTests = [].concat(config.Testing.ioTests).map((test) => ({ ...test, tests: undefined }));
  }
  if (config?.Help?.tips) {
    config.Help.tips = [].concat(config.Help.tips).map((tip) => ({ name: tip.name }));
  }
  return JSON.stringify(config, null, 2);
};

/**
 * Like the IDE: an action is hidden from users if the course option userDisabledActions or codeboard.json
 * userDisabledActions contains it, unless codeboard.json userEnabledActions does.
 * Without a course, the options of all courses of the project apply, so leaving out the course can't skip them.
 * @param projectId
 * @param config the parsed codeboard.json (getProjectConfig)
 * @param courseId the course of the request (checked by the caller) or null
 * @param action
 */
const isActionHidden = async function (projectId, config, courseId, action) {
  let courseIds = [courseId];
  if (courseId === null) {
    const project = await db.Project.findByPk(projectId, {
      attributes: ['id'],
      include: [{ model: db.Course, as: 'courseSet', attributes: ['id'], through: { attributes: [] } }],
    });
    courseIds = project?.courseSet.map((course) => course.id) ?? [];
  }

  const courseOptions = courseIds.length
    ? await db.CourseOption.findAll({ where: { courseId: courseIds, option: 'userDisabledActions' } })
    : [];
  const disabled = [
    ...courseOptions.flatMap((courseOption) => courseOption.value?.split('|') ?? []),
    ...[].concat(config.userDisabledActions ?? []),
  ];
  return disabled.includes(action) && ![].concat(config.userEnabledActions ?? []).includes(action);
};

module.exports = {
  getProjectConfig,
  isConfigFile,
  filterConfigForUsers,
  isActionHidden,
  isValidProjectId,
  isPublicProject,
  getProjectOwners,
  getProjectUsers,
  isProjectOwner,
  isProjectUser,
  addNewFiles,
  updateExistingFiles,
  removeFilesFromProject,
  getProjectFiles,
  getAllHiddenFilesOfProject,
  getAllStaticFilesOfProject,
  getAllChangeableUserFiles,
  removeTestResult,
  extractTestResult,
  getProtectedFilesOfProject,
  getCombinedFiles,
  getShortProjectDescription,
  checkSubmission,
  recalculateUniqueIds,
};
