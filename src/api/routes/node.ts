import { Hono } from "hono";
import { queryAuditLog, verifyAuditChain } from "../../audit/log.js";
import { nodeId, nodeName } from "../../node.js";

export const nodeRouter = new Hono();

nodeRouter.get("/v1/node/info", (c) => {
  return c.json({
    nodeId,
    nodeName,
    protocolVersionsSupported: ["0.1.0"],
    implementation: "memoryos-core",
    implementationVersion: "0.1.0",
    uptime: process.uptime(),
  });
});

nodeRouter.get("/v1/health", (c) => {
  return c.json({ status: "ok", timestamp: new Date().toISOString() });
});

nodeRouter.get("/v1/audit", (c) => {
  const userId = c.req.query("userId");
  if (!userId) return c.json({ error: "userId query param required" }, 400);

  const limit = c.req.query("limit");
  const offset = c.req.query("offset");

  const entries = queryAuditLog(
    userId,
    limit ? parseInt(limit, 10) : 100,
    offset ? parseInt(offset, 10) : 0
  );
  return c.json({ entries, count: entries.length });
});

nodeRouter.get("/v1/audit/verify", (c) => {
  const userId = c.req.query("userId");
  if (!userId) return c.json({ error: "userId query param required" }, 400);

  const result = verifyAuditChain(userId);
  return c.json(result);
});
