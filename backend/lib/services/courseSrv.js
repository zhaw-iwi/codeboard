/**
 * Created by mict on 10/28/20.
 *
 * This service module provides a number of utility functions for courses. Many of
 * them perform database operations.
 */

'use strict';

const { Course, User, Project } = require('../models');

/**
 * Returns the owners of a course as users {id, username}, [] if the course doesn't exist.
 * @param courseId
 * @returns {Promise<Model[]>}
 */
const getCourseOwners = async (courseId) => {
  const course = await Course.findByPk(courseId, {
    include: [{ model: User, as: 'courseOwnerSet', attributes: ['id', 'username'] }],
  });
  return course ? course.courseOwnerSet : [];
};

/**
 * Returns true if the given user is an owner of the given course.
 * @param courseId
 * @param username
 * @returns {Promise<boolean>}
 */
const isCourseOwner = async (courseId, username) => {
  const courseOwnerSet = await getCourseOwners(courseId);
  return courseOwnerSet.some((owner) => owner.username === username);
};

/**
 * Returns true if the given project belongs to the given course.
 * @param courseId
 * @param projectId
 * @returns {Promise<boolean>}
 */
const isProjectInCourse = async (courseId, projectId) => {
  const numCourse = await Course.count({
    where: { id: courseId },
    include: [{ model: Project, as: 'projectSet', where: { id: projectId } }],
  });
  return numCourse === 1;
};

/**
 * True for no course (null) or a course that contains the project
 * @param courseId the course ID of a request body
 * @param projectId
 * @returns {Promise<boolean>}
 */
const isCourseOfProject = async (courseId, projectId) => {
  if (courseId === null) return true;
  return Number.isInteger(courseId) && (await isProjectInCourse(courseId, projectId));
};

module.exports = {
  isCourseOwner,
  isProjectInCourse,
  isCourseOfProject,
};
