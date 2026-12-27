// Two pages of the Indian authorities answer only addresses in India, and the server of Pehara stands in Singapore.
// This function runs in Mumbai and fetches these two pages for it. It passes on nothing else, and it knows no key.
const PAGES = [
  { is: /^https:\/\/ffs\.india-water\.gov\.in\/iam\/api\/new-entry-data\/specification\/sorted\?[^#]{1,4000}$/, methods: ["GET"], headers: { "class-name": "NewEntryDataDto" } },
  { is: /^https:\/\/bms\.hyderabadwater\.gov\.in\/wlrreport\/showreport1\.aspx$/, methods: ["GET", "POST"], headers: {} },
];
export default async function relay(req, res) {
  res.setHeader("cache-control", "no-store");
  const { url = "", method = "GET", body } = req.method === "POST" && req.body && typeof req.body === "object" ? req.body : {};
  const page = PAGES.find((p) => typeof url === "string" && p.is.test(url) && p.methods.includes(method));
  if (!page || (body !== undefined && (typeof body !== "string" || body.length > 60_000))) return res.status(404).send("Not found");
  try {
    const from = await fetch(url, { method, redirect: "error", signal: AbortSignal.timeout(25_000), headers: { ...page.headers, ...(method === "POST" ? { "content-type": "application/x-www-form-urlencoded" } : {}) }, ...(method === "POST" ? { body } : {}) });
    const text = await from.text();
    res.status(from.status).setHeader("content-type", /json/.test(from.headers.get("content-type") ?? "") ? "application/json" : "text/plain; charset=utf-8");
    res.send(text.slice(0, 2_000_000));
  } catch (error) { res.status(504).send("The page did not answer: " + (error?.cause?.code ?? error?.name ?? "error")); }
}
