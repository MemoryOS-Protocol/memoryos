/**
 * MemoryOS × LangChain — persistent, portable chat memory.
 *
 * Drop MemoryOSChatMessageHistory into any LangChain chain as a replacement
 * for InMemoryChatMessageHistory or RedisChatMessageHistory.
 *
 * Key difference: memory persists across sessions, is portable between nodes,
 * and is cryptographically owned by the user.
 *
 * Install:
 *   npm install @langchain/core @memoryos-protocol/sdk
 *
 * Usage:
 *   See the example at the bottom of this file.
 */

import { BaseChatMessageHistory } from "@langchain/core/chat_history";
import { BaseMessage, HumanMessage, AIMessage } from "@langchain/core/messages";
import {
  connect,
  createAccount,
  grantPermission,
  generateKeypair,
  type NodeConfig,
  type QueryResult,
} from "@memoryos-protocol/sdk";

// ── MemoryOSChatMessageHistory ─────────────────────────────────────────────────

export interface MemoryOSHistoryConfig extends NodeConfig {
  /** Tag all messages with this session ID so they can be retrieved together. */
  readonly sessionId: string;
}

/**
 * LangChain-compatible chat history backed by a MemoryOS node.
 * Stores each message as an `event` memory object, tagged with the session ID.
 * Retrieves history via semantic query, ordered by recency.
 */
export class MemoryOSChatMessageHistory extends BaseChatMessageHistory {
  lc_namespace = ["memoryos", "chat_histories"];

  private readonly mem: ReturnType<typeof connect>;
  private readonly sessionId: string;

  constructor(config: MemoryOSHistoryConfig) {
    super();
    this.mem = connect(config);
    this.sessionId = config.sessionId;
  }

  /** Fetch all messages for this session, oldest first. */
  async getMessages(): Promise<BaseMessage[]> {
    const results = await this.mem.list({ type: "event", limit: 200 });

    const sessionMessages = results
      .filter((r: QueryResult) => {
        const p = r.memoryObject.payload as { tags?: string[] };
        return p.tags?.includes(`session:${this.sessionId}`) ?? false;
      })
      .sort((a: QueryResult, b: QueryResult) => {
        const pa = a.memoryObject.payload as { occurredAt?: string };
        const pb = b.memoryObject.payload as { occurredAt?: string };
        return (pa.occurredAt ?? "").localeCompare(pb.occurredAt ?? "");
      });

    return sessionMessages.map((r: QueryResult) => {
      const p = r.memoryObject.payload as { role: string; content: string };
      return p.role === "human"
        ? new HumanMessage(p.content)
        : new AIMessage(p.content);
    });
  }

  async addMessage(message: BaseMessage): Promise<void> {
    const role = message._getType() === "human" ? "human" : "ai";
    const content =
      typeof message.content === "string"
        ? message.content
        : JSON.stringify(message.content);

    await this.mem.write({
      type: "event",
      payload: {
        title: `[${role}] ${content.slice(0, 60)}${content.length > 60 ? "..." : ""}`,
        description: content,
        occurredAt: new Date().toISOString(),
        role,
        content,
        sessionId: this.sessionId,
        tags: [`session:${this.sessionId}`, "chat", role],
      },
    });
  }

  async addUserMessage(message: string): Promise<void> {
    await this.addMessage(new HumanMessage(message));
  }

  async addAIChatMessage(message: string): Promise<void> {
    await this.addMessage(new AIMessage(message));
  }

  /** Soft-delete all messages for this session. */
  async clear(): Promise<void> {
    const results = await this.mem.list({ type: "event", limit: 1000 });
    const sessionMessages = results.filter((r: QueryResult) => {
      const p = r.memoryObject.payload as { tags?: string[] };
      return p.tags?.includes(`session:${this.sessionId}`) ?? false;
    });
    await Promise.all(sessionMessages.map((r: QueryResult) => this.mem.delete(r.memoryObject.id)));
  }
}

// ── Example usage ──────────────────────────────────────────────────────────────

/**
 * Example: Using MemoryOSChatMessageHistory with a LangChain chain.
 *
 * This pattern gives you persistent, portable memory that works with any
 * LangChain model — Claude, GPT-4, Llama, anything with a chat interface.
 */
async function example() {
  const { ChatOpenAI } = await import("@langchain/openai");
  const { RunnableWithMessageHistory } = await import("@langchain/core/runnables");
  const { ChatPromptTemplate, MessagesPlaceholder } = await import("@langchain/core/prompts");

  const NODE_URL = process.env.MEMORYOS_NODE_URL ?? "http://localhost:3000";

  // First-run setup: generate keypair, create account, grant permission
  const keypair = generateKeypair();
  await createAccount(NODE_URL, keypair);
  const grant = await grantPermission(NODE_URL, keypair, {
    agentId: "langchain-demo",
    scopes: ["read:*", "write:*"],
  });

  const nodeConfig: NodeConfig = {
    nodeUrl: NODE_URL,
    userId: keypair.userId,
    privateKey: keypair.privateKey,
    grantId: grant.grantId,
    agentId: "langchain-demo",
  };

  // Build a chain with persistent MemoryOS chat history
  const model = new ChatOpenAI({ model: "gpt-4o-mini" });
  const prompt = ChatPromptTemplate.fromMessages([
    ["system", "You are a helpful assistant."],
    new MessagesPlaceholder("history"),
    ["human", "{input}"],
  ]);

  const chain = prompt.pipe(model);

  const chainWithHistory = new RunnableWithMessageHistory({
    runnable: chain,
    getMessageHistory: (sessionId: string) =>
      new MemoryOSChatMessageHistory({ ...nodeConfig, sessionId }),
    inputMessagesKey: "input",
    historyMessagesKey: "history",
  });

  // Chat — history is persisted to your MemoryOS node after each turn
  const config = { configurable: { sessionId: "demo-session-1" } };

  const resp1 = await chainWithHistory.invoke({ input: "My name is Ethan and I build AI tools." }, config);
  console.log("AI:", resp1.content);

  const resp2 = await chainWithHistory.invoke({ input: "What did I tell you my name was?" }, config);
  console.log("AI:", resp2.content);
  // → "You told me your name is Ethan."
  //   Memory persisted to MemoryOS. Works across restarts. Portable to any node.
}

example().catch(console.error);
