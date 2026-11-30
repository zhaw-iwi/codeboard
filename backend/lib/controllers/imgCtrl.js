/**
 * Created by Samuel Truniger.
 *
 * Controller for handling uploaded files.. the upload function is in uploadCtrl.js.
 */

const fs = require('fs');
const path = require('path');
const db = require('../models');
const config = require('../config/config.js');

const getUploadImages = async function (req, res) {
  try {
    const usrImgs = await db.User.findOne({
      where: { username: req.user.username },
      attributes: ['username'],
      include: [{ model: db.Image, as: 'imgSet', attributes: ['id', 'imgName', 'path', 'createdAt'] }],
    });
    res.status(200).json(usrImgs);
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'Error while fetching the images data.' });
  }
};

const deleteImage = async function (req, res) {
  try {
    const img = await db.Image.findOne({ where: { id: req.params.imgId, UserId: req.user.id } });
    if (!img) return res.status(404).json({ message: 'Image not found.' });

    await img.destroy();

    // Missing file is fine
    const filePath = path.join(config.root, config.envFolder, 'images', 'projects', img.imgName);
    await fs.promises.unlink(filePath).catch((err) => {
      if (err.code !== 'ENOENT') throw err;
    });

    res.status(200).json({ message: 'Image successfully deleted.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

module.exports = {
  getUploadImages: getUploadImages,
  deleteImage: deleteImage,
};
