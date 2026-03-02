/**
 * MemoryOS × OpenAI — inject persistent user memory into every conversation.
 *
 * Pattern:
 *   1. Load relevant memory from MemoryOS as context
 *   2. Inject it into the system prompt
 *   3. After the response, save anything worth remembering
 *
 * Install:
 *   npm install openai @memoryos-protocol/sdk
 *
 * Run:
 *   OPENAI_API_KEY=sk-... bun examples/openai/with-memory.ts
 */

import OpenAI from "openai";
import {
  generateKeypair,
  createAccount,
  grantPermission,
  connect,
  type NodeConfig,
  type QueryResult,
} from "@memoryos-protocol/sdk";

const NODE_URL = process.env.MEMORYOS_NODE_URL ?? "http://localhost:3000";
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ── Memory-aware chat function ─────────────────────────────────────────────────

/**
 * Build a system prompt enriched with the user's relevant memory.
 * Pass the memory context to any OpenAI call — GPT-4, o1, anything.
 */
async function buildMemoryContext(
  mem: ReturnType<typeof connect>,
  userMessage: string
): Promise<string> {
  const results = await mem.query(userMessage, { limit: 5, minImportance: 0.4 });

  if (results.length === 0) {
    return "You are a helpful assistant. You have no previous context about this user yet.";
  }

  const memoryLines = results
    .map((r: QueryResult) => {
      const p = r.memoryObject.payload as Record<string, unknown>;
      const summary =
        (p.statement as string) ??
        (p.description as string) ??
        `${p.key}: ${p.value}` ??
        JSON.stringify(p).slice(0, 100);
      return `- [${r.memoryObject.type}] ${summary}`;
    })
    .join("\n");

  return `You are a helpful assistant. You know the following about this user:\n\n${memoryLines}\n\nUse this context naturally in your responses.`;
}

/**
 * After a conversation turn, save anything the user mentioned that's worth keeping.
 * In production this would be an LLM call to extract facts — here we use simple heuristics.
 */
async function saveConversationMemory(
  mem: ReturnType<typeof connect>,
  userMessage: string,
  _assistantResponse: string
): Promise<void> {
  // Save the conversation as an event
  await mem.write({
    type: "event",
    payload: {
      title: `Conversation: ${userMessage.slice(0, 60)}`,
      description: userMessage,
      occurredAt: new Date().toISOString(),
      tags: ["conversation"],
    },
  });
}

// ── Example conversation ───────────────────────────────────────────────────────

async function main() {
  // First-run setup
  const keypair = generateKeypair();
  await createAccount(NODE_URL, keypair);
  const grant = await grantPermission(NODE_URL, keypair, {
    agentId: "openai-demo",
    scopes: ["read:*", "write:*"],
  });

  const config: NodeConfig = {
    nodeUrl: NODE_URL,
    userId: keypair.userId,
    privateKey: keypair.privateKey,
    grantId: grant.grantId,
    agentId: "openai-demo",
  };
  const mem = connect(config);

  // Pre-populate some memory so the demo is interesting
  await mem.write({
    type: "profile",
    payload: { name: "Ethan", occupation: "Founder", language: "en" },
  });
  await mem.write({
    type: "preference",
    payload: { category: "code", key: "language", value: "TypeScript", description: "Preferred over Python" },
  });
  await mem.write({
    type: "fact",
    payload: {
      statement: "Currently building a company called MemoryOS",
      confidence: 1.0,
      source: "user_asserted",
      tags: ["work", "startup"],
    },
  });

  // ── Turn 1 ─────────────────────────────────────────────────────────────────

  const userMessage1 = "What programming language should I use for my new project?";
  const systemPrompt1 = await buildMemoryContext(mem, userMessage1);

  const response1 = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: systemPrompt1 },
      { role: "user", content: userMessage1 },
    ],
  });

  const reply1 = response1.choices[0].message.content ?? "";
  console.log("User:", userMessage1);
  console.log("AI:", reply1);
  console.log();

  await saveConversationMemory(mem, userMessage1, reply1);

  // ── Turn 2 ─────────────────────────────────────────────────────────────────

  const userMessage2 = "I just shipped version 0.1.0 today!";
  const systemPrompt2 = await buildMemoryContext(mem, userMessage2);

  const response2 = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: systemPrompt2 },
      { role: "user", content: userMessage2 },
    ],
  });

  const reply2 = response2.choices[0].message.content ?? "";
  console.log("User:", userMessage2);
  console.log("AI:", reply2);

  // Save the milestone
  await mem.write({
    type: "event",
    payload: {
      title: "Shipped MemoryOS v0.1.0",
      description: reply2,
      occurredAt: new Date().toISOString(),
      outcome: "success",
      tags: ["milestone", "work"],
    },
  });

  console.log("\nMemory saved. Next session will know about the v0.1.0 launch.");
}

main().catch(console.error);
