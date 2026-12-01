/**
 * Created by Janick Michot on 06.02.2020.
 *
 * The ORM model of course option
 */

module.exports = (sequelize, DataTypes) =>
  sequelize.define('CourseOption', {
    // the name of the option
    option: DataTypes.STRING,

    // the value of the option
    value: DataTypes.STRING,
  });
