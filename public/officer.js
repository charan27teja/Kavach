// The door works without this file. It adds the eye, a word about Caps Lock, and what the city's public readings say now.

const form = document.querySelector("form"), field = document.querySelector("#p"), say = document.querySelector(".say");
if (form && field) {
  const look = form.querySelector(".look");
  look.hidden = false;
  look.onclick = () => { const open = field.type === "password"; field.type = open ? "text" : "password"; look.setAttribute("aria-pressed", String(open)); look.setAttribute("aria-label", open ? "Hide the password" : "Show the password"); field.focus(); };
  const quiet = say.textContent, bad = say.classList.contains("bad");
  field.addEventListener("keyup", (e) => { if (!e.getModifierState) return; const caps = e.getModifierState("CapsLock"); if (caps) { say.textContent = "Caps Lock is on."; say.classList.remove("bad"); } else if (say.textContent === "Caps Lock is on.") { say.textContent = quiet; say.classList.toggle("bad", bad); } });
  field.addEventListener("input", () => form.classList.remove("wrong"));
  form.addEventListener("submit", () => { form.classList.add("busy"); form.querySelector("button[type=submit]").textContent = "Opening"; });
  addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); }); // back from the control room: never a form that still says "Opening"
}
/** The same open readings as on the residents' page. */
async function now() {
  const { lakesNow, riverHeight } = await import("/river-height.js"); // here and not above, so that signing in never waits for it
  const session = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const got = await fetch("/api/v1/environment/hyderabad", { headers: { "x-session-id": session }, signal: AbortSignal.timeout(9000) }).then((r) => r.ok ? r.json() : null);
  if (!got) return;
  const river = riverHeight(got.musi), lakes = lakesNow(got.musi), rain = got.feeds?.weather?.data, rows = [];
  if (river?.gauge && !river.gauge.old) rows.push(["Musi", river.value + (river.gauge.trend ? ", " + river.gauge.trend : ""), river.gauge.level]);
  if (rain) rows.push(["Rain, next 24 hours", rain.forecastMm + " mm", rain.forecastMm >= 64.5 ? 2 : rain.forecastMm >= 15.6 ? 1 : 0]);
  if (lakes && !lakes.old) { const next = [...lakes.list].sort((a, b) => a.room - b.room)[0]; rows.push([next.name, next.room + " m below full", next.level]); }
  if (!rows.length) return;
  document.querySelector("dl").replaceChildren(...rows.map(([name, value, level]) => { const box = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = name; dd.textContent = value; dd.className = "l" + (level ?? 0); box.append(dt, dd); return box; }));
  document.querySelector("aside").hidden = false;
}
void now().catch(() => {});
