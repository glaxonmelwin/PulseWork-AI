import mongoose from "mongoose";
import { GridFSBucket } from "mongodb";

let gridFSBucket;

export async function connectDatabase() {
  try {
    const uri = process.env.MONGODB_URI;

    if (!uri) {
      throw new Error("MONGODB_URI not found in environment variables");
    }

    await mongoose.connect(uri);

    const database = mongoose.connection.db;

    gridFSBucket = new GridFSBucket(database, {
      bucketName: "uploads",
    });

    console.log("MongoDB Atlas connected successfully!");
    console.log("Database:", database.databaseName);
    console.log("GridFS upload storage initialized!");
  } catch (error) {
    console.error("Database connection error:", error);
    throw error;
  }
}

export function getGridFSBucket() {
  if (!gridFSBucket) {
    throw new Error("GridFS is not initialized");
  }

  return gridFSBucket;
}
