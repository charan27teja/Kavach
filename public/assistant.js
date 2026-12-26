// Pehara's assistant name is independent of the model IDs used by the API.
export const assistantName = "Gemma";

export function readerName({ by, model }, fallback = "the model") {
  if (by === "gemini" || /\bgemini\b/i.test(model ?? "")) return assistantName;
  return model || fallback;
}
