const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_REQUESTS = 20;

const requests = new Map();

export function aiRateLimit(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();

  let record = requests.get(ip);

  // Create or reset the request counter
  if (!record || now - record.startTime >= WINDOW_MS) {
    record = {
      count: 0,
      startTime: now,
    };
  }

  // Reject requests after the limit
  if (record.count >= MAX_REQUESTS) {
    const retryAfter = Math.ceil((WINDOW_MS - (now - record.startTime)) / 1000);

    res.set("Retry-After", String(retryAfter));

    return res.status(429).json({
      success: false,
      message: "Too many AI requests. Please try again after 15 minutes.",
    });
  }

  record.count += 1;
  requests.set(ip, record);

  // Remove expired records to prevent unlimited memory growth
  for (const [key, value] of requests.entries()) {
    if (now - value.startTime >= WINDOW_MS) {
      requests.delete(key);
    }
  }

  next();
}
