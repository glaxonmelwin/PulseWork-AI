import express from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";

import User from "../models/User.js";
import logger from "../config/logger.js";

import { authenticate, authorize, issue, logout } from "../middleware/auth.js";

const router = express.Router();

// ==========================================
// VALIDATION
// ==========================================

const text = z.string().trim().max(500);

const password = z
  .string()
  .min(12)
  .max(72)
  .regex(/[A-Z]/)
  .regex(/[a-z]/)
  .regex(/\d.*\d/)
  .regex(/[^A-Za-z0-9\s]/)
  .regex(/^\S+$/)
  .refine((x) => Buffer.byteLength(x) <= 72);

const profile = z.object({
  name: text.min(2),
  email: z.email().toLowerCase(),
  phone: text.optional(),
  address: text.optional(),
  dob: z.union([z.iso.date(), z.literal("")]).optional(),
  experience: text.optional(),
  qualification: text.optional(),
  department: text.optional(),
  designation: text.optional(),
  skills: text.optional(),
  emergencyContact: text.optional(),
});

const registration = profile.extend({
  password,
  role: z.enum(["employee", "manager"]).default("employee"),
  managerCode: z.string().optional(),
});

const safe = (u) => ({
  id: u._id,
  _id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
});

// ==========================================
// RATE LIMITING
// ==========================================

const limit = rateLimit({
  windowMs: 15 * 60000,
  limit: 20,

  handler: (req, res) => {
    logger.warn("Authentication rate limit exceeded", {
      category: "security",
      action: "RATE_LIMIT_EXCEEDED",
      endpoint: req.originalUrl.split("?")[0],
      status: "BLOCKED",
    });

    res.status(429).json({
      message: "Too many requests. Please try again later.",
    });
  },
});

// ==========================================
// USER REGISTRATION
// ==========================================

router.post("/register", limit, async (req, res) => {
  const { managerCode, password, role, ...data } = registration.parse(req.body);

  if (
    role === "manager" &&
    (!process.env.MANAGER_REGISTRATION_CODE ||
      managerCode !== process.env.MANAGER_REGISTRATION_CODE)
  ) {
    logger.warn("Manager registration rejected", {
      category: "security",
      action: "REGISTRATION_DENIED",
      attemptedEmail: data.email,
      requestedRole: role,
      reason: "Invalid manager invitation",
      status: "FAILED",
    });

    return res.status(403).json({
      message: "Manager invitation required.",
    });
  }

  const user = await User.create({
    ...data,
    role,
    password: await bcrypt.hash(password, 12),
  });

  logger.info("New user registered", {
    category: "authentication",
    action: "USER_REGISTERED",
    userId: String(user._id),
    userName: user.name,
    email: user.email,
    role: user.role,
    workspace: user.workspace || "default",
    status: "SUCCESS",
  });

  await issue(res, user);

  res.status(201).json({
    user: safe(user),
  });
});

// ==========================================
// USER LOGIN
// ==========================================

router.post("/login", limit, async (req, res) => {
  const { email, password, role } = z
    .object({
      email: z.email().toLowerCase(),
      password: z.string().max(72),
      role: z.enum(["manager", "employee"]),
    })
    .parse(req.body);

  const user = await User.findOne({
    email,
  }).select("+password +failed +lockedUntil");

  // Account temporarily locked
  if (user?.lockedUntil > new Date()) {
    logger.warn("Login blocked for locked account", {
      category: "authentication",
      action: "LOGIN_BLOCKED",
      userId: String(user._id),
      userName: user.name,
      email: user.email,
      role: user.role,
      lockedUntil: user.lockedUntil,
      status: "BLOCKED",
    });

    return res.status(429).json({
      message: "Account temporarily locked.",
    });
  }

  // Invalid login credentials
  if (
    !user ||
    user.role !== role ||
    !(await bcrypt.compare(password, user.password))
  ) {
    logger.warn("User login failed", {
      category: "authentication",
      action: "LOGIN_FAILED",
      attemptedEmail: email,
      requestedRole: role,
      userId: user ? String(user._id) : null,
      reason: "Invalid credentials",
      status: "FAILED",
    });

    if (user) {
      const updated = await User.findByIdAndUpdate(
        user._id,
        {
          $inc: { failed: 1 },
        },
        {
          new: true,
        },
      ).select("+failed");

      if (updated && updated.failed >= 5) {
        const lockedUntil = new Date(Date.now() + 15 * 60000);

        await User.updateOne(
          { _id: user._id },
          {
            $set: {
              lockedUntil,
              failed: 0,
            },
          },
        );

        logger.warn("Account temporarily locked", {
          category: "security",
          action: "ACCOUNT_LOCKED",
          userId: String(user._id),
          userName: user.name,
          email: user.email,
          role: user.role,
          reason: "Five failed login attempts",
          lockDurationMinutes: 15,
          lockedUntil,
          status: "BLOCKED",
        });
      }
    }

    return res.status(401).json({
      message: "Invalid credentials.",
    });
  }

  // Reset failed login counter
  await User.updateOne(
    { _id: user._id },
    {
      $set: { failed: 0 },
      $unset: { lockedUntil: 1 },
    },
  );

  // Create authentication session
  await issue(res, user);

  logger.info("User logged in successfully", {
    category: "authentication",
    action: "LOGIN_SUCCESS",
    userId: String(user._id),
    userName: user.name,
    email: user.email,
    role: user.role,
    workspace: user.workspace || "default",
    status: "SUCCESS",
  });

  res.json({
    user: safe(user),
  });
});

// ==========================================
// AUTHENTICATED ROUTES
// ==========================================

router.use(authenticate);

// Current logged-in user
router.get("/me", (req, res) => {
  res.json({
    user: safe(req.user.user),
  });
});

// Logout
// Already logged inside middleware/auth.js
router.post("/logout", logout);

// List users
router.get("/all", async (req, res) => {
  const users =
    req.user.role === "manager"
      ? await User.find({
          workspace: req.user.workspace,
        }).limit(1000)
      : [req.user.user];

  res.json(users);
});

// Get profile
router.get("/profile", (req, res) => {
  res.json(req.user.user);
});

// Update profile
router.patch("/profile", async (req, res) => {
  const data = profile.omit({ email: true }).partial().parse(req.body);

  const user = await User.findByIdAndUpdate(req.user.id, data, { new: true });

  if (!user) {
    return res.sendStatus(404);
  }

  logger.info("User profile updated", {
    category: "authentication",
    action: "PROFILE_UPDATED",
    userId: req.user.id,
    userName: user.name,
    role: req.user.role,
    workspace: req.user.workspace,
    updatedFields: Object.keys(data),
    status: "SUCCESS",
  });

  res.json(user);
});

// ==========================================
// MANAGER ONLY ROUTES
// ==========================================

router.use(authorize("manager"));

// ==========================================
// CREATE EMPLOYEE
// ==========================================

router.post("/employees", async (req, res) => {
  const { password, ...data } = profile
    .extend({
      password,
    })
    .parse(req.body);

  const employee = await User.create({
    ...data,
    role: "employee",
    workspace: req.user.workspace,
    password: await bcrypt.hash(password, 12),
  });

  logger.info("Manager created a new employee", {
    category: "employees",
    action: "EMPLOYEE_CREATED",

    performedBy: req.user.id,
    managerName: req.user.user?.name,
    managerEmail: req.user.user?.email,
    managerRole: req.user.role,

    employeeId: String(employee._id),
    employeeName: employee.name,
    employeeEmail: employee.email,
    department: employee.department,
    designation: employee.designation,

    workspace: req.user.workspace,
    status: "SUCCESS",
  });

  req.app.get("io").to(req.user.workspace).emit("changed");

  res.status(201).json(safe(employee));
});

// ==========================================
// UPDATE EMPLOYEE
// ==========================================

router.patch("/employees/:id", async (req, res) => {
  const data = profile.partial().parse(req.body);

  const employee = await User.findOneAndUpdate(
    {
      _id: req.params.id,
      role: "employee",
      workspace: req.user.workspace,
    },
    data,
    {
      new: true,
    },
  );

  if (!employee) {
    logger.warn("Employee update failed", {
      category: "employees",
      action: "EMPLOYEE_UPDATE_FAILED",
      performedBy: req.user.id,
      managerName: req.user.user?.name,
      employeeId: req.params.id,
      workspace: req.user.workspace,
      reason: "Employee not found",
      status: "FAILED",
    });

    return res.sendStatus(404);
  }

  logger.info("Manager updated employee details", {
    category: "employees",
    action: "EMPLOYEE_UPDATED",

    performedBy: req.user.id,
    managerName: req.user.user?.name,
    managerEmail: req.user.user?.email,

    employeeId: String(employee._id),
    employeeName: employee.name,
    employeeEmail: employee.email,

    updatedFields: Object.keys(data),

    workspace: req.user.workspace,
    status: "SUCCESS",
  });

  req.app.get("io").to(req.user.workspace).emit("changed");

  res.json(employee);
});

// ==========================================
// DELETE EMPLOYEE
// ==========================================

router.delete("/employees/:id", async (req, res) => {
  const employee = await User.findOneAndDelete({
    _id: req.params.id,
    role: "employee",
    workspace: req.user.workspace,
  });

  if (!employee) {
    logger.warn("Employee deletion failed", {
      category: "employees",
      action: "EMPLOYEE_DELETE_FAILED",
      performedBy: req.user.id,
      managerName: req.user.user?.name,
      employeeId: req.params.id,
      workspace: req.user.workspace,
      reason: "Employee not found",
      status: "FAILED",
    });

    return res.sendStatus(404);
  }

  logger.info("Manager deleted an employee", {
    category: "employees",
    action: "EMPLOYEE_DELETED",

    performedBy: req.user.id,
    managerName: req.user.user?.name,
    managerEmail: req.user.user?.email,

    employeeId: String(employee._id),
    employeeName: employee.name,
    employeeEmail: employee.email,

    workspace: req.user.workspace,
    status: "SUCCESS",
  });

  req.app.get("io").to(req.user.workspace).emit("changed");

  res.json({
    success: true,
  });
});

export default router;
