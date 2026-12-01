/**
 * The database model for chat lines.
 *
 * @author Janick Michot
 */

module.exports = (sequelize, DataTypes) => {
  const ChatLine = sequelize.define('ChatLine', {
    // type of the line, e.g. text, hint
    type: {
      type: DataTypes.STRING,
      defaultValue: 'text',
    },

    // the message, may contain html
    message: DataTypes.TEXT('long'),
  });

  ChatLine.associate = (models) => {
    ChatLine.belongsTo(models.Project, {
      as: 'project',
      foreignKeyConstraint: true,
      foreignKey: 'ProjectId',
      onDelete: 'CASCADE',
    });
    // no constraints: the user might be anonymous
    ChatLine.belongsTo(models.User, { as: 'user', constraints: false });
    ChatLine.belongsTo(models.User, { as: 'author', constraints: false });
    ChatLine.belongsTo(models.HelpRequest, {
      as: 'subject',
      foreignKey: 'subjectId',
      constraints: false,
      defaultValue: -1,
    });
  };

  return ChatLine;
};
