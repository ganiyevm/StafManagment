// models/Person.js
const mongoose = require('mongoose');

const PersonSchema = new mongoose.Schema({
  employeeId: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  department: String,
  company: String,
  gender: { type: String, enum: ['Male', 'Female'] },
  personType: { type: String, enum: ['Employee', 'Guest'] },
  validFrom: Date,
  validTo: Date,
  faceImage: String, // Rasm URL manzili
  accessPermission: { type: Boolean, default: false }
});

module.exports = mongoose.model('Person', PersonSchema);