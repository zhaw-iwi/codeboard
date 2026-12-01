/**
 * Created by haches on 7/25/14.
 *
 * The ORM model for templates of projects.
 */

module.exports = (sequelize, DataTypes) => {
  const TemplateProject = sequelize.define('TemplateProject', {
    // the programming language
    language: DataTypes.STRING,
  });

  TemplateProject.associate = (models) => {
    TemplateProject.hasMany(models.TemplateFile, { as: 'fileSet' });
  };

  return TemplateProject;
};
