import { z } from "zod";
import express from "express";
import { GoogleGenAI } from "@google/genai";
import { aiRateLimit } from "../middleware/aiRateLimit.js";
import { sanitizeAIInput, sanitizeAIOutput } from "../utils/aiSanitizer.js";
import logger from "../config/logger.js";

const router = express.Router();

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const GENERAL_ASSISTANT_INSTRUCTIONS =
  "You are PulseWork AI's friendly general-purpose assistant. Answer clearly, helpfully, and safely. You are a general AI chat assistant. Do not claim to access the user's dashboard, database, tasks, or private records.";

router.post("/chat", aiRateLimit, async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(503).json({
        message:
          "Gemini is not configured. Add GEMINI_API_KEY to server/.env and restart the backend.",
      });
    }

    // Sanitize user input
    const message = sanitizeAIInput(
      z.object({ message: z.string().min(1).max(8000) }).parse(req.body)
        .message,
    );

    const previousInteractionId = undefined;
    if (!message) {
      return res.status(400).json({
        message: "Please enter a valid message.",
      });
    }

    if (message.length > 8000) {
      return res.status(400).json({
        message: "Please keep messages under 8,000 characters.",
      });
    }

    const ai = new GoogleGenAI({ apiKey });

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,

      input: previousInteractionId
        ? message
        : `${GENERAL_ASSISTANT_INSTRUCTIONS}\n\nUser message: ${message}`,

      ...(previousInteractionId
        ? { previous_interaction_id: previousInteractionId }
        : {}),
    });

    // Sanitize Gemini response
    const reply = sanitizeAIOutput(interaction.output_text || "");

    if (!reply) {
      console.error("Gemini returned no text output:", interaction.id);

      return res.status(502).json({
        message: "Gemini returned an empty response. Please try again.",
      });
    }

    return res.json({
      reply,
      interactionId: interaction.id,
    });
  } catch (error) {
    console.error("Gemini Interactions API error:", error?.message || error);

    const status = Number(error?.status || error?.code);

    return res.status(status === 429 ? 429 : 502).json({
      message: "Gemini could not process the request. Please try again.",
    });
  }
});

export default router;
