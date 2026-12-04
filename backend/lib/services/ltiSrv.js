/**
 * Created by hce on 9/18/14.
 *
 * LTI support: launch authorization, LTI users and grade passback.
 */
const db = require('../models');
const crypto = require('crypto');
const oauthSignature = require('oauth-signature');
const config = require('../config/config.js');
const { logError } = require('../logger.js');

const rfc3986 = new oauthSignature.Rfc3986();

const gradeErrorMsg =
  'Error while submitting the grade to the course platform. Submit again or report the problem to the course admin.';

/**
 * Returns the course of an LTI launch: the course with the Moodle context ID, if it contains the project.
 * @param contextId context_id of the launch
 * @param projectId
 * @returns {Promise<Model|null>} the course with id, ltiKey and ltiSecret
 */
const getLaunchCourse = async (contextId, projectId) => {
  if (contextId === undefined) return null;
  return db.Course.findOne({
    where: { contextId: String(contextId) },
    attributes: ['id', 'ltiKey', 'ltiSecret'],
    include: [
      { model: db.Project, as: 'projectSet', where: { id: projectId }, attributes: [], through: { attributes: [] } },
    ],
  });
};

/**
 * Checks an LTI launch: the course of the launch has an LTI key and secret, the request uses its key
 * and is signed with its secret.
 * @param req the request of the LTI tool consumer (e.g. Moodle)
 * @returns {Promise<boolean>}
 */
const isRequestAuthorized = async (req) => {
  const course = await getLaunchCourse(req.body.context_id, req.params.projectId);
  const hasLti = Boolean(course?.ltiKey && course.ltiSecret);
  if (!hasLti) return false;
  const isCourseKey = req.body.oauth_consumer_key === course.ltiKey;
  if (!isCourseKey) return false;

  const { oauth_signature: signature, ...parameters } = req.body;
  // behind the load balancer the host of the request isn't the public one
  const url = config.host + req.originalUrl;
  const expectedSignature = oauthSignature.generate(req.method, url, parameters, course.ltiSecret, '', {
    encodeSignature: false,
  });
  const received = Buffer.from(String(signature ?? ''));
  const expected = Buffer.from(expectedSignature);
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
};

/**
 * Derives the password of an LTI user from lis_person_sourcedid.
 * shortcut: predictable from the sourcedId, a random password needs a migration of the existing LTI users
 * @author Janick Michot
 * @param {String} sourcedId
 */
const generatePasswordFromLtiData = (sourcedId) =>
  sourcedId.replace(/[&\/\\#,+()$@\-~%.'":*?<>{}]/g, '').substring(5, 15);

const getLtiUser = async (username) => db.User.scope('ltiUser').findOne({ where: { username } });

/**
 * Creates a user from the LTI launch data.
 * @author Janick Michot
 */
const createLtiUser = async (req) => {
  const name = (req.body.lis_person_name_given || '').replace(/[^A-Za-zàâçéèêÀÂÇÉÈÊ]/g, '');
  return db.User.create({
    username: req.body.user_id,
    email: req.body.lis_person_sourcedid || '',
    name,
    emailPublic: req.body.lis_person_contact_email_primary || '',
    password: generatePasswordFromLtiData(req.body.lis_person_sourcedid),
    role: 'ltiUser',
  });
};

/**
 * OAuth 1.0 Authorization header (HMAC-SHA1) of a POST without form parameters, e.g. the grade passback.
 * @param url
 * @param key the LTI key
 * @param secret the LTI secret
 * @param bodyHash base64 SHA-1 of the body
 * @returns {String}
 */
const oauthHeader = (url, key, secret, bodyHash) => {
  const { origin, pathname, searchParams } = new URL(url);
  const params = {
    oauth_body_hash: bodyHash,
    oauth_consumer_key: key,
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_version: '1.0',
  };
  // the query of the url is signed too
  const signedParams = { ...Object.fromEntries(searchParams), ...params };
  const signature = oauthSignature.generate('POST', origin + pathname, signedParams, secret, '', {
    encodeSignature: false,
  });
  const fields = Object.entries({ ...params, oauth_signature: signature }).map(
    ([name, value]) => `${name}="${rfc3986.encode(value)}"`,
  );
  return `OAuth ${fields.join(', ')}`;
};

/**
 * Sends a grade to the outcome service of the LTI tool consumer.
 * @param grade
 * @param sourcedId identifies the student and the exercise
 * @param url the outcome service
 * @param key the LTI key
 * @param secret the LTI secret
 * @returns {Promise<Response>} the response of the tool consumer
 */
const sendGrade = async (grade, sourcedId, url, key, secret) => {
  const xmlEscape = (text) =>
    String(text).replace(
      /[<>&'"]/g,
      (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c],
    );
  const payload =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<imsx_POXEnvelopeRequest xmlns = "http://www.imsglobal.org/services/ltiv1p1/xsd/imsoms_v1p0">' +
    '<imsx_POXHeader>' +
    '<imsx_POXRequestHeaderInfo>' +
    '<imsx_version>V1.0</imsx_version>' +
    '<imsx_messageIdentifier>' +
    Math.floor(Math.random() * 1000000) +
    '</imsx_messageIdentifier>' +
    '</imsx_POXRequestHeaderInfo>' +
    '</imsx_POXHeader>' +
    '<imsx_POXBody>' +
    '<replaceResultRequest>' +
    '<resultRecord>' +
    '<sourcedGUID>' +
    '<sourcedId>' +
    xmlEscape(sourcedId) +
    '</sourcedId>' +
    '</sourcedGUID>' +
    '<result>' +
    '<resultScore>' +
    '<language>en</language>' +
    '<textString>' +
    grade +
    '</textString>' +
    '</resultScore>' +
    '</result>' +
    '</resultRecord>' +
    '</replaceResultRequest>' +
    '</imsx_POXBody>' +
    '</imsx_POXEnvelopeRequest>';

  // LTI 1.1.1 requires an oauth_body_hash (section 4.3)
  const bodyHash = crypto.createHash('sha1').update(payload).digest('base64');

  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/xml', Authorization: oauthHeader(url, key, secret, bodyHash) },
    body: payload,
  });
};

/**
 * Submits a grade to the LTI tool consumer (e.g. Moodle) of an LTI session.
 * @param projectId
 * @param ltiSessionId the LtiSession whose outcome service gets the grade
 * @param ltiUser username of the session's user
 * @param ltiNonce nonce of the session
 * @param grade
 * @returns {Promise<{success: boolean, message: String}>} doesn't reject; message is shown to the student
 */
const submitGradeToLtiToolConsumer = async (projectId, ltiSessionId, ltiUser, ltiNonce, grade) => {
  const fail = (message, reason) => {
    logError(`LTI grade of project ${projectId} (LTI session ${ltiSessionId}) not submitted`, reason);
    return { success: false, message };
  };

  try {
    const ltiSession = await db.LtiSession.findOne({
      where: { id: ltiSessionId, oauthNonce: ltiNonce },
      include: [
        { model: db.User, where: { username: ltiUser } },
        { model: db.Course, attributes: ['ltiKey', 'ltiSecret'] },
      ],
    });
    if (ltiSession === null) {
      return fail(
        'No valid LTI session. Submit again or reload the page (save your changes first). If the problem remains, contact the course admin.',
        `no LTI session for user ${ltiUser} and nonce ${ltiNonce}`,
      );
    }
    // Sessions from before the LTI settings moved to the course have no course
    const course = ltiSession.Course;
    const hasLti = Boolean(course?.ltiKey && course.ltiSecret);
    if (!hasLti) {
      return fail('Open the exercise again in Moodle and submit again.', 'no course with LTI key and secret');
    }

    const res = await sendGrade(
      grade,
      ltiSession.lisResultSourcedid,
      ltiSession.lisOutcomeServiceUrl,
      course.ltiKey,
      course.ltiSecret,
    );
    const answer = await res.text();
    // the tool consumer answers 200 also when it rejects the grade, imsx_codeMajor tells
    const isAccepted = res.status === 200 && /<imsx_codeMajor>\s*success\s*<\/imsx_codeMajor>/i.test(answer);
    if (!isAccepted) {
      return fail(gradeErrorMsg, `tool consumer answered ${res.status}: ${answer.slice(0, 500)}`);
    }

    return { success: true, message: 'Your solution was successfully submitted.' };
  } catch (err) {
    return fail(gradeErrorMsg, err);
  }
};

/**
 * Checks if an LTI session with these parameters exists for the project and course.
 * @param projectId
 * @param ltiSessionId
 * @param ltiUserId username of the session's user
 * @param ltiNonce
 * @param courseId the course of the request, null without course
 * @returns {Promise<boolean>}
 */
const isValidLtiUserProjectSession = async (projectId, ltiSessionId, ltiUserId, ltiNonce, courseId = null) => {
  const session = await db.LtiSession.findOne({
    where: { id: ltiSessionId, oauthNonce: ltiNonce, projectId },
    include: { model: db.User, where: { username: ltiUserId } },
  });
  if (session === null) return false;

  // without a course both are null
  const isSameCourse = session.CourseId === courseId;
  if (!isSameCourse) {
    console.log(
      `LTI session ${ltiSessionId}: the courseId ${courseId} of the request does not match with the courseId ${session.CourseId} of the session`,
    );
  }
  return isSameCourse;
};

module.exports = {
  getLaunchCourse,
  isRequestAuthorized,
  generatePasswordFromLtiData,
  getLtiUser,
  createLtiUser,
  submitGradeToLtiToolConsumer,
  isValidLtiUserProjectSession,
};
