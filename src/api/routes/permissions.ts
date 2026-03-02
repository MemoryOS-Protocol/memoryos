import { Hono } from "hono";
import { z } from "zod";
import { createGrant, revokeGrant, listGrants, getGrant } from "../../permissions/graph.js";
import { getPublicKey } from "../../db/repository.js";

const GrantBody = z.object({
  userId: z.string(),
  agentId: z.string(),
  scopes: z.array(z.string()).min(1),
  expiresAt: z.string().datetime().nullable().optional(),
  signature: z.string(),
  grantId: z.string().uuid().optional(),
  createdAt: z.string().datetime().optional(), // client-generated so signature matches
});

export const permissionsRouter = new Hono();

permissionsRouter.post("/v1/permissions/grant", async (c) => {
  try {
    const body = GrantBody.safeParse(await c.req.json());
    if (!body.success) {
      return c.json({ error: "Invalid request", details: body.error.errors }, 400);
    }

    const userPublicKey = getPublicKey(body.data.userId);
    if (!userPublicKey) {
      return c.json({ error: "User account not found" }, 404);
    }

    const grant = createGrant({
      userId: body.data.userId,
      agentId: body.data.agentId,
      scopes: body.data.scopes,
      expiresAt: body.data.expiresAt,
      userPublicKey,
      signature: body.data.signature,
      grantId: body.data.grantId,
      createdAt: body.data.createdAt,
    });

    return c.json(grant, 201);
  } catch (err) {
    const e = err as { statusCode?: number; message?: string };
    return c.json({ error: e.message ?? "Internal error" }, (e.statusCode ?? 500) as 400);
  }
});

permissionsRouter.delete("/v1/permissions/:grantId", (c) => {
  try {
    const grantId = c.req.param("grantId");
    const grant = getGrant(grantId);
    if (!grant) {
      return c.json({ error: "Grant not found" }, 404);
    }
    const revoked = revokeGrant(grantId);
    return c.json({ revoked });
  } catch (err) {
    const e = err as { statusCode?: number; message?: string };
    return c.json({ error: e.message ?? "Internal error" }, (e.statusCode ?? 500) as 400);
  }
});

permissionsRouter.get("/v1/permissions", (c) => {
  const userId = c.req.query("userId");
  if (!userId) return c.json({ error: "userId query param required" }, 400);
  const grants = listGrants(userId);
  return c.json({ grants });
});
