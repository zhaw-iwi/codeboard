'use strict';

var path = require('path');
var config = require('../config/config.js');

/**
 * Send our single page app
 */
exports.index = function (req, res) {
  res.sendFile(path.join(config.root, '../frontend/dist/index.html'));
};
