import express from "express";
import Upload from "../models/upload.js";
import path from "path";
import fs from "fs/promises";
import mongoose from "mongoose";
import upload from "../middleware/upload.js";

const router = express.Router();

// Upload file and save its details in MongoDB
router.post("/", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        message: "Please select a file",
      });
    }

    const savedFile = await Upload.create({
      originalName: req.file.originalname,
      storedName: req.file.filename,
      category: "documents",
      mimeType: req.file.mimetype,
      size: req.file.size,
      relativePath: path.posix.join("uploads", req.file.filename),
    });

    res.status(201).json({
      message: "File uploaded successfully!",
      file: savedFile,
    });
  } catch (error) {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => {});
    }

    console.error("Upload error:", error);

    res.status(500).json({
      message: "File upload failed",
    });
  }
});

// Get all uploaded files
router.get("/", async (req, res) => {
  try {
    const files = await Upload.find().sort({ uploadedAt: -1 });

    res.status(200).json(files);
  } catch (error) {
    console.error("Fetch uploads error:", error);

    res.status(500).json({
      message: "Could not retrieve files",
    });
  }
});

// Download file
router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid file ID",
      });
    }

    const file = await Upload.findById(req.params.id);

    if (!file) {
      return res.status(404).json({
        message: "File not found",
      });
    }

    const filePath = path.resolve(process.cwd(), file.relativePath);

    res.download(filePath, file.originalName, (error) => {
      if (error && !res.headersSent) {
        res.status(404).json({
          message: "Physical file not found",
        });
      }
    });
  } catch (error) {
    console.error("Download error:", error);

    res.status(500).json({
      message: "Download failed",
    });
  }
});

export default router;
