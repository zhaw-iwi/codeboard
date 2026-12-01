/**
 * Created by hce on 03/22/15.
 *
 * Adds the template project of a language to the database if it doesn't exist yet.
 */

const db = require('../models');
const fs = require('fs');
const config = require('./config.js');

// files of db_templates/<language>; isFolder and isHidden default to false
const templates = {
  Java: [
    { filename: 'Root', path: '', uniqueId: 0, parentUId: -1, isFolder: true },
    { filename: 'codeboard.json', path: 'Root', uniqueId: 1, parentUId: 0, isHidden: true },
    { filename: 'Main.java', path: 'Root', uniqueId: 2, parentUId: 0 },
    { filename: 'projectDescription.html', path: 'Root', uniqueId: 3, parentUId: 0, isHidden: true },
  ],
  'Java-JUnit': [
    { filename: 'Root', path: '', uniqueId: 0, parentUId: -1, isFolder: true },
    { filename: 'src', path: 'Root', uniqueId: 1, parentUId: 0, isFolder: true },
    { filename: 'test', path: 'Root', uniqueId: 2, parentUId: 0, isFolder: true },
    { filename: 'test_submission', path: 'Root', uniqueId: 3, parentUId: 0, isFolder: true, isHidden: true },
    { filename: 'codeboard.json', path: 'Root', uniqueId: 4, parentUId: 0, isHidden: true },
    { filename: 'Main.java', path: 'Root/src', uniqueId: 5, parentUId: 1 },
    { filename: 'Finder.java', path: 'Root/src', uniqueId: 6, parentUId: 1 },
    { filename: 'FinderTest.java', path: 'Root/test', uniqueId: 7, parentUId: 2 },
    { filename: 'SubTest.java', path: 'Root/test_submission', uniqueId: 8, parentUId: 3, isHidden: true },
  ],
  Python: [
    { filename: 'Root', path: '', uniqueId: 0, parentUId: -1, isFolder: true },
    { filename: 'codeboard.json', path: 'Root', uniqueId: 1, parentUId: 0, isHidden: true },
    { filename: 'main.py', path: 'Root', uniqueId: 2, parentUId: 0 },
  ],
  'Python-UnitTest': [
    { filename: 'Root', path: '', uniqueId: 0, parentUId: -1, isFolder: true },
    { filename: 'src', path: 'Root', uniqueId: 1, parentUId: 0, isFolder: true },
    { filename: 'test', path: 'Root', uniqueId: 2, parentUId: 0, isFolder: true },
    { filename: 'testSubmission', path: 'Root', uniqueId: 3, parentUId: 0, isFolder: true, isHidden: true },
    { filename: '__init__.py', path: 'Root', uniqueId: 4, parentUId: 0 },
    { filename: 'codeboard.json', path: 'Root', uniqueId: 5, parentUId: 0, isHidden: true },
    { filename: '__init__.py', path: 'Root/src', uniqueId: 6, parentUId: 1 },
    { filename: 'main.py', path: 'Root/src', uniqueId: 7, parentUId: 1 },
    { filename: 'finder.py', path: 'Root/src', uniqueId: 8, parentUId: 1 },
    { filename: '__init__.py', path: 'Root/test', uniqueId: 9, parentUId: 2 },
    { filename: 'finderTest.py', path: 'Root/test', uniqueId: 10, parentUId: 2 },
    { filename: '__init__.py', path: 'Root/testSubmission', uniqueId: 11, parentUId: 3, isHidden: true },
    { filename: 'subTest.py', path: 'Root/testSubmission', uniqueId: 12, parentUId: 3, isHidden: true },
  ],
};

const addTemplate = async (language, files) => {
  const existingTemplate = await db.TemplateProject.findOne({ where: { language } });
  if (existingTemplate !== null) return;

  const templatePrj = await db.TemplateProject.create({ language });
  for (const { isFolder = false, isHidden = false, ...file } of files) {
    const filePath = `${config.dbTemplates}/${language}/${file.path}/${file.filename}`;
    await db.TemplateFile.create({
      ...file,
      isFolder,
      content: isFolder ? '' : fs.readFileSync(filePath, 'utf8'),
      isHidden,
      isStatic: false,
      TemplateProjectId: templatePrj.id,
    });
  }
};

/**
 * Adds the missing template projects.
 * @returns {Promise}
 */
const addAllTemplateProjects = async () => {
  try {
    for (const [language, files] of Object.entries(templates)) {
      await addTemplate(language, files);
    }
  } catch (err) {
    console.log('dbTemplateProjects.js error. Please check validity of template projects.');
    console.log(err);
    throw err;
  }
};

module.exports = {
  addAllTemplateProjects,
};
