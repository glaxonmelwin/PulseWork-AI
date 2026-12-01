import mongoose from "mongoose";
import { MongoClient, GridFSBucket } from "mongodb";

let gridFSBucket;
let mongoClient;

export async function connectDatabase() {
  try {
    const uri = process.env.MONGODB_URI;

    if (!uri) {
      throw new Error("MONGODB_URI not found");
    }

    await mongoose.connect(uri);

    mongoClient = new MongoClient(uri);
    await mongoClient.connect();

    const database = mongoClient.db();

    gridFSBucket = new GridFSBucket(database, {
      bucketName: "uploads",
    });

    console.log("MongoDB connected successfully!");
    console.log("GridFS upload storage initialized!");
  } catch (error) {
    console.error("Database connection error:", error.message);
    throw error;
  }
}

export function getGridFSBucket() {
  if (!gridFSBucket) {
    throw new Error("GridFS is not initialized");
  }

  return gridFSBucket;
}
