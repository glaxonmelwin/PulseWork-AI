import express from "express";
import mongoose from "mongoose";
import Task from "../models/Task.js";
import User from "../models/User.js";
console.log("TASK ATTACHMENT SCHEMA CHECK:", {
  attachment: Task.schema.path("attachment")?.instance,
  attachmentId: Task.schema.path("attachment.id")?.instance,
});
const router = express.Router();

// ========================================
// CREATE TASK
// POST /api/tasks
// ========================================

router.post("/", async (req, res) => {
  try {
    console.log("CREATE TASK REQUEST:", req.body);

    const {
      title,
      description,
      assignedTo,
      createdBy,
      priority,
      status,
      dueDate,
      attachment,
    } = req.body;

    // Validate required fields
    if (!title || !assignedTo || !createdBy) {
      return res.status(400).json({
        success: false,
        message: "Title, assigned employee and creator are required",
      });
    }

    // Validate MongoDB IDs
    if (
      !mongoose.isValidObjectId(assignedTo) ||
      !mongoose.isValidObjectId(createdBy)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID or creator ID",
      });
    }

    // Check employee
    const employee = await User.findById(assignedTo);

    if (!employee || employee.role !== "employee") {
      return res.status(404).json({
        success: false,
        message:
          "Assigned employee was not found in registered employee accounts",
      });
    }

    // Check creator
    const creator = await User.findById(createdBy);

    if (!creator) {
      return res.status(404).json({
        success: false,
        message: "Task creator was not found in registered user accounts",
      });
    }

    // Create task
    const task = new Task({
      title: title.trim(),
      description,
      assignedTo,
      createdBy,
      priority: priority || "Medium",
      status: status || "Pending",
      dueDate: dueDate || undefined,
      attachment,
    });

    // Save to MongoDB Atlas
    await task.save();

    console.log("TASK SUCCESSFULLY SAVED:", task._id);

    // Populate user information
    const populatedTask = await Task.findById(task._id)
      .populate("assignedTo", "name email role")
      .populate("createdBy", "name email role");

    return res.status(201).json({
      success: true,
      message: "Task created and saved successfully",
      task: populatedTask,
    });
  } catch (error) {
    console.error("CREATE TASK ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Could not create task",
    });
  }
});

// ========================================
// GET TASKS
// GET /api/tasks?role=manager
// GET /api/tasks?role=employee&userId=ID
// ========================================

router.get("/", async (req, res) => {
  try {
    const { role, userId } = req.query;

    let filter = {};

    if (role === "employee") {
      if (!mongoose.isValidObjectId(userId)) {
        return res.status(400).json({
          success: false,
          message: "Valid employee userId is required",
        });
      }

      filter.assignedTo = userId;
    } else if (role !== "manager") {
      return res.status(400).json({
        success: false,
        message: "Role must be manager or employee",
      });
    }

    const tasks = await Task.find(filter)
      .populate("assignedTo", "name email role")
      .populate("createdBy", "name email role")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: tasks.length,
      tasks,
    });
  } catch (error) {
    console.error("GET TASKS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Could not retrieve tasks",
    });
  }
});

// ========================================
// UPDATE TASK
// PUT /api/tasks/:id
// ========================================

router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID",
      });
    }

    const allowedFields = [
      "title",
      "description",
      "assignedTo",
      "priority",
      "status",
      "dueDate",
      "attachment",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (updates.assignedTo !== undefined) {
      if (!mongoose.isValidObjectId(updates.assignedTo)) {
        return res
          .status(400)
          .json({ success: false, message: "Invalid employee ID" });
      }
      const employee = await User.findOne({
        _id: updates.assignedTo,
        role: "employee",
      });
      if (!employee) {
        return res
          .status(404)
          .json({ success: false, message: "Assigned employee was not found" });
      }
    }

    const task = await Task.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    })
      .populate("assignedTo", "name email role")
      .populate("createdBy", "name email role");

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Task updated successfully",
      task,
    });
  } catch (error) {
    console.error("UPDATE TASK ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Could not update task",
    });
  }
});

// ========================================
// DELETE TASK
// DELETE /api/tasks/:id
// ========================================

router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID",
      });
    }

    const task = await Task.findByIdAndDelete(id);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Task deleted successfully",
    });
  } catch (error) {
    console.error("DELETE TASK ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Could not delete task",
    });
  }
});

export default router;
