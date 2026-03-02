import { Hono } from "hono";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";
import {
  getAllForExport,
  getPublicKey,
  saveMemoryObject,
  saveGrant,
  listGrants,
  getAuditLog,
} from "../../db/repository.js";
import { verifySignature } from "../../identity/keypair.js";
import { audit } from "../../audit/log.js";
import { StateSnapshotSchema } from "../../memory/types.js";
import { upsertVector } from "../../db/vectors.js";
import { nodeId } from "../../node.js";

const ExportBody = z.object({
  userId: z.string(),
  includeAuditLog: z.boolean().default(true),
});

export const accountRouter = new Hono();

accountRouter.post("/v1/account/export", async (c) => {
  try {
    const body = ExportBody.safeParse(await c.req.json());
    if (!body.success) {
      return c.json({ error: "Invalid request", details: body.error.errors }, 400);
    }

    const { userId, includeAuditLog } = body.data;
    const publicKey = getPublicKey(userId);
    if (!publicKey) {
      return c.json({ error: "Account not found" }, 404);
    }

    const snapshot = {
      snapshotId: uuidv4(),
      protocolVersion: "0.1.0",
      userId,
      exportedAt: new Date().toISOString(),
      sourceNodeId: nodeId,
      memoryObjects: getAllForExport(userId),
      auditLog: includeAuditLog ? getAuditLog(userId, 100000, 0) : [],
      permissions: listGrants(userId),
      signature: null,
    };

    audit({ userId, operation: "account.export" });

    return c.json(snapshot);
  } catch (err) {
    const e = err as { statusCode?: number; message?: string };
    return c.json({ error: e.message ?? "Internal error" }, (e.statusCode ?? 500) as 400);
  }
});

accountRouter.post("/v1/account/import", async (c) => {
  try {
    const parsed = StateSnapshotSchema.safeParse(await c.req.json());
    if (!parsed.success) {
      return c.json({ error: "Invalid snapshot format", details: parsed.error.errors }, 400);
    }

    const snapshot = parsed.data;

    if (snapshot.signature) {
      const publicKey = getPublicKey(snapshot.userId);
      if (publicKey) {
        const { signature, ...snapshotWithoutSig } = snapshot;
        const message = new TextEncoder().encode(
          JSON.stringify(snapshotWithoutSig, Object.keys(snapshotWithoutSig).sort())
        );
        if (!verifySignature(publicKey, message, signature)) {
          return c.json({ error: "Invalid snapshot signature" }, 401);
        }
      }
    }

    if (!getPublicKey(snapshot.userId)) {
      return c.json(
        { error: "Account not found on this node. Create the account first with POST /v1/identity/create" },
        404
      );
    }

    let importedCount = 0;
    for (const obj of snapshot.memoryObjects) {
      saveMemoryObject(obj);
      if (obj.type !== "embedding" && !obj.deleted) {
        await upsertVector(obj.id, obj.userId, JSON.stringify(obj.payload), obj.type).catch(() => {});
      }
      importedCount++;
    }

    for (const grant of snapshot.permissions) {
      saveGrant(grant as Parameters<typeof saveGrant>[0]);
    }

    audit({
      userId: snapshot.userId,
      operation: "account.import",
      meta: { sourceNodeId: snapshot.sourceNodeId, importedObjects: importedCount },
    });

    return c.json({ userId: snapshot.userId, importedObjects: importedCount, warnings: [] });
  } catch (err) {
    const e = err as { statusCode?: number; message?: string };
    return c.json({ error: e.message ?? "Internal error" }, (e.statusCode ?? 500) as 400);
  }
});
