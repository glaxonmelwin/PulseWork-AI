import mongoose from "mongoose";

const uploadSchema = new mongoose.Schema({
  originalName: {
    type: String,
    required: true,
  },

  storedName: {
    type: String,
    required: true,
  },

  category: {
    type: String,
    default: "documents",
  },

  mimeType: {
    type: String,
    required: true,
  },

  size: {
    type: Number,
    required: true,
  },

  relativePath: {
    type: String,
    required: true,
  },

  uploadedAt: {
    type: Date,
    default: Date.now,
  },
});

const Upload = mongoose.model("Upload", uploadSchema);

export default Upload;
