import { v2 as cloudinary } from "cloudinary";
import process from "node:process";
import dotenv from "dotenv";

dotenv.config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});
cloudinary.api
  .ping()
  .then((result) => {
    console.log("Cloudinary API connection successful:", result);
  })
  .catch((error) => {
    console.error("Cloudinary API connection failed:", {
      message: error.message,
      http_code: error.http_code,
      name: error.name,
    });
  });
export default cloudinary;
