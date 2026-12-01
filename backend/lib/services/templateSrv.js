/**
 * Created by haches on 7/25/14.
 *
 * This service provides functionality that is
 * needed to creating a new template project.
 */

'use strict';

const db = require('../models');

/**
 * Creates the files of a new project from the template of its language (e.g. Java), all or none.
 * The caller adds them to the project.
 * @param language the programming language of the project
 * @returns {Promise<Model[]>} the created files
 */
const createProjectFromTemplate = async (language) => {
  const templatePrj = await db.TemplateProject.findOne({
    where: { language },
    include: [{ model: db.TemplateFile, as: 'fileSet' }],
  });
  if (!templatePrj) {
    throw new Error('No template for the language ' + language);
  }

  return db.sequelize.transaction(async (transaction) => {
    const files = [];
    // one after another in the transaction
    for (const file of templatePrj.fileSet) {
      const newFile = await db.File.create(
        {
          filename: file.filename,
          path: file.path,
          uniqueId: file.uniqueId,
          parentUId: file.parentUId,
          isFolder: file.isFolder,
          content: file.content,
          isHidden: file.isHidden,
          isStatic: file.isStatic,
        },
        { transaction },
      );
      files.push(newFile);
    }
    return files;
  });
};

module.exports = {
  createProjectFromTemplate,
};
