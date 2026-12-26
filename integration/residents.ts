import type { Express } from "express";
import { mobileAccess } from "../src/mobile-access.ts";

// Embedders and tests can bind an ephemeral loopback port. Derive it only from
// the server socket. The CLI uses startMobile for fixed ports, TLS and pairing.
export function mountResidents(app: Express, command: Express) {
  let entry: ReturnType<typeof mobileAccess> | undefined;
  app.use((req,res,next)=>{
    if (req.socket.localAddress !== "127.0.0.1") return res.sendStatus(403);
    entry ??= mobileAccess(command, "http://127.0.0.1:"+req.socket.localPort,
      async () => { throw Error("Pair through the configured phone listener."); });
    entry.app(req,res,next);
  });
}
