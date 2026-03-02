/**
 * MemoryOS Chat UI — local dev server.
 *
 * Runs on port 3001. Requires the MemoryOS node running on port 3000.
 *
 * First run: auto-creates a keypair, account, and agent permission.
 * Config is saved to .chat-config.json so it persists across restarts.
 *
 * Start: bun server.ts
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import OpenAI from "openai";
import { existsSync, readFileSync, writeFileSync } from "fs";
import {
  generateKeypair,
  createAccount,
  grantPermission,
  connect,
  type NodeConfig,
} from "@memoryos-protocol/sdk";
import { html } from "./ui.js";

const NODE_URL = process.env.MEMORYOS_NODE_URL ?? "http://localhost:3000";
const OPENAI_KEY = process.env.OPENAI_API_KEY ?? "";
const PORT = 3001;
const CONFIG_PATH = new URL(".chat-config.json", import.meta.url).pathname;

// ── Config persistence ─────────────────────────────────────────────────────────

interface ChatConfig {
  userId: string;
  publicKey: string;
  privateKey: string;
  grantId: string;
}

async function loadOrCreateConfig(): Promise<ChatConfig> {
  if (existsSync(CONFIG_PATH)) {
    return JSON.parse(readFileSync(CONFIG_PATH, "utf-8")) as ChatConfig;
  }

  console.log("First run: setting up MemoryOS account...");
  const keypair = generateKeypair();

  await createAccount(NODE_URL, keypair);
  console.log("Account created:", keypair.userId);

  const grant = await grantPermission(NODE_URL, keypair, {
    agentId: "chat-ui",
    scopes: ["read:*", "write:*"],
  });
  console.log("Permission granted:", grant.grantId);

  const config: ChatConfig = {
    userId: keypair.userId,
    publicKey: keypair.publicKey,
    privateKey: keypair.privateKey,
    grantId: grant.grantId,
  };

  writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
  console.log("Config saved to .chat-config.json");
  return config;
}

// ── Boot ───────────────────────────────────────────────────────────────────────

const config = await loadOrCreateConfig();

const nodeConfig: NodeConfig = {
  nodeUrl: NODE_URL,
  userId: config.userId,
  privateKey: config.privateKey,
  grantId: config.grantId,
  agentId: "chat-ui",
};

const mem = connect(nodeConfig);

const openai = OPENAI_KEY
  ? new OpenAI({ apiKey: OPENAI_KEY })
  : null;

// ── App ────────────────────────────────────────────────────────────────────────

const app = new Hono();
app.use("*", cors());

// Serve the UI
app.get("/", (c) => c.html(html(config.userId)));

// Return current user info
app.get("/api/me", (c) =>
  c.json({ userId: config.userId, nodeUrl: NODE_URL, hasOpenAI: !!openai })
);

// List all memory objects
app.get("/api/memory", async (c) => {
  try {
    const type = c.req.query("type");
    const objects = await mem.list({ type: type as never, limit: 50 });
    return c.json({ objects });
  } catch (err) {
    return c.json({ error: String(err) }, 500);
  }
});

// Chat endpoint
app.post("/api/chat", async (c) => {
  try {
    const { message } = await c.req.json<{ message: string }>();
    if (!message?.trim()) return c.json({ error: "Empty message" }, 400);

    // 1. Retrieve relevant memory context
    const contextResults = await mem.query(message, { limit: 5, minImportance: 0.3 });

    const contextUsed = contextResults.map((r) => {
      const p = r.memoryObject as Record<string, unknown>;
      const payload = p.payload as Record<string, unknown>;
      const preview =
        (payload.statement as string) ??
        (payload.description as string) ??
        (payload.title as string) ??
        `${payload.key}: ${payload.value}` ??
        JSON.stringify(payload).slice(0, 80);

      return {
        type: p.type as string,
        preview,
        score: Math.round(r.relevanceScore * 100) / 100,
        id: p.id as string,
      };
    });

    // 2. Build system prompt from memory
    const memoryLines =
      contextUsed.length > 0
        ? contextUsed.map((c) => `- [${c.type}] ${c.preview}`).join("\n")
        : "No memory context yet.";

    const systemPrompt = `You are a helpful personal AI assistant powered by MemoryOS — a user-owned memory protocol.

You know the following about this user from their memory store:

${memoryLines}

Use this context naturally in your responses. Be concise and helpful. If the user shares something worth remembering, acknowledge it naturally — it will be saved automatically.`;

    // 3. Get AI response (or mock if no OpenAI key)
    let reply: string;

    if (openai) {
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: message },
        ],
        max_tokens: 500,
      });
      reply = completion.choices[0].message.content ?? "No response.";
    } else {
      reply = `[No OpenAI key — echo mode]\n\nYou said: "${message}"\n\nI found ${contextUsed.length} memory item(s) relevant to your message. Add OPENAI_API_KEY to .env for real AI responses.`;
    }

    // 4. Save the conversation turn as an event
    await mem.write({
      type: "event",
      payload: {
        title: `Chat: ${message.slice(0, 60)}`,
        description: `User: ${message}\nAI: ${reply.slice(0, 200)}`,
        occurredAt: new Date().toISOString(),
        tags: ["chat", "conversation"],
      },
    }).catch(() => {}); // non-fatal

    return c.json({ reply, contextUsed });
  } catch (err) {
    console.error(err);
    return c.json({ error: String(err) }, 500);
  }
});

// Save a memory object directly from the UI
app.post("/api/memory", async (c) => {
  try {
    const body = await c.req.json<{ type: string; payload: Record<string, unknown> }>();
    const result = await mem.write({ type: body.type as never, payload: body.payload });
    return c.json(result, 201);
  } catch (err) {
    return c.json({ error: String(err) }, 500);
  }
});

console.log(`\nMemoryOS Chat UI → http://localhost:${PORT}`);
console.log(`MemoryOS Node    → ${NODE_URL}`);
console.log(`User ID          → ${config.userId}`);
console.log(`OpenAI           → ${openai ? "connected" : "not configured (echo mode)"}\n`);

export default { port: PORT, fetch: app.fetch };
