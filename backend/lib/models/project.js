/**
 * Created by haches on 7/7/14.
 *
 * The ORM model of project.
 */

module.exports = (sequelize, DataTypes) => {
  const Project = sequelize.define('Project', {
    // the name of the project
    projectname: DataTypes.STRING,

    // the programming language of the project
    language: DataTypes.STRING,

    // the description of the project
    description: DataTypes.TEXT,

    // the last id used in the project (for managing files)
    lastUId: DataTypes.INTEGER,

    // is the project a private project
    isPrivate: { type: DataTypes.BOOLEAN, defaultValue: false },

    // does the project allow users to submit their solutions, e.g. through a submit-button
    isSubmissionAllowed: { type: DataTypes.BOOLEAN, defaultValue: false },

    // is the access to the project via LTI allowed
    isLtiAllowed: { type: DataTypes.BOOLEAN, defaultValue: false },

    // the lti key
    ltiKey: { type: DataTypes.STRING, defaultValue: '' },

    // the lti secret
    ltiSecret: { type: DataTypes.STRING, defaultValue: '' },
  });

  Project.associate = (models) => {
    // users and owners
    Project.belongsToMany(models.User, { as: 'ownerSet', through: 'ProjectsOwners' });
    Project.belongsToMany(models.User, { as: 'userSet', through: 'ProjectsUsers' });

    // courseSet and fileSet
    Project.belongsToMany(models.Course, { as: 'courseSet', through: 'CourseProjects' });
    Project.hasMany(models.File, { as: 'fileSet' });

    // single task files
    Project.hasOne(models.File, { as: 'configFile', foreignKey: 'ProjectId' });
    Project.hasOne(models.File, { as: 'projectDescription', foreignKey: 'ProjectId' });
    Project.hasOne(models.File, { as: 'sampleSolution', foreignKey: 'ProjectId' });

    // chat
    Project.hasMany(models.ChatLine, { as: 'chatLineSet', foreignKey: 'ProjectId' });

    // ai usage
    Project.hasMany(models.AIUsage, { as: 'AIUsagePrj', foreignKey: 'projectId' });
  };

  return Project;
};
