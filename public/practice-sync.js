// A stream carries invalidations only. Always reload through the caller's
// authenticated snapshot endpoint, including after a reconnect without events.
export function practiceSync({path, headers, reload, status, since, pollMs = 6000}) {
  let stopped = false, controller, retry, watchdog, reading = false, dirty = false;
  let connected = false, cursor = since, lastStatus;
  const topics = new Set();
  function show(label) {
    if (!stopped && label !== lastStatus) {
      lastStatus = label;
      status(label);
    }
  }
  async function refresh(topic) {
    if (topic) topics.add(topic);
    dirty = true;
    if (reading || stopped || document.hidden) return;
    reading = true;
    try {
      while (dirty && !stopped && !document.hidden) {
        dirty = false;
        const changes = new Set(topics);
        topics.clear();
        const ok = await reload(changes);
        if (ok !== false && navigator.onLine && !document.hidden) show(connected ? "Connected" : "Polling");
      }
    } catch { show("Offline · retrying"); }
    finally { reading = false; }
  }
  function disconnect() {
    clearTimeout(retry);
    clearTimeout(watchdog);
    connected = false;
    controller?.abort();
    controller = undefined;
  }
  async function connect() {
    disconnect();
    if (stopped || document.hidden) return;
    if (!navigator.onLine) { show("Offline · retrying"); return; }
    if (!path) { show("Polling"); return; }
    const active = controller = new AbortController();
    const guard = ms => {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => active.abort(),ms);
    };
    try {
      guard(10000);
      const response = await fetch(path, {
        headers: { ...headers(), ...(cursor == null ? {} : {"Last-Event-ID":String(cursor)}) },
        cache:"no-store", signal:active.signal,
      });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("text/event-stream"))
        throw Error("Stream unavailable");
      if (active !== controller) return;
      connected = true;
      void refresh("reconnect");
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      while (active === controller) {
        guard(35000);
        const {done,value} = await reader.read();
        if (done || active !== controller) break;
        const frames = (buffer+value).split(/\r?\n\r?\n/);
        buffer = frames.pop();
        for (const frame of frames) {
          if (frame.startsWith(":")) continue;
          const id = Number(/^id: (\d+)/m.exec(frame)?.[1]);
          if (!Number.isSafeInteger(id) || id <= (cursor ?? 0)) continue;
          const topic = JSON.parse(/^data: (.+)/m.exec(frame)?.[1] ?? "null");
          cursor = id;
          if (typeof topic === "string") topics.add(topic);
        }
        if (topics.size) void refresh();
      }
    } catch { /* An expired session is renewed by the normal snapshot path. */ }
    finally {
      if (active === controller) {
        disconnect();
        show("Reconnecting…");
        void refresh("reconnect");
        retry = setTimeout(connect,4000);
      }
    }
  }
  const poll = setInterval(()=>{ if (!document.hidden && navigator.onLine) void refresh("poll"); },pollMs);
  function resume() {
    disconnect();
    if (!navigator.onLine) show("Offline · retrying");
    else if (!document.hidden) {
      show("Connecting…");
      void refresh("resume");
      void connect();
    }
  }
  const events = ["online","offline","pageshow","pagehide","visibilitychange"];
  for (const name of events) window.addEventListener(name,name==="pagehide"?disconnect:resume);
  show("Connecting…");
  void connect();
  return () => {
    stopped = true;
    disconnect();
    clearInterval(poll);
    for (const name of events) window.removeEventListener(name,name==="pagehide"?disconnect:resume);
  };
}
