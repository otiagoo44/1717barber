import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
const root = resolve("dist"),
  port = Number(process.env.PORT || 4174);
const vercel = JSON.parse(await readFile("vercel.json", "utf8"));
const securityHeaders = Object.fromEntries(vercel.headers.find(rule => rule.source === "/(.*)" && !rule.has).headers.map(h => [h.key, h.value]));
const qaOrigin = process.env.QA_BOOKING_ORIGIN ? new URL(process.env.QA_BOOKING_ORIGIN) : null;
if (qaOrigin && !["localhost","127.0.0.1"].includes(qaOrigin.hostname)) {
  throw Error("Local QA origin required");
}
const reservationMethods = new Map([
  ["/api/reservas/catalog", "GET"],
  ["/api/reservas/availability", "GET"],
  ["/api/reservas/booking", "POST"],
]);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
  ".xml": "application/xml",
  ".mp4": "video/mp4",
};
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (qaOrigin && reservationMethods.get(url.pathname) === req.method) {
      const target = new URL(url.pathname.replace("/api/reservas/", "/api/public/"), qaOrigin);
      target.search = url.search;
      const headers = new Headers();
      if (req.headers.origin) headers.set("Origin", req.headers.origin);
      if (req.headers["content-type"]) headers.set("Content-Type", req.headers["content-type"]);
      const upstream = await fetch(target, {
        method: req.method, headers, redirect: "error", signal: AbortSignal.timeout(15000),
        ...(req.method === "POST" ? {body:req,duplex:"half"} : {}),
      });
      res.writeHead(upstream.status, {
        "Content-Type": upstream.headers.get("content-type") || "application/json",
        "Cache-Control": "private, no-store",
      });
      return res.end(Buffer.from(await upstream.arrayBuffer()));
    }
    let path = resolve(root, "." + decodeURIComponent(url.pathname));
    if (path !== root && !path.startsWith(root + sep)) {
      res.writeHead(403);
      return res.end();
    }
    if ((await stat(path)).isDirectory()) path = resolve(path, "index.html");
    const body = await readFile(path);
    res.writeHead(200, {
      "Content-Type": types[extname(path)] || "application/octet-stream",
      ...securityHeaders,
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Página no encontrada");
  }
}).listen(port, "127.0.0.1", () =>
  console.log(`17:17: http://127.0.0.1:${port}`),
);
