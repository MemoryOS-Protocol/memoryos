import "dotenv/config";

function required(key: string): string {
  const val = process.env[key];
  if (!val) throw new Error(`Missing required environment variable: ${key}`);
  return val;
}

function optional(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

export const config = {
  node: {
    name: optional("NODE_NAME", "memoryos-node"),
    env: optional("NODE_ENV", "development"),
    secret: optional("NODE_SECRET", "dev-secret-change-in-production"),
  },
  server: {
    port: parseInt(optional("PORT", "3000"), 10),
    host: optional("HOST", "0.0.0.0"),
    logLevel: optional("LOG_LEVEL", "info"),
  },
  db: {
    url: optional("DATABASE_URL", "file:./memoryos.db"),
  },
  qdrant: {
    url: optional("QDRANT_URL", "http://localhost:6333"),
    apiKey: optional("QDRANT_API_KEY", ""),
    collection: optional("QDRANT_COLLECTION", "memoryos"),
  },
  embeddings: {
    openaiApiKey: optional("OPENAI_API_KEY", ""),
    model: optional("EMBEDDING_MODEL", "text-embedding-3-small"),
    dimensions: parseInt(optional("EMBEDDING_DIMENSIONS", "1536"), 10),
  },
} as const;
