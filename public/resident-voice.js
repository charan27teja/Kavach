import { h } from "./dom.js";
import { icon } from "./command-art.js";

// No microphone access before a click. The clip stays in memory until the
// resident chooses Send. Dismissing the form stops and releases the mic.
export function voiceNote(changed, signal) {
  const node = h("div", { class: "voice-note" });
  const status = h("small", { role: "status" });
  const duration = h("time");
  const action = (name, symbol, run) => h("button", { type: "button", class: "soft", onclick: run }, icon(symbol), name);
  let recorder, stream, timer, audio, busy = false, ticket = 0;
  function release() {
    clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
  }
  function reset(reason = "") {
    ticket++;
    if (recorder?.state === "recording") recorder.stop();
    release();
    recorder = audio = null;
    busy = false;
    status.textContent = reason;
    node.replaceChildren(action("Record a message", "microphone", start), status);
    changed();
  }
  async function start() {
    if (busy) return;
    const current = ++ticket;
    busy = true;
    changed();
    status.textContent = "Waiting for microphone access…";
    node.replaceChildren(status, action("Cancel", "close", () => reset()));
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw Error();
      const source = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (current !== ticket) { source.getTracks().forEach(t => t.stop()); return; }
      stream = source;
      const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(t => MediaRecorder.isTypeSupported(t));
      if (!type) throw Error();
      recorder = new MediaRecorder(source, { mimeType: type, audioBitsPerSecond: 64000 });
      const pieces = [];
      recorder.ondataavailable = event => { if (event.data.size) pieces.push(event.data); };
      recorder.onerror = () => { if (ticket === current) reset("Recording failed. Try again or type the details."); };
      recorder.onstop = () => {
        if (current !== ticket) return;
        release();
        const mime = type.split(";")[0];
        const clip = new Blob(pieces, { type: mime });
        if (!clip.size || clip.size > 2097152) return reset("Please record a shorter message or type your report.");
        const reader = new FileReader();
        reader.onerror = () => { if (ticket === current) reset("Could not read the recording. Please try again."); };
        reader.onload = () => {
          if (current !== ticket) return;
          audio = { mime, data: reader.result.split(",")[1] };
          busy = false;
          node.replaceChildren(h("audio", { controls: true, src: reader.result, "aria-label": "Review your recording" }),
            h("div", { class: "pair" }, action("Record again", "again", start), action("Remove", "close", () => reset())));
          changed();
        };
        reader.readAsDataURL(clip);
      };
      recorder.start();
      const began = performance.now();
      function stop() {
        if (current !== ticket || recorder.state !== "recording") return;
        status.textContent = "Preparing playback…";
        node.replaceChildren(status);
        recorder.stop();
        release();
      }
      duration.textContent = "0:00";
      status.textContent = "Recording · up to 1 minute";
      node.replaceChildren(h("div", { class: "recording" }, status, duration),
        h("div", { class: "pair" }, action("Stop", "pause", stop), action("Discard", "close", () => reset())));
      timer = setInterval(() => {
        const elapsed = Math.floor((performance.now() - began) / 1000);
        if (elapsed >= 60) return stop();
        duration.textContent = "0:" + String(elapsed).padStart(2, "0");
      }, 250);
    } catch (error) {
      if (ticket === current) reset(error.name === "NotAllowedError"
        ? "Microphone permission denied. Allow access or type your report."
        : "Microphone unavailable. You can still send a written report.");
    }
  }
  window.addEventListener("pagehide", () => reset(), { signal });
  node.append(action("Record a message", "microphone", start), status);
  return { node, start, reset, get busy() { return busy; }, get audio() { return audio; } };
}
