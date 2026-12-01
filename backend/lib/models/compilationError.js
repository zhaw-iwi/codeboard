/**
 * Created by hce on 16/12/19.
 *
 * The database model for compilation errors: the user's files and the output of failed compilations,
 * to analyze and improve the automatic responses on compilation errors.
 *
 * @author Janick Michot
 */

module.exports = (sequelize, DataTypes) => {
  const CompilationError = sequelize.define('CompilationError', {
    // the output of the execution, e.g. of the compilation or the program
    output: 'MEDIUMTEXT',

    // the files of the user's project as a JSON array; 'MEDIUMTEXT' is MySQL specific
    userFilesDump: 'MEDIUMTEXT',

    // the files that were hidden at the time of the compilation
    hiddenFilesDump: 'MEDIUMTEXT',

    // the response of the compilation error message service
    responseMessage: {
      type: DataTypes.TEXT,
      default: '',
    },

    // the user's rating of the response
    rating: {
      type: DataTypes.INTEGER(1),
      validate: {
        min: 0,
        max: 5,
      },
      default: 0,
    },
  });

  CompilationError.associate = (models) => {
    CompilationError.belongsTo(models.Project, { as: 'project', onDelete: 'CASCADE' });
    CompilationError.belongsTo(models.Course, { as: 'course' });
    CompilationError.belongsTo(models.User, { as: 'user' });
  };

  return CompilationError;
};
