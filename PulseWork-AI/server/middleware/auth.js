import crypto from "node:crypto";
import mongoose from "mongoose";
import User from "../models/User.js";
import logger from "../config/logger.js";

// Session model
const Session = mongoose.model(
  "Session",
  new mongoose.Schema({
    userId: String,
    expiresAt: {
      type: Date,
      index: { expires: 0 },
    },
  }),
);

// Secure cookie configuration
const cookie = "pulsework_token";

const opts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  path: "/",
};

// JWT encoding and signing
const encode = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");

const sign = (x) =>
  crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(x)
    .digest("base64url");

// Create authentication session
export async function issue(res, user) {
  const expiresAt = new Date(Date.now() + 8 * 3600000);

  const session = await Session.create({
    userId: String(user._id),
    expiresAt,
  });

  const token =
    encode({
      alg: "HS256",
      typ: "JWT",
    }) +
    "." +
    encode({
      sid: String(session._id),
      exp: Math.floor(+expiresAt / 1000),
    });

  res.cookie(cookie, token + "." + sign(token), {
    ...opts,
    maxAge: 8 * 3600000,
  });

  logger.info("Authentication session issued", {
    category: "authentication",
    action: "SESSION_ISSUED",
    userId: String(user._id),
    userName: user.name,
    role: user.role,
    workspace: user.workspace || "default",
  });
}

// Validate authentication token
export async function resolve(token) {
  try {
    const [h, p, s, ...rest] = String(token).split(".");

    if (
      rest.length ||
      !s ||
      s.length !== 43 ||
      !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(sign(h + "." + p)))
    ) {
      return null;
    }

    const v = JSON.parse(Buffer.from(p, "base64url"));

    if (v.exp <= Date.now() / 1000) {
      return null;
    }

    const session = await Session.findOne({
      _id: v.sid,
      expiresAt: {
        $gt: new Date(),
      },
    });

    if (!session) return null;

    const user = await User.findById(session.userId);

    return user
      ? {
          id: String(user._id),
          role: user.role,
          workspace: user.workspace || "default",
          sid: v.sid,
          user,
        }
      : null;
  } catch {
    return null;
  }
}

// Authentication middleware
export async function authenticate(req, res, next) {
  req.user = await resolve(req.cookies?.[cookie]);

  if (!req.user) {
    logger.warn("Unauthenticated request", {
      category: "security",
      action: "UNAUTHORIZED_ACCESS",
      endpoint: req.originalUrl.split("?")[0],
      method: req.method,
    });

    return res.status(401).json({
      message: "Please log in.",
    });
  }

  next();
}

// Role-based access control
export const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      logger.warn("Permission denied", {
        category: "security",
        action: "ACCESS_DENIED",
        userId: req.user.id,
        userName: req.user.user?.name,
        role: req.user.role,
        workspace: req.user.workspace,
        endpoint: req.originalUrl.split("?")[0],
        requiredRoles: roles,
      });

      return res.status(403).json({
        message: "Access denied.",
      });
    }

    next();
  };

// Logout and session invalidation
export async function logout(req, res) {
  await Session.deleteOne({
    _id: req.user.sid,
  });

  req.app
    .get("io")
    ?.in("session:" + req.user.sid)
    .disconnectSockets(true);

  res.clearCookie(cookie, opts);

  logger.info("User logged out successfully", {
    category: "authentication",
    action: "LOGOUT_SUCCESS",
    userId: req.user.id,
    userName: req.user.user?.name,
    role: req.user.role,
    workspace: req.user.workspace,
  });

  res.json({
    success: true,
  });
}
