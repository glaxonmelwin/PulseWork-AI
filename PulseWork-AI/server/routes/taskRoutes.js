import express from "express";
import { z } from "zod";
import Task from "../models/Task.js";
import User from "../models/User.js";
import { authorize } from "../middleware/auth.js";
import logger from "../config/logger.js";

const router = express.Router();

const id = z.string().regex(/^[a-f0-9]{24}$/i);

const status = z.enum(["Pending", "In Progress", "Completed"]);

const schema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(8000).optional(),
  assignedTo: id,
  priority: z.enum(["Low", "Medium", "High"]).optional(),
  status: status.optional(),
  dueDate: z.union([z.iso.date(), z.literal(""), z.null()]).optional(),
  attachment: z
    .object({
      id,
      name: z.string(),
      type: z.string(),
      size: z.number(),
    })
    .nullable()
    .optional(),
});

const scope = (req) => ({
  workspace: req.user.workspace,
  ...(req.user.role === "employee" ? { assignedTo: req.user.id } : {}),
});

const populate = (query) =>
  query
    .populate("assignedTo", "name email role")
    .populate("createdBy", "name email role");

const changed = (req) =>
  req.app.get("io").to(req.user.workspace).emit("changed");

function taskLog(req, action, task, extra = {}) {
  logger.info(action, {
    category: "tasks",
    action,
    performedBy: req.user.id,
    userName: req.user.user?.name,
    role: req.user.role,
    workspace: req.user.workspace,
    taskId: String(task._id),
    taskTitle: task.title,
    taskStatus: task.status,
    assignedTo: task.assignedTo
      ? String(task.assignedTo._id || task.assignedTo)
      : null,
    assignedToName: task.assignedTo?.name || null,
    ...extra,
  });
}

async function check(req, data) {
  if (
    data.assignedTo &&
    !(await User.exists({
      _id: data.assignedTo,
      workspace: req.user.workspace,
      role: "employee",
    }))
  ) {
    throw Object.assign(new Error("Invalid assignee"), { status: 400 });
  }

  if (
    data.attachment?.id &&
    !(await (await import("mongoose")).default.model("PrivateFile").exists({
      _id: data.attachment.id,
      owner: req.user.id,
    }))
  ) {
    throw Object.assign(new Error("Invalid attachment"), { status: 400 });
  }

  if (data.dueDate === "") data.dueDate = null;
}

router.get("/", async (req, res) => {
  const query = z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(1000).default(1000),
      status: status.optional(),
    })
    .parse(req.query);

  const filter = {
    ...scope(req),
    ...(query.status ? { status: query.status } : {}),
  };

  res.json({
    tasks: await populate(
      Task.find(filter)
        .sort({ createdAt: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit),
    ),
    count: await Task.countDocuments(filter),
  });
});

router.post("/", authorize("manager"), async (req, res) => {
  const data = schema.parse(req.body);

  await check(req, data);

  const task = await Task.create({
    ...data,
    workspace: req.user.workspace,
    createdBy: req.user.id,
  });

  const result = await populate(Task.findById(task._id));

  taskLog(req, "TASK_CREATED", result || task);

  changed(req);

  res.status(201).json({ task: result });
});

router.put("/:id", async (req, res) => {
  const data =
    req.user.role === "employee"
      ? z.object({ status }).strict().parse(req.body)
      : schema.partial().parse(req.body);

  await check(req, data);

  const task = await populate(
    Task.findOneAndUpdate(
      {
        _id: id.parse(req.params.id),
        ...scope(req),
      },
      data,
      {
        new: true,
        runValidators: true,
      },
    ),
  );

  if (!task) return res.sendStatus(404);

  taskLog(req, "TASK_UPDATED", task, {
    updatedFields: Object.keys(data),
    requestedStatus: data.status || null,
  });

  changed(req);

  res.json({ task });
});

router.delete("/:id", authorize("manager"), async (req, res) => {
  const task = await Task.findOneAndDelete({
    _id: id.parse(req.params.id),
    ...scope(req),
  });

  if (!task) return res.sendStatus(404);

  taskLog(req, "TASK_DELETED", task);

  changed(req);

  res.json({ success: true });
});

export default router;
