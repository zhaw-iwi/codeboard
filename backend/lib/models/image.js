/**
 * Created by samutru.
 *
 * The ORM model for an image.
 */

module.exports = (sequelize, DataTypes) => {
  const Image = sequelize.define('Image', {
    imgName: DataTypes.STRING,
    path: DataTypes.STRING,
  });

  Image.associate = (models) => {
    Image.belongsTo(models.User, {
      onDelete: 'CASCADE',
    });
  };

  return Image;
};
