/**
 * The database model for chat lines.
 *
 * @author Janick Michot
 */

module.exports = (sequelize, DataTypes) => {
  const ChatLine = sequelize.define(
    'ChatLine',
    {
      // hint, hintChatbot, helpRequest, helpRequestAnswer, helpChatbot, helpChatbotAnswer, codeReview
      type: DataTypes.STRING,

      // stored per line, so it can be changed in the DB
      title: { type: DataTypes.STRING, allowNull: false },

      // HTML (tips of codeboard.json), Markdown (AI) or plain text (questions, teacher answers)
      message: DataTypes.TEXT('long'),

      // index in Help.tips of codeboard.json, tips only
      tipIndex: DataTypes.INTEGER,
    },
    { indexes: [{ name: 'userProject', fields: ['userId', 'ProjectId'] }] },
  );

  ChatLine.associate = (models) => {
    ChatLine.belongsTo(models.Project, { as: 'project', foreignKey: 'ProjectId', onDelete: 'CASCADE' });
    ChatLine.belongsTo(models.User, { as: 'user', constraints: false });
    ChatLine.belongsTo(models.User, { as: 'author', constraints: false });
    ChatLine.belongsTo(models.ChatLine, { as: 'question', foreignKey: 'questionId', onDelete: 'CASCADE' });
    ChatLine.belongsTo(models.Course, { as: 'course', foreignKey: 'courseId', onDelete: 'SET NULL' });
  };

  return ChatLine;
};
