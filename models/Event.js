const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  ipAddress: String,
  dateTime: String,
  userId: String,
  verifyMode: String,
  pictureUrl: String,
}, { timestamps: true });

module.exports = mongoose.model('Event', eventSchema);