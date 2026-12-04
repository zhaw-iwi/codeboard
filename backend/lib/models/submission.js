/**
 * Created by hce on 9/8/14.
 *
 * The database model for submissions.
 * It stores all the files that belong to the submission.
 * It stores the user who submitted if the user is known.
 */

module.exports = (sequelize, DataTypes) => {
  const Submission = sequelize.define(
    'Submission',
    {
      // does the project produce test results
      hasResult: DataTypes.BOOLEAN,

      // does the submission have a code review
      hasCodeReview: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },

      // the test result (if any)
      testResult: {
        type: DataTypes.DECIMAL(7, 4), // 7 digits, 4 of them decimals
        defaultValue: -1,
      },

      // number of passed tests
      numTestsPassed: {
        type: DataTypes.INTEGER,
        defaultValue: -1,
      },

      // number of failed tests
      numTestsFailed: {
        type: DataTypes.INTEGER,
        defaultValue: -1,
      },

      // the files of the user's project as a JSON array; 'MEDIUMTEXT' is MySQL specific
      userFilesDump: 'MEDIUMTEXT',

      // the files that were hidden at the time of the submission
      hiddenFilesDump: 'MEDIUMTEXT',
    },
    // Lookups by user (no foreign key index)
    { indexes: [{ name: 'userId', fields: ['userId'] }] },
  );

  Submission.associate = (models) => {
    Submission.belongsTo(models.Project, { as: 'project', onDelete: 'CASCADE' });
    // no constraints: the user might be anonymous, the LTI session and the course might not exist
    Submission.belongsTo(models.User, { as: 'user', constraints: false });
    Submission.belongsTo(models.LtiSession, { as: 'ltiSession', constraints: false });
    Submission.belongsTo(models.Course, { as: 'course', constraints: false });
  };

  return Submission;
};
