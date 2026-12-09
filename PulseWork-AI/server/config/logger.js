import winston from "winston";
import DailyRotateFile from "winston-daily-rotate-file";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const logDir = path.join(__dirname, "../logs");

fs.mkdirSync(logDir, { recursive: true });

const { combine, timestamp, json, errors } = winston.format;

const categoryFilter = (category) =>
  winston.format((info) => (info.category === category ? info : false))();

const categories = ["authentication", "employees", "projects", "tasks"];

const rotate = (name, options = {}) =>
  new DailyRotateFile({
    dirname: logDir,
    filename: `${name}-%DATE%.log`,
    datePattern: "YYYY-MM-DD",
    maxSize: "20m",
    maxFiles: "30d",
    ...options,
  });

const logger = winston.createLogger({
  level: "info",

  format: combine(timestamp(), errors({ stack: true }), json()),

  defaultMeta: {
    service: "PulseWork-AI",
  },

  transports: [
    new winston.transports.Console(),

    rotate("combined"),

    rotate("error", {
      level: "error",
    }),

    ...categories.map((category) =>
      rotate(category, {
        format: categoryFilter(category),
      }),
    ),
  ],
});

export default logger;
