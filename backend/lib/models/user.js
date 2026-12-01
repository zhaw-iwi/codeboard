/**
 * Created by haches on 7/7/14.
 *
 * The ORM model of a user.
 */

const { Op } = require('sequelize');
const util = require('../util.js');

module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define(
    'User',
    {
      username: {
        type: DataTypes.STRING,
        unique: true,
      },
      role: {
        type: DataTypes.STRING,
        defaultValue: 'user', // "user", "admin", "ltiUser", "bot"
      },
      email: {
        type: DataTypes.STRING,
      },
      emailPublic: DataTypes.STRING,
      name: DataTypes.STRING,
      password: {
        type: DataTypes.STRING(2048),
        // stores a salted hash; no Sequelize validation with a custom setter, requests validate the length
        set(aPassword) {
          this.salt = util.getSalt();
          this.setDataValue('password', util.getEncryptedPassword(aPassword, this.salt));
        },
      },
      salt: DataTypes.STRING(1024),
      url: DataTypes.STRING,
      location: DataTypes.STRING,
      institution: DataTypes.STRING,
    },
    {
      scopes: {
        ltiUser: {
          where: {
            role: 'ltiUser',
          },
        },
        nonLtiUser: {
          where: {
            role: { [Op.not]: 'ltiUser' },
          },
        },
      },
    },
  );

  User.associate = (models) => {
    User.belongsToMany(models.Project, { as: 'ownerSet', through: 'ProjectsOwners' });
    User.belongsToMany(models.Project, { as: 'userSet', through: 'ProjectsUsers' });
    User.belongsToMany(models.Course, { as: 'courseOwnerSet', through: 'CourseOwners' });
    User.belongsToMany(models.Course, { as: 'courseUserSet', through: 'CourseUsers' });
    User.hasMany(models.Image, { as: 'imgSet' });
    User.hasMany(models.AIUsage, { as: 'AIUsageSet', foreignKey: 'userId' });
    User.hasOne(models.APIRequestLimit, { foreignKey: 'userId' });
  };

  return User;
};
