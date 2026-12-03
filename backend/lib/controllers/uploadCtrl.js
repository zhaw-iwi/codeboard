'use strict';

/**
 * Created by Samuel Truniger.
 *
 * Controller for file uploads.
 */

const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const busboy = require('busboy');
const db = require('../models');
const config = require('../config/config.js');
const { logRequestError } = require('../logger.js');

const imageTypes = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};
const maxFileSize = 5 * 1024 * 1024;

fs.mkdirSync(path.join(config.root, config.envFolder, 'images/projects'), { recursive: true });

/**
 * Stores one uploaded image and returns its result for the client
 */
const saveImage = async (file, filename, mimeType, userId) => {
  const isAllowedType = imageTypes[path.extname(filename).toLowerCase()] === mimeType;
  if (!isAllowedType) {
    file.resume();
    return { file: filename, type: 'fileFormat' };
  }

  const relativePath = path.join('images/projects/', filename);
  const saveTo = path.join(config.root, config.envFolder, relativePath);

  if (fs.existsSync(saveTo)) {
    file.resume();
    return { file: filename, type: 'duplicate' };
  }

  await pipeline(file, fs.createWriteStream(saveTo));

  if (file.truncated) {
    await fs.promises.unlink(saveTo);
    return { file: filename, type: 'fileSize' };
  }

  await db.Image.create({ imgName: filename, path: relativePath, UserId: userId });
  return { file: filename, type: 'success' };
};

/**
 * Uploads images to the image store (images/projects)
 *
 * @param req
 * @param res
 */
const uploadImages = (req, res) => {
  let bb;
  try {
    bb = busboy({ headers: req.headers, limits: { fileSize: maxFileSize } });
  } catch {
    return res.status(400).json({ message: 'Invalid upload.' });
  }

  const filePromises = [];

  bb.on('file', (name, file, { filename, mimeType }) => {
    const filePromise = saveImage(file, filename, mimeType, req.user.id);
    // Handled on close
    filePromise.catch(() => {});
    filePromises.push(filePromise);
  });

  bb.on('close', async () => {
    try {
      const imgResults = await Promise.all(filePromises);
      res.status(200).json({ imgResults });
    } catch (err) {
      logRequestError(req, err);
      res.status(500).json({ message: 'Error while uploading the image.' });
    }
  });

  bb.on('error', (err) => {
    logRequestError(req, err);
    if (!res.headersSent) res.status(400).json({ message: 'Invalid upload.' });
  });

  req.pipe(bb);
};

module.exports = {
  uploadImages,
};
