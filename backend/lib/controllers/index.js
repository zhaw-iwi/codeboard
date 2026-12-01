'use strict';

const path = require('path');
const config = require('../config/config.js');

/**
 * Sends the single page app
 */
const index = (req, res) => {
  res.sendFile(path.join(config.root, '../frontend/dist/index.html'));
};

module.exports = { index };
