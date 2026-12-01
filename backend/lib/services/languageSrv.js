/**
 * Service for language specific methods
 *
 * @author Janick Michot
 * @date 04.12.2020
 */

'use strict';

// project languages that are dynamic (interpreted)
const dynamicLanguageProjects = ['Python'];

/**
 * Checks if language is dynamic or not
 * @param language
 * @returns {boolean}
 */
const isDynamicLanguage = (language) => dynamicLanguageProjects.includes(language);

module.exports = {
  isDynamicLanguage,
};
