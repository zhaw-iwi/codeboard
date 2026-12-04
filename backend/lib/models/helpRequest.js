/**
 * Created by hce on 16/12/19.
 *
 * The database model for help requests.
 * It stores all the files that belong to a help request.
 * It stores the user who submitted if the user is known.
 *
 * @author Janick Michot
 */

module.exports = (sequelize, DataTypes) => {
  const HelpRequest = sequelize.define(
    'HelpRequest',
    {
      // status of the help request (open, pending, resolved ...)
      status: DataTypes.STRING,

      // the files of the user's project as a JSON array; 'MEDIUMTEXT' is MySQL specific
      userFilesDump: 'MEDIUMTEXT',

      // the files that were hidden at the time of the help request
      hiddenFilesDump: 'MEDIUMTEXT',
    },
    // Lookups by user (no foreign key index)
    { indexes: [{ name: 'userId', fields: ['userId'] }] },
  );

  HelpRequest.associate = (models) => {
    HelpRequest.belongsTo(models.ChatLine, { as: 'chatLine', foreignKey: 'chatLineId', onDelete: 'SET NULL' });
    HelpRequest.belongsTo(models.Project, { as: 'project', onDelete: 'CASCADE' });
    // no constraints: the user might be anonymous, the LTI session and the course might not exist
    HelpRequest.belongsTo(models.User, { as: 'user', constraints: false });
    HelpRequest.belongsTo(models.LtiSession, { as: 'ltiSession', constraints: false });
    HelpRequest.belongsTo(models.Course, { as: 'course', constraints: false });
  };

  return HelpRequest;
};
