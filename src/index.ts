/**
 * MemoryOS Core — Hono server entry point.
 *
 * Runtime: Bun. No compilation step required.
 * Start with: bun src/index.ts   (dev)
 *             bun --hot src/index.ts  (dev with hot reload)
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { config } from "./config.js";
import { initDb } from "./db/index.js";
import { initVectorStore } from "./db/vectors.js";
import { identityRouter } from "./api/routes/identity.js";
import { memoryRouter } from "./api/routes/memory.js";
import { permissionsRouter } from "./api/routes/permissions.js";
import { accountRouter } from "./api/routes/account.js";
import { nodeRouter } from "./api/routes/node.js";
import { nodeId, nodeName } from "./node.js";

const app = new Hono();

app.use(
  "*",
  cors({
    origin: config.node.env === "development" ? "*" : [],
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
  })
);

app.route("/", identityRouter);
app.route("/", memoryRouter);
app.route("/", permissionsRouter);
app.route("/", accountRouter);
app.route("/", nodeRouter);

app.onError((err, c) => {
  console.error(err);
  const e = err as Error & { statusCode?: number };
  return c.json({ error: e.message ?? "Internal server error" }, (e.statusCode ?? 500) as 500);
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

// Initialize storage
console.log("Initializing database...");
initDb();

console.log("Initializing vector store...");
await initVectorStore().catch((err: Error) => {
  console.warn("Qdrant unavailable — semantic search will use fallback mode:", err.message);
});

console.log(`MemoryOS node "${nodeName}" running on http://${config.server.host}:${config.server.port}`);
console.log(`Protocol version: 0.1.0 | Node ID: ${nodeId}`);

export default {
  port: config.server.port,
  hostname: config.server.host,
  fetch: app.fetch,
};
