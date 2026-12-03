import Upload from "../models/upload.js";
import cloudinary from "../config/cloudinaryConfig.js";
import mongoose from "mongoose";
import fs from "fs/promises";

export const uploadFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        message: "Please select a file",
      });
    }

    if (
      !process.env.CLOUDINARY_CLOUD_NAME ||
      !process.env.CLOUDINARY_API_KEY ||
      !process.env.CLOUDINARY_API_SECRET
    ) {
      return res.status(500).json({
        message: "Cloudinary environment variables are missing",
      });
    }

    const result = await cloudinary.uploader.upload(req.file.path, {
      resource_type: "auto",
      folder: "mern-project/documents",
    });

    if (!result?.secure_url) {
      throw new Error("Cloudinary did not return a file URL");
    }

    const savedFile = await Upload.create({
      originalName: req.file.originalname,
      storedName: result.public_id,
      category: "documents",
      mimeType: req.file.mimetype,
      size: req.file.size,
      relativePath: result.secure_url,
    });

    return res.status(201).json({
      message: "File uploaded successfully!",
      file: savedFile,
    });
  } catch (error) {
    console.error("CLOUDINARY DEBUG:", {
      message: error.message,
      name: error.name,
      http_code: error.http_code,
      cloudinaryError: error.error,
      responseBody: error.response?.body,
      responseStatus: error.response?.statusCode,
    });

    return res.status(500).json({
      message: "File upload failed",
      error: error.message,
    });
  } finally {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => {});
    }
  }
};

export const getFiles = async (req, res) => {
  try {
    const files = await Upload.find().sort({ uploadedAt: -1 });
    return res.status(200).json(files);
  } catch (error) {
    return res.status(500).json({
      message: "Could not retrieve files",
      error: error.message,
    });
  }
};

export const downloadFile = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid file ID" });
    }

    const file = await Upload.findById(req.params.id);

    if (!file) {
      return res.status(404).json({ message: "File not found" });
    }

    return res.redirect(file.relativePath);
  } catch (error) {
    return res.status(500).json({
      message: "Download failed",
      error: error.message,
    });
  }
};
