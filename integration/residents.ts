import express from "express";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { residentApi } from "../src/resident-api.ts";
import { exerciseApi } from "../src/exercise-api.ts";
import type { SqliteIncidents } from "../src/shared/sqlite-incidents.ts";

const path=(file:string)=>fileURLToPath(new URL("../"+file,import.meta.url));
const scripts=new Set(("resident-sw resident resident-client resident-map resident-voice dom command-art hazards "+
  "command-cities vessel command-route command-directory command-map practice map flood-map danger-map "+
  "emergency-data voice-report buildings city atlas/pm atlas/landmarks atlas/monument exercise-client")
  .split(" ").map(name=>"/"+name+".js"));
const styles=new Set(["/city.css","/command.css","/flood-desk.css","/voice.css","/resident.css"]);
const geo=/^\/(?:geo|fonts|atlas|kavach)\/[a-zA-Z0-9_/-]+\.(?:json|pmtiles|bin|svg|webp|woff2|jpg|png)$/;
const logos=/^\/(?:river|hyderabad|rescue|icons|cities)\.svg$/;

// This listener has no command router, practice login or bearer-token middleware.
// Expose only the public dependencies of the resident client and its offline bundle.
export function mountResidents(app:express.Express,incidents:SqliteIncidents) {
  const html=readFileSync(path("public/resident.html"),"utf8")
    .replace(/<a [^>]*href="\/admin"[^>]*>.*?<\/a>/,'<a class="plain" href="/quick">Quick report</a>')
    .replace(/<a [^>]*href="tel:[^"]*"[^>]*>.*?<\/a>/,'<span class="emergency">Practice only</span>');
  app.use((_req,res,next)=>{
    res.set({"X-Frame-Options":"DENY","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"});
    next();
  });
  app.get("/",(_req,res)=>res.redirect(302,"/resident"));
  app.get("/resident",(_req,res)=>res.type("html").send(html));
  app.get("/quick",(_req,res)=>res.sendFile(path("public/practice-report.html")));
  app.get(/^\/vendor\/maplibre\/maplibre-gl(?:\.css|(?:-worker|-shared)?\.mjs)$/, (req,res)=>
    res.sendFile(path("node_modules/maplibre-gl/dist/"+req.path.split("/").at(-1))));
  const assets=express.static(path("public"),{dotfiles:"deny",index:false,redirect:false});
  app.use((req,res,next)=>{
    const p=req.path;
    if(scripts.has(p)||styles.has(p)||geo.test(p)||logos.test(p)||p==="/LICENSES.txt") return assets(req,res,next);
    next();
  });
  app.use("/api/v1/resident",express.json({limit:"3mb"}),residentApi(incidents,"hyderabad"));
  const read=exerciseApi("hyderabad",()=>false,incidents);
  app.use("/api/v1",(req,res,next)=>{
    if(req.method==="GET" && /^\/incidents(?:\/[a-f0-9-]{36})?$/.test(req.path)) return read(req,res,next);
    next();
  });
}
