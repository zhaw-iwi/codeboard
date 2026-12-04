/**
 * Created by haches on 7/24/14.
 *
 * This service module provides a number of
 * utility functions for projects. Many of
 * them perform database operations.
 *
 */

'use strict';

const db = require('../models');
const { Op } = require('sequelize');

// test result string at the beginning, e.g. '<!--@test=0;0;0;-->'
const beginResultPattern = /^<!--@test=\d*(\.\d+)?;\d*(\.\d+)?;\d*(\.\d+)?;?-->/;

/**
 * Returns true if a project with the given id exists.
 * @param projectId
 * @returns {Promise<boolean>}
 */
const isValidProjectId = async (projectId) => {
  const prj = await db.Project.findByPk(projectId);
  return prj !== null;
};

/**
 * Returns true if the project with the given id is a public project.
 * @param projectId
 * @returns {Promise<boolean>}
 */
const isPublicProject = async (projectId) => {
  const prj = await db.Project.findByPk(projectId);
  return prj !== null && prj.isPrivate === false;
};

/**
 * Returns the usernames of the owners of a project, [] if the project doesn't exist.
 * @param projectId
 * @returns {Promise<string[]>}
 */
const getProjectOwners = async (projectId) => {
  const prj = await db.Project.findOne({
    where: { id: projectId },
    include: [{ model: db.User, as: 'ownerSet', attributes: ['username'] }],
  });
  return prj ? prj.ownerSet.map((owner) => owner.username) : [];
};

/**
 * Returns the usernames of the users of a project, [] if the project doesn't exist.
 * @param projectId
 * @returns {Promise<string[]>}
 */
const getProjectUsers = async (projectId) => {
  const prj = await db.Project.findOne({
    where: { id: projectId },
    include: [{ model: db.User, as: 'userSet', attributes: ['username'] }],
  });
  return prj ? prj.userSet.map((user) => user.username) : [];
};

/**
 * Returns true if the given user is an owner of the given project.
 * @param projectId
 * @param username
 * @returns {Promise<boolean>}
 */
const isProjectOwner = async (projectId, username) => {
  const owners = await getProjectOwners(projectId);
  return owners.includes(username);
};

/**
 * Returns true if the given user is a user of the given project.
 * @param projectId
 * @param username
 * @returns {Promise<boolean>}
 */
const isProjectUser = async (projectId, username) => {
  const users = await getProjectUsers(projectId);
  return users.includes(username);
};

/**
 * Adds new files to a project.
 * @param fileArray the files to create
 * @param project the project to update
 * @param transaction the transaction of the save
 * @returns {Promise<Model[]>}
 */
const addNewFiles = async (fileArray, project, transaction) =>
  db.File.bulkCreate(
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

/**
 * Updates files of a project; files of other projects are skipped.
 * @param fileArray the files to update, each with the database 'id' of the file
 * @param project the project to update
 * @param transaction the transaction of the save
 * @returns {Promise<void>}
 */
const updateExistingFiles = async (fileArray, project, transaction) => {
  // one after another in the transaction
  for (const data of fileArray) {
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
 * Deletes files of a project; files of other projects are skipped.
 * @param fileIdsToDelete the ids of the files to delete
 * @param project the project to which the files belong
 * @param transaction the transaction of the save
 * @returns {Promise<number>} the number of deleted files
 */
const removeFilesFromProject = async (fileIdsToDelete, project, transaction) =>
  db.File.destroy({ where: { id: fileIdsToDelete, ProjectId: project.id }, transaction });

/**
 * Text of an HTML file without the tags
 * @param content
 */
const stripHtml = (content) => (content ?? '').replace(/(<([^>]+)>)/gi, '');

/**
 * Files as one text for AI prompts, each under its path
 * @param files with path, filename and content
 * @returns {string}
 */
const filesAsPromptText = (files) =>
  files.map((file) => `--- ${file.path}/${file.filename} ---\n${file.content ?? ''}`).join('\n\n');

/**
 * The files a user can change (not static, no folders, not codeboard.json) as one text for AI prompts
 * @param files of a saved version, a submission or the project
 * @returns {string}
 */
const changeableFilesAsText = (files) =>
  filesAsPromptText(files.filter((file) => !file.isStatic && !file.isFolder && !isConfigFile(file)));

/**
 * Returns the language (without the test framework), the project description, the sample solution and the static
 * files of a project for AI prompts, each with a default text if there's none.
 * @param projectId
 * @returns {Promise<{language: string, description: string, solution: string, staticFiles: string}>}
 */
const getProjectFiles = async (projectId) => {
  const project = await db.Project.findOne({
    where: { id: projectId },
    attributes: ['id', 'language'],
    include: [
      {
        model: db.File,
        as: 'fileSet',
        attributes: ['id', 'filename', 'path', 'content', 'isFolder', 'isHidden', 'isStatic', 'ProjectId'],
        required: false,
      },
    ],
  });

  if (!project) {
    throw new Error('Project not found');
  }

  let description = '';
  let solution = '';
  for (const file of project.fileSet) {
    if (file.filename === 'projectDescription.html') {
      description = stripHtml(file.content);
    } else if (file.filename === 'sampleSolution.html') {
      solution = stripHtml(file.content);
    }
  }
  const staticFiles = filesAsPromptText(project.fileSet.filter((file) => file.isStatic && !file.isFolder));

  return {
    language: project.language.split('-')[0],
    description: description.trim() ? description : 'No project description available',
    solution: solution.trim() ? solution : 'No sample solution available',
    staticFiles: staticFiles.trim() ? staticFiles : 'No static files available',
  };
};

/**
 * Returns the hidden files of a project.
 * @param {number} projectId
 * @param {boolean} includeHiddenFolders if true, hidden folders are included, otherwise only hidden files are returned
 * @returns {Promise<Model[]>}
 */
const getAllHiddenFilesOfProject = async (projectId, includeHiddenFolders) => {
  const where = { ProjectId: projectId, isHidden: true };
  if (!includeHiddenFolders) {
    where.isFolder = false;
  }
  return db.File.findAll({ where });
};

/**
 * Returns the files the user can change as one text for AI prompts (changeableFilesAsText):
 * from the saved version, or the visible files of the project if there's none
 * @param {number} userId the id of the current logged in user
 * @param {number|null} courseId the id of the course of the saved version, null for none
 * @param {number} projectId the id of the project for which to retrieve the files.
 * @returns {Promise<string>}
 */
const getAllChangeableUserFiles = async (userId, courseId, projectId) => {
  const userProject = await db.UserProject.findOne({
    where: { courseId, projectId, userId },
    attributes: ['files'],
  });
  const files = userProject
    ? JSON.parse(userProject.files)
    : await db.File.findAll({
        where: { ProjectId: projectId, isHidden: false },
        attributes: ['filename', 'path', 'content', 'isStatic', 'isFolder'],
      });
  return changeableFilesAsText(files);
};

/**
 * Returns the files users cannot change: hidden and static files and the project config.
 * @param projectId
 * @returns {Promise<Model[]>}
 */
const getProtectedFilesOfProject = async (projectId) =>
  db.File.findAll({
    where: {
      ProjectId: projectId,
      isFolder: false,
      [Op.or]: [{ isHidden: true }, { isStatic: true }, { path: 'Root', filename: 'codeboard.json' }],
    },
  });

/**
 * Combines the files sent by a user with the protected project files; the project version always wins.
 * @param protectedFiles files from getProtectedFilesOfProject
 * @param userFiles the files sent by the user, as {filename: 'path/name', content}
 * @returns {Object[]} files in the form {filename: 'path/name', content}
 */
const getCombinedFiles = (protectedFiles, userFiles) => {
  const projectFiles = protectedFiles
    .filter((file) => !file.isFolder)
    .map((file) => ({ filename: file.path + '/' + file.filename, content: file.content }));

  // users never provide the config, even if the project has none
  const protectedNames = new Set(['Root/codeboard.json', ...projectFiles.map((file) => file.filename)]);

  return (userFiles ?? []).filter((file) => !protectedNames.has(file.filename)).concat(projectFiles);
};

/**
 * Returns the input without the test result string ('<!--@test=0;0;0;-->') at its end and its beginning.
 * @param input some string, typically generated by running a user program
 * @returns {string}
 */
const removeTestResult = (input) => {
  let result = input;

  const endMatch = input.match(/<!--@test=\d*(\.\d+)?;\d*(\.\d+)?;\d*(\.\d+)?;?-->\n*$/);
  if (endMatch !== null) {
    result = result.slice(0, -endMatch[0].length);
  }

  const beginMatch = input.match(beginResultPattern);
  if (beginMatch !== null) {
    result = result.slice(beginMatch[0].length);
  }

  return result;
};

/**
 * Extracts the results ['0', '0', '0'] of the test result string '<!--@test=0;0;0;-->' at the end of the input,
 * or else at its beginning (legacy).
 * @param input
 * @returns {string[]} the results, [] if there's no test result string
 */
const extractTestResult = (input) => {
  // without the prefix '<!--@test=' and the postfix '-->'
  const getResultArray = (resultString) => resultString.substring(10, resultString.length - 3).split(';');

  const endMatch = input.match(/<!--@test=\d*(\.\d+)?;\d*(\.\d+)?;\d*(\.\d+)?;?-->(\r\n|\n)*$/);
  if (endMatch !== null) {
    return getResultArray(endMatch[0]);
  }

  const beginMatch = input.match(beginResultPattern);
  if (beginMatch !== null) {
    return getResultArray(beginMatch[0]);
  }

  return [];
};

/**
 * Returns a submission of the user for the project in the course that passed all tests, null if there's none.
 * @param prjId the id of the project
 * @param usrId the id of the user
 * @param crsId the id of the course
 * @returns {Promise<Model|null>}
 */
const checkSubmission = async (prjId, usrId, crsId) =>
  db.Submission.findOne({
    where: { projectId: prjId, userId: usrId, testResult: 1, courseId: crsId },
  });

/**
 * Gives the files new uniqueIds and parentUIds: folders first (by depth), then the files.
 * Sorts the given array.
 * @param fileArray files with path, filename and isFolder; the root folder has the uniqueId 0
 * @returns {{fileSet: Object[], lastUId: number}}
 */
const recalculateUniqueIds = (fileArray) => {
  const pathToIdMap = { '': -1, Root: 0 };
  let uniqueId = 1;

  // sub-folders after their parent folder (ProjectFactory)
  const depth = (file) => (file.path.match(/\//g) || []).length;
  fileArray.sort((a, b) => depth(a) - depth(b));

  for (const file of fileArray) {
    if (file.isFolder && file.path.length > 0) {
      file.uniqueId = uniqueId;
      pathToIdMap[file.path + '/' + file.filename] = uniqueId;
      uniqueId++;
    }
  }

  for (const file of fileArray) {
    if (!file.isFolder) {
      file.uniqueId = uniqueId;
      uniqueId++;
    }

    // not for the root folder
    if (file.uniqueId !== 0) {
      file.parentUId = pathToIdMap[file.path];
    }
  }

  return { fileSet: fileArray, lastUId: uniqueId };
};

/**
 * Returns the parsed Root/codeboard.json of a project, {} if it's missing or invalid.
 * @param projectId
 */
const getProjectConfig = async (projectId) => {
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

/**
 * True for the project config Root/codeboard.json
 * @param file
 */
const isConfigFile = (file) => file.path === 'Root' && file.filename === 'codeboard.json' && !file.isFolder;

/**
 * codeboard.json for users: the tests without their checks (they run with the checks of the project)
 * and the tips only by name (the server sends them one by one)
 * @param content the content of codeboard.json
 * @returns {string}
 */
const filterConfigForUsers = (content) => {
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
 * True for a list of IDE action names (userDisabledActions, userEnabledActions)
 * @param value
 */
const isActionList = (value) => Array.isArray(value) && value.every((action) => typeof action === 'string');

/**
 * Like the IDE: an action is hidden from users if the course's or the project's userDisabledActions
 * contains it, unless the project's userEnabledActions does.
 * @param projectId
 * @param courseId the course of the request (checked by the caller) or null
 * @param action
 */
const isActionHidden = async (projectId, courseId, action) => {
  const [project, course] = await Promise.all([
    db.Project.findByPk(projectId, { attributes: ['userDisabledActions', 'userEnabledActions'] }),
    courseId ? db.Course.findByPk(courseId, { attributes: ['userDisabledActions'] }) : null,
  ]);
  const disabled = [...(course?.userDisabledActions ?? []), ...(project?.userDisabledActions ?? [])];
  const isEnabled = (project?.userEnabledActions ?? []).includes(action);
  return disabled.includes(action) && !isEnabled;
};

module.exports = {
  getProjectConfig,
  isConfigFile,
  filterConfigForUsers,
  isActionList,
  isActionHidden,
  isValidProjectId,
  isPublicProject,
  isProjectOwner,
  isProjectUser,
  addNewFiles,
  updateExistingFiles,
  removeFilesFromProject,
  getProjectFiles,
  getAllHiddenFilesOfProject,
  changeableFilesAsText,
  getAllChangeableUserFiles,
  removeTestResult,
  extractTestResult,
  getProtectedFilesOfProject,
  getCombinedFiles,
  checkSubmission,
  recalculateUniqueIds,
};
