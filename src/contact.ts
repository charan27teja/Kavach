// Phone numbers of people who ask for help, so that an officer can call back and check. They stay on the desk: a number is
// taken out of a message before any model reads it, and it never goes into the text of a report.
const digits = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).replace(/[౦-౯]/g, (d) => String(d.charCodeAt(0) - 0xc66));
const shape = /(?<![\d+])\+?\d(?:[\s().-]{0,2}\d){9,14}(?!\d)/;

/** The number in the usual form, such as +919876543210. Ten digits count as Indian. Null when it cannot be a phone. */
export function numberOf(text: string): string | null {
  const found = digits(text).match(shape)?.[0];
  if (!found) return null;
  const n = found.replace(/\D/g, "");
  if (found.startsWith("+")) return "+" + n;
  if (n.length === 10 && /^[6-9]/.test(n)) return "+91" + n;
  if (n.length === 11 && /^0[6-9]/.test(n)) return "+91" + n.slice(1);
  return n.length === 12 && /^91[6-9]/.test(n) ? "+" + n : null;
}
/** A message without the number in it. `bare` when nothing else worth reading is left. */
export function withoutNumber(text: string): { text: string; bare: boolean } {
  const rest = numberOf(text) ? digits(text).replace(shape, " ").replace(/[ \t]+/g, " ").trim() : text;
  const words = rest.replace(/\b(my|the|this|is|it|its|on|at|me|you|can|call|back|phone|mobile|cell|contact|whatsapp|number|no|num|ok|okay|yes|sure|please|here|mera|hai|naa|nenu)\b/gi, " ").replace(/[^\p{L}\p{N}]/gu, "");
  return { text: rest, bare: words.length < 4 || /^(मेरा|फ़ोन|फोन|मोबाइल|नंबर|नम्बर|है|यह|नंबरहै|నా|ఫోన్|నంబర్|ఇది|నెంబర్)+$/u.test(words) };
}
/** For reading aloud and calling: +91 98765 43210. */
export const spaced = (n: string) => n.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
