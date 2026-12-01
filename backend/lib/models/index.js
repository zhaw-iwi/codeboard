/**
 * Author: haches
 *
 * The DB connection and all models of this folder, accessible as db.ModelName
 */

const fs = require('fs');
const path = require('path');
const Sequelize = require('sequelize');
const config = require('../config/config.js');

const sequelize = new Sequelize(config.db.database, config.db.username, config.db.password, {
  host: config.db.host,
  port: config.db.port,
  logging: config.env === 'development' ? console.log : false,
  dialect: 'mysql',
});
const db = {};

fs.readdirSync(__dirname)
  .filter((file) => !file.startsWith('.') && file.endsWith('.js') && file !== 'index.js')
  .forEach((file) => {
    const model = require(path.join(__dirname, file))(sequelize, Sequelize.DataTypes);
    db[model.name] = model;
  });

Object.values(db).forEach((model) => model.associate?.(db));

module.exports = { sequelize, Sequelize, ...db };
