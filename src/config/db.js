const mongoose = require("mongoose");

async function connectToDB() {
  if (!process.env.MONGO_URI) throw new Error("Set MONGO_URI before starting the API.");
  await mongoose.connect(process.env.MONGO_URI);
}

module.exports = connectToDB;
