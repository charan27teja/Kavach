import { kavach } from "../src/kavach.ts";
import { startMobile } from "../src/mobile-access.ts";
import { practiceReaders } from "../src/ai/practice-readers.ts";

// Standalone loopback rehearsal. Do not start provider feeds or reuse the dashboard's practice database.
const app = kavach({ file: "var/coordination.sqlite", key: "var/coordination.key", practiceReaders: practiceReaders(process.env) });
const port = Number(process.env.PORT ?? 3216);
const server = app.listen(port, "127.0.0.1", () => {
  console.log("http://127.0.0.1:" + port + "/coordination.html");
  const mobile = startMobile(app, port, process.env);
  server.on("close", () => { mobile.close(); app.locals.close(); });
});
