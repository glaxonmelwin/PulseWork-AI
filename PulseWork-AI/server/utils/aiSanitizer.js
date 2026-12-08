import sanitizeHtml from "sanitize-html";

// Sanitize user input before sending it to Gemini
export function sanitizeAIInput(input) {
  if (typeof input !== "string") {
    return "";
  }

  return sanitizeHtml(input, {
    allowedTags: [],
    allowedAttributes: {},
  })
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

// Sanitize Gemini output before returning it to the frontend
export function sanitizeAIOutput(output) {
  if (typeof output !== "string") {
    return "";
  }

  return sanitizeHtml(output, {
    allowedTags: [],
    allowedAttributes: {},
  }).trim();
}
