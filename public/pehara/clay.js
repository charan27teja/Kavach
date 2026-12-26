import { s } from "../dom.js";

// One 24-unit grid. The rail reverses the two finishes on dark backgrounds.
const finishes = {
  ink: ["#28617a", "#123953", "#0a2b44"],
  enamel: ["#10b5a7", "#008478", "#006463"],
  pearl: ["#ffffff", "#efffff", "#c7edec"],
  mint: ["#a9ffeb", "#67e7d3", "#36c5bb"],
};
const face = "var(--tool-face, url(#pehara-ink))";
const trim = "var(--tool-trim, url(#pehara-enamel))";
const inset = "var(--tool-inset, #f4fffc)";
const fill = (d, color = face) => s("path", { d, fill:color, "fill-rule":"evenodd" });
const line = (d, stroke = face, width = 2) => s("path", {
  d, stroke, fill:"none", "stroke-width":width, "stroke-linecap":"round", "stroke-linejoin":"round"
});
const dot = (cx, cy, r, color = face) => s("circle", { cx, cy, r, fill:color });

const shapes = {
  // Cartographic controls use the rail's finishes, including the reversed active state.
  "map-plan": () => [
    fill("M1.5 6Q1.5 5 2.5 4.7L8 2.5v16L2.9 21q-1.4.5-1.4-.9ZM16 5.5l5.1-2.4q1.4-.6 1.4.9v14q0 .8-1 1.3L16 21.5Z"),
    fill("M9.5 2.5 14.5 5v16.5l-5-2.6Z",trim)
  ],
  "map-3d": () => [
    fill("M2 7 11.1 2q.9-.5 1.8 0L22 7l-10 5.4Z",trim),
    fill("M2 9 11 14v8.3l-8-4.5q-1-.6-1-1.7ZM22 9l-9 5v8.3l8-4.5q1-.6 1-1.7Z"),
    fill("M22 9l-9 5v8.3l8-4.5q1-.6 1-1.7Z","#027d7e66")
  ],
  "map-network": () => [
    line("M6 6h12l-6 12ZM12 18l6-12",face,2.3),
    dot(6,6,4,trim),dot(18,6,4,trim),dot(12,18,4,trim),
    dot(6,6,1.25,inset),dot(18,6,1.25,inset),dot(12,18,1.25,inset)
  ],
  "map-explore": () => [
    fill("M12 1a11 11 0 1 1 0 22 11 11 0 1 1 0-22Zm0 2.4a8.6 8.6 0 1 0 0 17.2 8.6 8.6 0 1 0 0-17.2Z"),
    fill("M6 18l3.1-8.9L15 15Z"), fill("M18 6l-3 9-5.9-5.9Z",trim),dot(12,12,1.4,inset)
  ],
  "map-layers": () => [
    fill("M1.5 7 11 2q1-.6 2 0l9.5 5L12 12.4Z",trim),
    line("M2.5 12 12 17l9.5-5M2.5 16.8 12 22l9.5-5.2",face,2.4)
  ],
  "map-expand": () => [
    line("M4 14v6h6M4 20l6.3-6.3",face,2.6),
    line("M14 4h6v6m0-6-6.3 6.3",trim,2.6)
  ],
  "map-collapse": () => [
    line("M3 14h7v7m0-7-7 7",face,2.6),line("M21 10h-7V3m0 7 7-7",trim,2.6)
  ],
  "map-plus": () => [line("M4.5 12h15M12 4.5v15",face,2.7)],
  "map-minus": () => [line("M4.5 12h15",face,2.7)],
  "map-fit": () => [
    line("M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3m0 8v3q0 2-2 2h-3m-8 0H5q-2 0-2-2v-3",face,2.4),
    dot(12,12,4.5,trim),dot(12,12,1.65,inset)
  ],
  "map-info": () => [dot(12,12,10.5), dot(12,7,1.55,inset),line("M10.7 11.2h1.5v6.1m-1.7 0H14",inset,2.2)],
  "map-staff": () => [
    line("M5 13V3h6M5 7.7h4M5 12h6",face,2.4),
    line("M2 16q2.5-2 5 0t5 0t5 0t5 0M2 21q2.5-2 5 0t5 0t5 0t5 0",trim,2.3),
    fill("M18 3q-3.5 4.5-3.5 6a3.5 3.5 0 0 0 7 0Q21.5 7.5 18 3Z",trim)
  ],
  "map-detail": () => [
    fill("M2 21V9l6-3v15Zm8 0V4l6-3v20Z"),fill("M18 21V9l4 2v10Z",trim),
    line("M13 7v1m0 4v1M5 12v1",inset,1.7)
  ],
  "map-terrain": () => [
    fill("M2 20 12 3l10 17ZM8 13l2.6-1.6 2.2 1.4L15 11 12 6Z"),
    fill("M1 16 5 8l1.8 3-4.2 7H1Zm22 0-4-8-1.8 3 4.2 7H23Z",trim)
  ],
  "map-school": () => [
    fill("M1 8 12 2l11 6-11 6Z",trim),fill("M5 12.3l7 3.8 7-3.8v5.4q-7 6-14 0Z"),
    line("M22 9v7",trim)
  ],
  "map-landmark": () => [
    fill("M1 8 12 1.8 23 8v1H1Z",trim),line("M5 12v5m7-5v5m7-5v5M2.5 21h19",face,2.6)
  ],
  "map-area": () => [
    fill("M12 23C2 13 1 8 6 3.6a9 9 0 0 1 12 0C23 8 22 13 12 23ZM16.5 10a4.5 4.5 0 1 0-9 0 4.5 4.5 0 1 0 9 0Z"),dot(12,10,2.4,trim)
  ],
  "map-orbit": () => [
    dot(12,12,4.6,trim),line("M20 4q6 3-4 12T3 20Q0 17 5 11M5 4Q1 4 3 9q4 9 15 12 5 1 3-6",face,1.8)
  ],
  "map-ground": () => [
    fill("M1 16 12 11l11 5-11 6Z",trim),line("M12 15V2.5",face,2.3),fill("M13 2.5 21 6l-8 3.5Z")
  ],
  "map-hospital": () => [
    fill("M3 6q0-3 3-3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3Z"),line("M12 7.5v9M7.5 12h9",inset,3.3)
  ],
  "map-barrier": () => [
    line("M5 5v15M19 5v15",face,2.6),fill("M1 6h22v9H1Z",trim),line("M7 8.5l-2 4m9-4-2 4m9-4-2 4",inset,2)
  ],
  "map-epicentre": () => [
    dot(12,12,3,trim),line("M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10",trim,2.1),
    line("M4.8 4a11 11 0 0 0 0 16M19.2 4a11 11 0 0 1 0 16",face,2.1)
  ],
  "map-boat": () => [
    line("M6 11V6h12v5M12 3v3",face,2.3),fill("M1 12 12 8l11 4-3 6H4Z"),
    line("M2 20q2.5-2 5 0t5 0t5 0t5 0",trim,2.4)
  ],
  // Two stacked slips and a notched inbox, distinct from the folded report.
  dashboard: () => [
    line("M7 3.5h10M5 7.5h14", trim, 2.4),
    fill("M5 10h14c1.2 0 1.9.6 2.2 1.8L22.5 16v2.5A3.5 3.5 0 0 1 19 22H5a3.5 3.5 0 0 1-3.5-3.5V16l1.3-4.2C3.1 10.6 3.8 10 5 10Zm.4 2.2-1.1 3.3h4l1.7 2h4l1.7-2h4l-1.1-3.3Z")
  ],
  emergencies: () => [
    fill("M7 1.5h6v5A3.5 3.5 0 0 0 16.5 10h4v9A3.5 3.5 0 0 1 17 22.5H7A3.5 3.5 0 0 1 3.5 19V5A3.5 3.5 0 0 1 7 1.5Z"),
    fill("M14.8 2 20 8.1h-3.5a1.7 1.7 0 0 1-1.7-1.7Z",trim),
    line("M8 12.5h8M8 17h5",inset,1.9)
  ],
  fleet: () => [
    dot(17.4,8.1,3.6,trim),
    fill("M15 13c4.5-.6 8.3 1.6 8.3 5.3 0 1.1-.7 1.7-2 1.7h-4c.3-3-.8-5.4-2.3-7Z",trim),
    dot(8.6,7.1,4.2),
    fill("M1 18.9c0-3.8 3.3-6 7.6-6s7.4 2.2 7.4 6c0 1.5-.9 2.2-2.6 2.2H3.6C1.9 21.1 1 20.4 1 18.9Z")
  ],
  relief: () => [
    line("M2 11.5 10.5 4q1.5-1.3 3 0l8.5 7.5",trim,2.8),
    fill("M4 12.7 12 6l8 6.7v6.4q0 2.4-2.4 2.4H6.4Q4 21.5 4 19.1Z"),
    fill("M12 18.8 8.6 15.6c-2.4-2.7 1.1-5.4 3.4-3 2.3-2.4 5.8.3 3.4 3Z",inset)
  ],
  messages: () => [
    fill("M19 8.6c2.7.4 4 2 4 5v2.6c0 1.4-.5 2.4-1.3 3.4l.4 2q.2 1.6-1.2.9l-3.8-2H13c-2.5 0-4.2-1.3-4.8-3.2h5c4.3 0 6.8-3.2 5.8-8.7Z",trim),
    fill("M6 2.5h7q5 0 5 5V11q0 4.8-5 4.8H8l-4.4 2.5q-1.4.8-1.1-.9l.5-2.8Q1 13.3 1 11V7.5q0-5 5-5Z"),
    ...[5.5,9.5,13.5].map(x => dot(x,9.2,1.14,inset))
  ],
  activity: () => [
    line("M3 9A9.4 9.4 0 1 1 4.4 17M2.5 3.8V9H8",face,2.4),
    line("M12 6.7v5.6l3.9 2.3",trim,2.5)
  ],
  monitoring: () => [
    line("M3 8V6q0-2 2-2h14q2 0 2 2v2M3 16v2q0 2 2 2h14q2 0 2-2v-2",face,2.1),
    line("M2 12h5l2.5-4.5 4 9 2.7-4.5H22",trim,2.2)
  ],
  analysis: () => [
    line("M4.5 19v-6M19.5 19V8.5",face,4.4), line("M12 19V4",trim,4.4)
  ],
  bell: () => [
    line("M5 3.6q-3.1 2-3.2 6.3M19 3.6q3.1 2 3.2 6.3",trim,2),
    fill("M9 19.8a3.1 3.1 0 0 0 6 0Z",trim),
    fill("M10.4 4a1.6 1.6 0 1 1 3.2 0c3.1.7 5.1 3.5 5.1 7.4 0 2.5.7 3.2 1.6 4.6q1.5 2.3-1.3 2.3H5q-2.8 0-1.3-2.3c.9-1.4 1.6-2.1 1.6-4.6C5.3 7.5 7.3 4.7 10.4 4Z"),
    line("M8.8 10.8q0-1.9 1.5-3","#9ff3df",1.6)
  ],

  // Different contours and white marks keep priorities distinct without relying on colour.
  critical: () => [
    fill("M8.4 1h7.2q1.2 0 2 1l4.5 4.5Q23 7.4 23 8.6v6.8q0 1.2-.9 2.1L17.6 22q-.8 1-2 1H8.4q-1.2 0-2-1l-4.5-4.5Q1 16.6 1 15.4V8.6q0-1.2.9-2.1L6.4 2q.8-1 2-1Z","currentColor"),
    fill("M4 8 8.5 3h7L20 8Q12 4 4 8Z","#ffffff30"),
    line("M12 6.6v6.1","white",3.1),dot(12,17.4,1.72,"white")
  ],
  urgent: () => [
    fill("M9.7 3.1a2.65 2.65 0 0 1 4.6 0l8.5 14.8a2.65 2.65 0 0 1-2.3 4H3.5a2.65 2.65 0 0 1-2.3-4Z","currentColor"),
    fill("M13.6 6 7.9 14.5h3.5l-1 5.4 5.8-8.6h-3.5Z","white")
  ],
  standard: () => [
    dot(12,12,10.9,"currentColor"),
    line("M5.5 7.6a8 8 0 0 1 10-2.8","#ffffff50",1.6),
    line("M12 6.6v6l3.9 2.4","white",2.5)
  ],
  jal: () => [
    fill("M4 13V9l8-6 8 6v4l-4 1-2-1V9h-4v4l-2 1Z","#1473af"),
    line("M2 9.5 12 2l10 7.5","#1473af",2.1),
    line("M2 15q2.5-2 5 0t5 0t5 0t5 0M2 20q2.5-2 5 0t5 0t5 0t5 0","#008db6",2.4)
  ],
  bhu: () => [
    fill("M1 11 11.5 2Q13 1 14 2l-3 6-3 5 4 .3L8.3 22H4v-9Z","#594696"),
    fill("M16 4 23 11l-3 2v9h-9l6-11h-4Z","#8961bb")
  ],
  cyclone: () => [
    fill("M20 1C8 0 2 6 3.5 14q.4 2.3 2.2 4.1C5.2 10 10.6 5 20 1ZM4 23c12 1 18-5 16.5-13q-.4-2.3-2.2-4.1C18.8 14 13.4 19 4 23Z","#04988c"),
    fill("M18.6 12a6.6 6.6 0 1 1-13.2 0 6.6 6.6 0 1 1 13.2 0ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0Z","#00726e")
  ],
  landslide: () => [
    fill("M1 21 7 4l5 10 4 2 3 5Z","#9c531a"),
    fill("m10 5 3-3 5 2-1 5-5 1Zm6 7 4-2 3 3-2 4-4-1Z","#c17025"),
    dot(21.5,20.5,1.8,"#9c531a")
  ],
};

export function clay(name, size = 30) {
  if (!Object.hasOwn(shapes,name)) return null;
  return s("svg", {class:"clay-icon",width:size,height:size,viewBox:"0 0 24 24","aria-hidden":"true"}, ...shapes[name]());
}
export function pigments() {
  return s("svg", {width:0,height:0,style:"position:absolute;pointer-events:none","aria-hidden":"true"},
    s("defs",{},...Object.entries(finishes).map(([key,colors]) =>
      s("linearGradient",{id:"pehara-"+key,gradientUnits:"userSpaceOnUse",x1:8,y1:2,x2:15,y2:22},
        ...colors.map((color,i) => s("stop",{offset:[0,.54,1][i],"stop-color":color}))))));
}
