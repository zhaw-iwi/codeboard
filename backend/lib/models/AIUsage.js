/**
 * Created by Samuel Truniger.
 *
 * The ORM model of the ai usage data
 */

module.exports = (sequelize, DataTypes) => {
  const AIUsage = sequelize.define('AIUsage', {
    promptTokens: DataTypes.INTEGER,
    completionTokens: DataTypes.INTEGER,
    totalTokens: DataTypes.INTEGER,
    tool: DataTypes.STRING,
  });

  AIUsage.associate = (models) => {
    AIUsage.belongsTo(models.User, { foreignKey: 'userId' });
    AIUsage.belongsTo(models.Course, { foreignKey: 'courseId' });
    AIUsage.belongsTo(models.Project, { foreignKey: 'projectId' });
  };

  return AIUsage;
};
