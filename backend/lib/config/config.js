'use strict';

const fs = require('fs');
const path = require('path');

// backend/.env
const envFile = path.join(__dirname, '../../.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

process.env.NODE_ENV ||= 'development';
const env = process.env.NODE_ENV;
const port = process.env.PORT || 3000;

// the backend folder
const rootPath = path.join(__dirname, '../..');

module.exports = {
  env,

  // the port on which Codeboard runs
  port,

  // public url of Codeboard (used to verify the signature of LTI requests)
  host: process.env.HOST || 'http://localhost',

  // address the server listens on (production)
  listenHost: process.env.LISTEN_HOST || '0.0.0.0',

  root: rootPath,

  // static files and uploaded images
  envFolder: 'public',

  // template projects
  dbTemplates: path.join(rootPath, 'db_templates'),

  db: {
    port: process.env.DB_PORT || '3306',
    host: process.env.DB_HOST || '127.0.0.1',
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'codeboard',
    logging: process.env.DB_LOGGING === 'true',
  },

  mongo: {
    uri: process.env.MONGO_DB_URI || 'mongodb://localhost:27017/cobo_stats',
    options: {
      user: process.env.MONGO_DB_USER,
      pass: process.env.MONGO_DB_PASSWORD,
    },
  },

  codeboard: {
    // WebSocket address announced to the browser (e.g. to connect to a container), required in production;
    // in development the backend itself, it forwards the streams to Mantra
    wsHostname: process.env.WS_HOSTNAME || `ws://localhost:${port}`,
  },

  // settings of the Mantra service (for compiling and running programs)
  mantra: {
    ip: process.env.MANTRA_IP || '127.0.0.1',
    url: process.env.MANTRA_URL || 'http://127.0.0.1',
    port: process.env.MANTRA_PORT || 9090,
    enableProxy: process.env.ENABLE_PROXY === 'true',
    cookieName: 'CoboMantraId',
  },

  // login sessions
  sessionSettings: {
    uri: process.env.SESSION_STORE_URI || 'mongodb://localhost:27017/cobo_sessions',
    cookieName: 'codeboard',
    secret: process.env.SESSION_SECRET,
  },

  // bot user of the chat
  avatarSettings: {
    name: 'Roby',
    email: 'roby@zhaw.ch',
  },

  // SMTP server for the mails and the recipient of new help requests
  mail: {
    host: process.env.MAIL_HOST || '127.0.0.1',
    port: Number(process.env.MAIL_PORT) || 25,
    helpRequestTo: process.env.HELP_REQUEST_MAIL || '"ZHAW SML Java Kurs" <javakurs.iwi@zhaw.ch>',
  },

  // admin user, created at startup
  admin: {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  },

  storeCompilationErrors: false,

  // Azure OpenAI deployment
  gpt: {
    openaiAPIKey: process.env.OPENAI_API_KEY,
    endpoint: process.env.OPENAI_DEPLOYMENT_ENDPOINT,
    deploymentId: process.env.OPENAI_DEPLOYMENT_NAME,
    apiVersion: process.env.OPENAI_API_VERSION,
    weeklyRequests: Number(process.env.AI_WEEKLY_REQUESTS) || 100,
  },
};
