import { createServer } from "node:http";

createServer(async (req, res) => {
  const origin = /^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin || "") ? req.headers.origin : "";
  const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
  if (req.url !== "/anki") return res.writeHead(404).end();
  if (req.method === "OPTIONS") return res.writeHead(204, headers).end();
  if (req.method !== "POST" || (req.headers.origin && !origin)) return res.writeHead(403).end();
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 1024 * 1024) throw new Error("请求过大");
      chunks.push(chunk);
    }
    const upstream = await fetch("http://127.0.0.1:8765", { method: "POST", headers: { "Content-Type": "application/json" }, body: Buffer.concat(chunks) });
    res.writeHead(upstream.status, { ...headers, "Content-Type": "application/json" }).end(await upstream.text());
  } catch {
    res.writeHead(502, { ...headers, "Content-Type": "application/json" }).end(JSON.stringify({ result: null, error: "请先启动 Anki 和 AnkiConnect" }));
  }
}).listen(5188, "127.0.0.1", () => console.log("Anki 本地连接已启动：http://127.0.0.1:5188"));
