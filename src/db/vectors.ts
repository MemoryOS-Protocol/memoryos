/**
 * Qdrant vector store adapter — semantic memory retrieval.
 *
 * Each memory object (except embeddings) gets a vector stored in Qdrant.
 * The payload stored alongside the vector is just the memory object ID,
 * so we can fetch the full object from SQLite after ranking.
 */

import { QdrantClient } from "@qdrant/js-client-rest";
import OpenAI from "openai";
import { config } from "../config.js";

let _qdrant: QdrantClient | null = null;
let _openai: OpenAI | null = null;

export function getQdrant(): QdrantClient {
  if (!_qdrant) {
    _qdrant = new QdrantClient({
      url: config.qdrant.url,
      apiKey: config.qdrant.apiKey || undefined,
    });
  }
  return _qdrant;
}

function getOpenAI(): OpenAI {
  if (!_openai) {
    _openai = new OpenAI({ apiKey: config.embeddings.openaiApiKey });
  }
  return _openai;
}

export async function initVectorStore(): Promise<void> {
  const qdrant = getQdrant();

  const collections = await qdrant.getCollections();
  const exists = collections.collections.some(
    (c) => c.name === config.qdrant.collection
  );

  if (!exists) {
    await qdrant.createCollection(config.qdrant.collection, {
      vectors: {
        size: config.embeddings.dimensions,
        distance: "Cosine",
      },
    });
  }
}

/** Embed text using OpenAI. Falls back to a zero vector if no API key set. */
export async function embedText(text: string): Promise<number[]> {
  if (!config.embeddings.openaiApiKey) {
    // Return a deterministic zero vector for dev/testing without an API key
    return new Array(config.embeddings.dimensions).fill(0);
  }

  const openai = getOpenAI();
  const response = await openai.embeddings.create({
    model: config.embeddings.model,
    input: text,
  });
  return response.data[0].embedding;
}

/** Store a vector for a memory object. */
export async function upsertVector(
  memoryObjectId: string,
  userId: string,
  text: string,
  type: string
): Promise<void> {
  const qdrant = getQdrant();
  const vector = await embedText(text);

  await qdrant.upsert(config.qdrant.collection, {
    points: [
      {
        id: memoryObjectId,
        vector,
        payload: { userId, type, memoryObjectId },
      },
    ],
  });
}

/** Delete a vector when a memory object is removed. */
export async function deleteVector(memoryObjectId: string): Promise<void> {
  const qdrant = getQdrant();
  await qdrant.delete(config.qdrant.collection, {
    points: [memoryObjectId],
  });
}

export interface VectorSearchResult {
  memoryObjectId: string;
  score: number;
}

/** Semantic search: embed the query and find nearest memory objects for a user. */
export async function semanticSearch(params: {
  userId: string;
  query: string;
  types?: string[];
  limit?: number;
}): Promise<VectorSearchResult[]> {
  const qdrant = getQdrant();
  const queryVector = await embedText(params.query);

  const filter: Record<string, unknown> = {
    must: [{ key: "userId", match: { value: params.userId } }],
  };

  if (params.types && params.types.length > 0) {
    filter.must = [
      ...(filter.must as unknown[]),
      { key: "type", match: { any: params.types } },
    ];
  }

  const results = await qdrant.search(config.qdrant.collection, {
    vector: queryVector,
    limit: params.limit ?? 10,
    filter,
    with_payload: true,
  });

  return results.map((r) => ({
    memoryObjectId: r.payload?.memoryObjectId as string,
    score: r.score,
  }));
}
