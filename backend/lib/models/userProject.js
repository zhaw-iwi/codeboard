/**
 * Created by hce on 1/19/15.
 *
 * The data model for projects as they are saved for 'users' but not 'owners'
 * of a project.
 *
 * At this stage, a userProject contains information to identify user and
 * project (via their id's) and a text field that contains a JSON array which
 * has all the details about the files of the user (e.g. filename, file content).
 */

module.exports = (sequelize, DataTypes) => {
  const UserProject = sequelize.define('UserProject', {
    lastUId: DataTypes.INTEGER,

    // 'MEDIUMTEXT' is MySQL specific
    files: 'MEDIUMTEXT',

    // true if the last version was stored by an owner and not the user herself
    isLastStoredByOwner: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
  });

  UserProject.associate = (models) => {
    UserProject.belongsTo(models.Project, { as: 'project', onDelete: 'CASCADE' });
    UserProject.belongsTo(models.User, { as: 'user', onDelete: 'CASCADE' });
    // courseId is NULL without a course; foreignKeyConstraint still creates the foreign key to Courses
    UserProject.belongsTo(models.Course, { as: 'course', foreignKeyConstraint: true, constraints: false });
  };

  return UserProject;
};
