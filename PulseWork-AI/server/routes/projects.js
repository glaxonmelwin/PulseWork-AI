import express from "express";
import mongoose from "mongoose";
import { z } from "zod";
import User from "../models/User.js";
import { authorize } from "../middleware/auth.js";
import logger from "../config/logger.js";

const Project = mongoose.model(
  "Project",
  new mongoose.Schema(
    {
      workspace: String,
      name: String,
      description: String,
      status: String,
      members: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      deadline: String,
    },
    { timestamps: true },
  ),
);

const router = express.Router();

const schema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(4000),
  status: z.enum(["Planned", "Active", "Completed"]),
  members: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(100),
  deadline: z.union([z.iso.date(), z.literal("")]),
});

const scope = (req) => ({
  workspace: req.user.workspace,
});

const changed = (req) =>
  req.app.get("io").to(req.user.workspace).emit("changed");

function projectLog(req, action, project) {
  logger.info(action, {
    category: "projects",
    action,
    performedBy: req.user.id,
    managerName: req.user.user?.name,
    role: req.user.role,
    workspace: req.user.workspace,
    projectId: String(project._id),
    projectName: project.name,
    projectStatus: project.status,
    members: project.members.map(String),
  });
}

async function validate(req, data) {
  const count = await User.countDocuments({
    _id: { $in: data.members },
    workspace: req.user.workspace,
    role: "employee",
  });

  if (count !== new Set(data.members).size) {
    throw Object.assign(new Error("Invalid members"), { status: 400 });
  }
}

router.get("/", async (req, res) => {
  const projects = await Project.find({
    ...scope(req),
    ...(req.user.role === "employee" ? { members: req.user.id } : {}),
  }).limit(1000);

  res.json(projects);
});

router.use(authorize("manager"));

router.post("/", async (req, res) => {
  const data = schema.parse(req.body);

  await validate(req, data);

  const project = await Project.create({
    ...data,
    ...scope(req),
  });

  projectLog(req, "PROJECT_CREATED", project);

  changed(req);

  res.status(201).json(project);
});

router.put("/:id", async (req, res) => {
  const data = schema.parse(req.body);

  await validate(req, data);

  const project = await Project.findOneAndUpdate(
    {
      _id: req.params.id,
      ...scope(req),
    },
    data,
    { new: true },
  );

  if (!project) return res.sendStatus(404);

  projectLog(req, "PROJECT_UPDATED", project);

  changed(req);

  res.json(project);
});

router.delete("/:id", async (req, res) => {
  const project = await Project.findOneAndDelete({
    _id: req.params.id,
    ...scope(req),
  });

  if (!project) return res.sendStatus(404);

  projectLog(req, "PROJECT_DELETED", project);

  changed(req);

  res.json({ success: true });
});

export default router;
