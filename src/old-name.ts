// The project had another name until 26 December 2026. Settings saved before that keep working under the new name.
const before = "KAVACH_"; // old name
for (const [name, value] of Object.entries(process.env)) if (name.startsWith(before)) process.env["PEHARA_" + name.slice(before.length)] ??= value;
export {};
