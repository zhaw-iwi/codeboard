'use strict';

var fs = require('fs');
var path = require('path');

// Load backend/.env
var envFile = path.join(__dirname, '../../.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

// Set default node environment to development
var env = (process.env.NODE_ENV = process.env.NODE_ENV || 'development');
var isTest = env === 'test';

// path to the backend folder
var rootPath = path.join(__dirname, '../..');

module.exports = {
  env: env,

  // the port on which Codeboard runs
  port: process.env.PORT || 3000,

  // host name (used to authenticate lti requests)
  host: process.env.HOST || 'http://localhost',

  // listenHost is used to specify which calls the application listens on
  listenHost: process.env.LISTEN_HOST || '0.0.0.0',

  root: rootPath,

  // folder for uploaded images
  envFolder: 'public',

  // template projects
  dbTemplates: path.join(rootPath, 'db_templates'),

  db: {
    port: process.env.DB_PORT || '3306',
    host: process.env.DB_HOST || '127.0.0.1',
    username: process.env.DB_USER || 'mysqlUser',
    password: process.env.DB_PASSWORD || 'mysqlPassword',
    database: isTest ? 'codeboard-test' : process.env.DB_NAME || 'codeboard',
  },

  mongo: {
    uri: isTest ? 'mongodb://localhost/codeboardLogs-test' : process.env.MONGO_DB_URI || 'mongodb://localhost:27017/cobo_stats',
    options: {
      user: process.env.MONGO_DB_USER,
      pass: process.env.MONGO_DB_PASSWORD,
    },
  },

  codeboard: {
    // protocol and hostname that's presented when announcing a WebSocket address (e.g. to connect to a container)
    wsHostname: process.env.WS_HOSTNAME || 'ws://localhost:9000',
  },

  // settings of the Mantra service (for compiling and running programs)
  mantra: {
    ip: process.env.MANTRA_IP || '127.0.0.1',
    url: process.env.MANTRA_URL || 'http://127.0.0.1',
    port: process.env.MANTRA_PORT || 9090,
    enableProxy: process.env.ENABLE_PROXY === 'true',
    cookieName: 'CoboMantraId',
  },

  // settings of the Kali service (for unit-testing programs)
  kali: {
    url: 'http://127.0.0.1',
    port: 9091,
  },

  // Tara is our tool service; might be the same physical server as Mantra
  tara: {
    url: 'http://127.0.0.1',
    port: 9090,
  },

  // configuration for session (auth) data
  sessionSettings: {
    uri: process.env.SESSION_STORE_URI || 'mongodb://localhost:27017/cobo_sessions',
    cookieName: 'codeboard',
    secret: process.env.SESSION_SECRET,
  },

  // avatar settings
  avatarSettings: {
    name: 'Roby',
    email: 'roby@zhaw.ch',
  },

  // admin user
  admin: {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  },

  // the url for the compilation error service (students work)
  compilationErrorSrv: 'http://localhost:80/api/getCompilationErrorMessage',

  storeCompilationErrors: false,

  // azure gpt-4 instance
  gpt: {
    openaiAPIKey: process.env.OPENAI_API_KEY,
    endpoint: process.env.OPENAI_DEPLOYMENT_ENDPOINT,
    deploymentId: process.env.OPENAI_DEPLOYMENT_NAME,
    apiVersion: process.env.OPENAI_API_VERSION,
  },
};
