/**
 * Main application file
 */

'use strict';

const express = require('express');
const path = require('path');
const http = require('http');
const bodyParser = require('body-parser');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const mongoose = require('mongoose');
const passport = require('passport');
const httpProxy = require('http-proxy');
const config = require('./lib/config/config.js');
const env = config.env;

const exitOnStartupError = (err) => {
  console.error('Codeboard server could not start:', err);
  process.exit(1);
};

const app = express();

if (env === 'production') {
  const compression = require('compression');

  app.use(compression());
  app.use(express.static(path.join(config.root, '../frontend/dist')));
}

app.use(express.static(path.join(config.root, config.envFolder)));

// forward requests to Mantra (enabled on the test server for local development)
const proxyMantra = config.mantra.enableProxy;
if (proxyMantra) {
  const mantraProxy = httpProxy.createProxyServer();
  app.use('/mantra', (req, res, next) => {
    mantraProxy.web(req, res, { target: config.mantra.url + ':' + config.mantra.port, changeOrigin: true }, next);
  });
}

app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));

// kept for the login check of WebSocket upgrades
let sessionMiddleware;
if (env === 'test') {
  // in-memory session store
  sessionMiddleware = session({
    name: config.sessionSettings.cookieName,
    secret: config.sessionSettings.secret,
    resave: true,
    saveUninitialized: true,
  });
} else {
  // Mongo DB for the logs
  (async () => {
    await mongoose.connect(config.mongo.uri, config.mongo.options);
    console.log('Connected to Mongo DB for logging');
  })().catch(exitOnStartupError);

  sessionMiddleware = session({
    name: config.sessionSettings.cookieName,
    secret: config.sessionSettings.secret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 14 * 24 * 60 * 60 * 1000, // 14 days
    },
    store: MongoStore.create({
      mongoUrl: config.sessionSettings.uri,
      ttl: 14 * 24 * 60 * 60, // 14 days
      autoRemove: 'native',
      collectionName: 'sessions',
    }),
  });
}
app.use(sessionMiddleware);

app.use(passport.initialize());
app.use(passport.session());
require('./lib/config/passport.js');

const server = http.createServer(app);

// forwards WebSocket requests directly to the Docker daemon of Mantra
const wsLoadBalancer = httpProxy.createProxyServer({
  target: 'ws://' + config.mantra.ip + ':' + config.mantra.port,
  changeOrigin: true,
});
// Only the output streams of Mantra containers, never other Docker API paths
const streamPath = /^\/containers\/[0-9a-f]{64}\/attach\/ws$/;
const rejectUpgrade = (socket, status) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);

// Intercept upgrade events (from http to WS) and forward them to Mantra, only for logged-in users
server.on('upgrade', (req, socket, head) => {
  const isStreamPath = streamPath.test(req.url.split('?')[0]);
  if (!isStreamPath) return rejectUpgrade(socket, '404 Not Found');

  sessionMiddleware(req, {}, () => {
    // The test server (ENABLE_PROXY, VPN only) streams to local development, which has no session there
    const isLoggedIn = Boolean(req.session?.passport?.user);
    if (!proxyMantra && !isLoggedIn) return rejectUpgrade(socket, '401 Unauthorized');

    // Plain node names only, a line break in the header crashes the process
    const mantraParam = new URL(req.url, 'http://localhost').searchParams.get('mantra') ?? '';
    const mantraNode = mantraParam.replace(/[^\w-]/g, '');
    req.headers.cookie = `${config.mantra.cookieName}=${mantraNode}`;
    wsLoadBalancer.ws(req, socket, head);
  });
});

wsLoadBalancer.on('error', (err) => {
  console.log(new Date().toLocaleString('en-US') + ' HTTP-Proxy Error:');
  console.log(err);
});

// routes after the static files, otherwise the files aren't served
require('./lib/routes.js')(app);

const db = require('./lib/models');
const templateProjects = require('./lib/config/dbTemplateProjects.js');
const templateUsers = require('./lib/config/dbTemplateUsers.js');

// template projects and system users
const seedDb = async () => {
  await templateProjects.addAllTemplateProjects();
  await templateUsers.addAllUsers();
};

const onListening = () => console.log('Codeboard server listening on port %d in %s mode', config.port, env);

if (env === 'development') {
  (async () => {
    // the tables reference each other, so sync without foreign key checks
    await db.sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
    await db.sequelize.sync({ force: false });
    await db.sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
    await seedDb();
    server.listen(config.port, onListening);
  })().catch(exitOnStartupError);
}

if (env === 'production') {
  (async () => {
    await seedDb();
    server.listen(config.port, config.listenHost, onListening);
  })().catch(exitOnStartupError);
}

module.exports = app;
