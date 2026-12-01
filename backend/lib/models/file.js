/**
 * Created by haches on 7/7/14.
 *
 * The ORM model for a file.
 */

module.exports = (sequelize, DataTypes) => {
  const File = sequelize.define('File', {
    filename: DataTypes.STRING,
    path: DataTypes.STRING,
    uniqueId: DataTypes.INTEGER,
    parentUId: DataTypes.INTEGER,
    isFolder: DataTypes.BOOLEAN,
    content: { type: 'MEDIUMTEXT' },
    isHidden: { type: DataTypes.BOOLEAN, defaultValue: false },
    isStatic: { type: DataTypes.BOOLEAN, defaultValue: false },
  });

  File.associate = (models) => {
    File.belongsTo(models.Project, { foreignKeyConstraint: true, onDelete: 'CASCADE' });
  };

  return File;
};
