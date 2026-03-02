import { Hono } from "hono";
import { z } from "zod";
import { deriveUserId, verifySignature, canonicalBytes } from "../../identity/keypair.js";
import { createAccount, getAccount } from "../../db/repository.js";
import { audit } from "../../audit/log.js";
import { nodeId } from "../../node.js";

const CreateAccountBody = z.object({
  publicKey: z.string(),
  createdAt: z.string().datetime(),
  signature: z.string(),
});

export const identityRouter = new Hono();

identityRouter.post("/v1/identity/create", async (c) => {
  const body = CreateAccountBody.safeParse(await c.req.json());
  if (!body.success) {
    return c.json({ error: "Invalid request body", details: body.error.errors }, 400);
  }

  const { publicKey, createdAt, signature } = body.data;

  const message = canonicalBytes({ publicKey, createdAt });
  if (!verifySignature(publicKey, message, signature)) {
    return c.json({ error: "Invalid signature on account creation" }, 401);
  }

  const userId = deriveUserId(publicKey);

  const existing = getAccount(userId);
  if (existing) {
    return c.json({ error: "Account already exists", userId }, 409);
  }

  const account = createAccount(userId, publicKey);
  audit({ userId, operation: "account.create" });

  return c.json({ userId, nodeId, createdAt: account.createdAt }, 201);
});

identityRouter.get("/v1/identity/:userId", (c) => {
  const account = getAccount(c.req.param("userId"));
  if (!account) {
    return c.json({ error: "Account not found" }, 404);
  }
  return c.json({
    userId: account.userId,
    publicKey: account.publicKey,
    createdAt: account.createdAt,
  });
});
