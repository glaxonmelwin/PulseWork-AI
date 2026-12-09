import express from "express";
import multer from "multer";
import mongoose from "mongoose";
import Task from "../models/Task.js";
import { authorize } from "../middleware/auth.js";
const File = mongoose.model(
  "PrivateFile",
  new mongoose.Schema({
    owner: String,
    workspace: String,
    originalName: String,
    mimeType: String,
    size: Number,
    bytes: Buffer,
  }),
);
const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});
router.post("/", authorize("manager"), upload.single("file"), async (r, s) => {
  const f = r.file;
  if (
    !f ||
    !["image/jpeg", "image/png", "application/pdf"].includes(f.mimetype)
  )
    return s.status(400).json({ message: "Only JPG, PNG and PDF allowed." });
  const b = f.buffer;
  const valid =
    f.mimetype === "image/jpeg"
      ? b[0] === 255 && b[1] === 216
      : f.mimetype === "image/png"
        ? b
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : b.subarray(0, 5).toString() === "%PDF-";
  if (!valid) return s.status(400).json({ message: "Invalid file content" });
  const x = await File.create({
    owner: r.user.id,
    workspace: r.user.workspace,
    originalName: f.originalname,
    mimeType: f.mimetype,
    size: f.size,
    bytes: b,
  });
  s.status(201).json({
    file: {
      _id: x._id,
      originalName: x.originalName,
      mimeType: x.mimeType,
      size: x.size,
    },
  });
});
router.get("/:id", async (r, s) => {
  const f = await File.findOne({
    _id: r.params.id,
    workspace: r.user.workspace,
  });
  if (
    !f ||
    !(
      r.user.role === "manager" ||
      (await Task.exists({
        workspace: r.user.workspace,
        assignedTo: r.user.id,
        "attachment.id": f._id,
      }))
    )
  )
    return s.sendStatus(404);
  s.attachment(f.originalName).type("application/octet-stream").send(f.bytes);
});
export default router;
