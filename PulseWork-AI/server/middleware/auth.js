import crypto from "node:crypto";
import mongoose from "mongoose";
import User from "../models/User.js";
const Session = mongoose.model(
  "Session",
  new mongoose.Schema({
    userId: String,
    expiresAt: { type: Date, index: { expires: 0 } },
  }),
);
const cookie = "pulsework_token";
const opts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  path: "/",
};
const encode = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
const sign = (x) =>
  crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(x)
    .digest("base64url");
export async function issue(res, user) {
  const expiresAt = new Date(Date.now() + 8 * 3600000);
  const s = await Session.create({ userId: String(user._id), expiresAt });
  const x =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({ sid: String(s._id), exp: Math.floor(+expiresAt / 1000) });
  res.cookie(cookie, x + "." + sign(x), { ...opts, maxAge: 8 * 3600000 });
}
export async function resolve(token) {
  try {
    const [h, p, s, ...rest] = String(token).split(".");
    if (
      rest.length ||
      !s ||
      s.length !== 43 ||
      !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(sign(h + "." + p)))
    )
      return null;
    const v = JSON.parse(Buffer.from(p, "base64url"));
    if (v.exp <= Date.now() / 1000) return null;
    const session = await Session.findOne({
      _id: v.sid,
      expiresAt: { $gt: new Date() },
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
export async function authenticate(req, res, next) {
  req.user = await resolve(req.cookies?.[cookie]);
  if (!req.user) return res.status(401).json({ message: "Please log in." });
  next();
}
export const authorize =
  (...roles) =>
  (req, res, next) =>
    roles.includes(req.user.role)
      ? next()
      : res.status(403).json({ message: "Access denied." });
export async function logout(req, res) {
  await Session.deleteOne({ _id: req.user.sid });
  req.app
    .get("io")
    ?.in("session:" + req.user.sid)
    .disconnectSockets(true);
  res.clearCookie(cookie, opts);
  res.json({ success: true });
}
