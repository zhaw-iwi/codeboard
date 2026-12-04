/**
 * Created by haches on 7/7/14.
 *
 * The ORM model of project.
 */

module.exports = (sequelize, DataTypes) => {
  const parsedJson = (name) =>
    function get() {
      const value = this.getDataValue(name);
      return typeof value === 'string' ? JSON.parse(value) : value;
    };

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

    // IDE actions the project switches off or on for its users, over the course's userDisabledActions
    userDisabledActions: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
      get: parsedJson('userDisabledActions'),
    },
    userEnabledActions: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
      get: parsedJson('userEnabledActions'),
    },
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
