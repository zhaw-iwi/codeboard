/**
 * Created by Janick Michot on 06.02.2020.
 *
 * The ORM model of course
 */

module.exports = (sequelize, DataTypes) => {
  const Course = sequelize.define('Course', {
    // the name of the course
    coursename: DataTypes.STRING,

    // the description of the course
    description: DataTypes.TEXT,

    // the Moodle identification of the course
    contextId: {
      type: DataTypes.STRING,
      unique: true,
    },

    // IDE actions hidden from the course users
    userDisabledActions: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
      get() {
        const value = this.getDataValue('userDisabledActions');
        return typeof value === 'string' ? JSON.parse(value) : value;
      },
    },

    ltiKey: { type: DataTypes.STRING, allowNull: false, defaultValue: '' },
    ltiSecret: { type: DataTypes.STRING, allowNull: false, defaultValue: '' },
  });

  Course.associate = (models) => {
    Course.belongsToMany(models.User, { as: 'courseOwnerSet', through: 'CourseOwners' });
    Course.belongsToMany(models.User, { as: 'courseUserSet', through: 'CourseUsers' });
    Course.belongsToMany(models.Project, { as: 'projectSet', through: 'CourseProjects' });

    Course.hasMany(models.HelpRequest, { as: 'helpRequestSet', foreignKey: 'courseId' });
    Course.hasMany(models.Submission, { as: 'submissionSet', foreignKey: 'courseId' });
    Course.hasMany(models.UserProject, { as: 'userProjectSet', foreignKey: 'courseId', constraints: false });

    Course.hasMany(models.AIUsage, { as: 'AIUsageCrs', foreignKey: 'courseId' });
  };

  return Course;
};
