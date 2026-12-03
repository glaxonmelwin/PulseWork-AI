import crypto from "node:crypto";

const COOKIE_NAME = "pulsework_token";
const DAY_MS = 24 * 60 * 60 * 1000;

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32) {
    throw new Error("JWT_SECRET must be set to a random value of at least 32 characters.");
  }
  return value;
}

export function signToken(payload) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64url(JSON.stringify({ ...payload, iat: now, exp: now + 86400 }));
  const input = `${header}.${body}`;
  const signature = crypto.createHmac("sha256", secret()).update(input).digest("base64url");
  return `${input}.${signature}`;
}

function verifyToken(token) {
  const parts = String(token).split(".");
  if (parts.length !== 3) throw new Error("Invalid token");
  const input = `${parts[0]}.${parts[1]}`;
  const expected = crypto.createHmac("sha256", secret()).update(input).digest();
  const actual = Buffer.from(parts[2], "base64url");
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) throw new Error("Invalid signature");
  const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  if (header.alg !== "HS256" || !payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) throw new Error("Expired token");
  return payload;
}

export function authenticate(req, res, next) {
  try {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) return res.status(401).json({ message: "Authentication required." });
    req.user = verifyToken(token);
    return next();
  } catch {
    res.clearCookie(COOKIE_NAME, cookieOptions());
    return res.status(401).json({ message: "Session expired. Please log in again." });
  }
}

export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ message: "You do not have permission to perform this action." });
    next();
  };
}

export function cookieOptions() {
  const production = process.env.NODE_ENV === "production";
  return { httpOnly: true, secure: production, sameSite: production ? "none" : "lax", path: "/", maxAge: DAY_MS };
}

export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, cookieOptions());
}

export function clearAuthCookie(res) {
  const options = cookieOptions();
  delete options.maxAge;
  res.clearCookie(COOKIE_NAME, options);
}
