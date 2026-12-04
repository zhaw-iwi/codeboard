/**
 * Created by Samuel Truniger.
 *
 * The ORM model of the ai api request limits
 */

module.exports = (sequelize, DataTypes) => {
  const APIRequestLimit = sequelize.define(
    'APIRequestLimit',
    {
      availableRequests: DataTypes.INTEGER,
      weekNumber: DataTypes.INTEGER,
    },
    { indexes: [{ name: 'userId_unique', unique: true, fields: ['userId'] }] },
  );

  APIRequestLimit.associate = (models) => {
    APIRequestLimit.belongsTo(models.User, { foreignKey: 'userId' });
  };

  return APIRequestLimit;
};
