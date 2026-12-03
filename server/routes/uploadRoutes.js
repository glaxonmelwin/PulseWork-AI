import express from "express";
import upload from "../middleware/upload.js";

import {
  uploadFile,
  getFiles,
  downloadFile,
} from "../controllers/uploadController.js";

const router = express.Router();

// Upload file
router.post("/", upload.single("file"), uploadFile);

// Get all uploaded files
router.get("/", getFiles);

// Download file
router.get("/:id", downloadFile);

export default router;
