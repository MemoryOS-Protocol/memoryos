import { Hono } from "hono";
import { WriteRequestSchema, QueryRequestSchema } from "../../memory/types.js";
import {
  writeMemory,
  queryMemory,
  getMemory,
  deleteMemory,
} from "../../memory/engine.js";
import { listMemoryObjects } from "../../db/repository.js";
import { requireScope } from "../../permissions/graph.js";
import { parseAuthHeader } from "../../identity/auth.js";

function extractGrantId(authorization: string | undefined): string {
  if (!authorization) throw { statusCode: 401, message: "Missing Authorization header" };
  return parseAuthHeader(authorization).grantId;
}

export const memoryRouter = new Hono();

memoryRouter.post("/v1/memory/write", async (c) => {
  try {
    const grantId = extractGrantId(c.req.header("authorization"));
    const body = WriteRequestSchema.safeParse(await c.req.json());
    if (!body.success) {
      return c.json({ error: "Invalid request", details: body.error.errors }, 400);
    }
    const result = await writeMemory(body.data, grantId);
    return c.json(result, 201);
  } catch (err) {
    const e = err as { statusCode?: number; message?: string };
    return c.json({ error: e.message ?? "Internal error" }, (e.statusCode ?? 500) as 400);
  }
});

memoryRouter.post("/v1/memory/query", async (c) => {
  try {
    const grantId = extractGrantId(c.req.header("authorization"));
    const body = QueryRequestSchema.safeParse(await c.req.json());
    if (!body.success) {
      return c.json({ error: "Invalid request", details: body.error.errors }, 400);
    }
    const result = await queryMemory(body.data, grantId);
    return c.json(result);
  } catch (err) {
    const e = err as { statusCode?: number; message?: string };
    return c.json({ error: e.message ?? "Internal error" }, (e.statusCode ?? 500) as 400);
  }
});

memoryRouter.get("/v1/memory/:id", (c) => {
  try {
    const grantId = extractGrantId(c.req.header("authorization"));
    const id = c.req.param("id");
    const userId = c.req.query("userId");
    if (!userId) return c.json({ error: "userId query param required" }, 400);

    const obj = getMemory(id, userId, grantId);
    if (!obj) return c.json({ error: "Memory object not found" }, 404);
    return c.json(obj);
  } catch (err) {
    const e = err as { statusCode?: number; message?: string };
    return c.json({ error: e.message ?? "Internal error" }, (e.statusCode ?? 500) as 400);
  }
});

memoryRouter.get("/v1/memory", (c) => {
  try {
    const grantId = extractGrantId(c.req.header("authorization"));
    const userId = c.req.query("userId");
    if (!userId) return c.json({ error: "userId query param required" }, 400);

    const type = c.req.query("type");
    const limit = c.req.query("limit");
    const offset = c.req.query("offset");
    const minImportance = c.req.query("minImportance");

    requireScope(grantId, type ? `read:${type}` : "read:*");

    const objects = listMemoryObjects({
      userId,
      types: type ? [type] : undefined,
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      minImportance: minImportance ? parseFloat(minImportance) : 0,
    });
    return c.json({ objects, count: objects.length });
  } catch (err) {
    const e = err as { statusCode?: number; message?: string };
    return c.json({ error: e.message ?? "Internal error" }, (e.statusCode ?? 500) as 400);
  }
});

memoryRouter.delete("/v1/memory/:id", async (c) => {
  try {
    const grantId = extractGrantId(c.req.header("authorization"));
    const id = c.req.param("id");
    const userId = c.req.query("userId");
    if (!userId) return c.json({ error: "userId query param required" }, 400);

    const deleted = await deleteMemory(id, userId, grantId);
    if (!deleted) return c.json({ error: "Memory object not found" }, 404);
    return c.json({ deleted: true });
  } catch (err) {
    const e = err as { statusCode?: number; message?: string };
    return c.json({ error: e.message ?? "Internal error" }, (e.statusCode ?? 500) as 400);
  }
});
