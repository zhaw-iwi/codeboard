/**
 * Created by hce on 06/05/15.
 * Updated by mict 20/03/20
 *
 * This service provides functionality to
 * send official Codeboard emails.
 *
 */

'use strict';

const nodemailer = require('nodemailer');
const Bluebird = require('bluebird');
const config = require('../config/config.js');

const sender = '"Codeboard" <noreply@codeboard.sml.zhaw.ch>';

// sendmail transport, promisified (sendMailAsync)
const transport = Bluebird.promisifyAll(
  nodemailer.createTransport({
    sendmail: true,
    newline: 'unix',
    path: '/usr/sbin/sendmail',
  }),
);

/**
 * Mail to a student when a teacher answered in the chat
 * @param email address of the student
 * @param name name of the student
 * @param projectName
 * @returns {Promise<Object>} the info of nodemailer
 */
const sendTeacherAddedAnswerMail = async (email, name, projectName) =>
  transport.sendMailAsync({
    from: sender,
    to: email,
    subject: 'Frage zur Aufgabe ' + projectName,
    text:
      'Hallo ' +
      name +
      '\n\n' +
      'Deine Frage wurde beantwortet. Du findest die Antwort unterhalb deiner Frage.\n' +
      'Wenn du weitere Fragen hast, kannst du diese auf dem gleichen Weg stellen.\n\n' +
      'Gruss\n' +
      'Codeboard\n\n' +
      '--------------------------------------------------\n' +
      'Dies ist eine automatisch generierte Nachricht. Antworten auf diese E-Mail werden nicht gelesen.\n',
  });

/**
 * Mail to the teachers when a student requests help in the chat
 * @param name name of the student
 * @param projectName
 * @param courseName name of the course, false for none
 * @param chatLineReference path of the help request, appended to config.host
 * @returns {Promise<Object>} the info of nodemailer
 */
const sendStudentRequestsHelpMail = async (name, projectName, courseName, chatLineReference) =>
  transport.sendMailAsync({
    from: sender,
    to: '"ZHAW SML Java Kurs" <javakurs.iwi@zhaw.ch>',
    subject: `Neue Hilfe-Anfrage${courseName ? ' (' + courseName + ')' : ''}`,
    text:
      `Hallo\n\n` +
      `"${name}" benötigt Hilfe bei der Aufgabe "${projectName}":\n` +
      `${config.host}${chatLineReference}\n\n` +
      `Gruss\n` +
      `Codeboard\n\n`,
  });

module.exports = {
  sendTeacherAddedAnswerMail,
  sendStudentRequestsHelpMail,
};
