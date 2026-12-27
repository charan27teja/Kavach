// Several models take turns, so the desk says "AI" and never names one that did not do the work.
export const assistantName = "AI";

export function readerName({ by, model }, fallback = "the model") {
  if (by === "gemini" || /\bgemini\b/i.test(model ?? "")) return assistantName;
  return model || fallback;
}
