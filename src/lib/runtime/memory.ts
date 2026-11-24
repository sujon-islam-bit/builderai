import "server-only";

import type Anthropic from "@anthropic-ai/sdk";

type Thread = Anthropic.Beta.BetaMessageParam[];

/**
 * The full Claude thread — text, tool calls, and thinking blocks — for one
 * agent node inside one conversation.
 *
 * The interface is tiny on purpose: swap `InMemoryMemoryStore` for a Redis or
 * Postgres store later without touching the runtime. Threads are append-only
 * because Claude binds thinking blocks to the exact history that produced
 * them — rewriting a thread mid-run would break the next request.
 */

export interface MemoryStore {
  load(conversationId: string, agentNodeId: string): Promise<Thread | null>;
  save(conversationId: string, agentNodeId: string, thread: Thread): Promise<void>;
  clear(conversationId: string): Promise<void>;
}

const MAX_THREADS = 1000;
const TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

/**
 * Process-local memory with LRU eviction and a TTL. Good for development and
 * single-instance deploys. When a thread is evicted (or the server restarts)
 * the runtime falls back to the conversation history saved in the database.
 */
export class InMemoryMemoryStore implements MemoryStore {
  private threads = new Map<string, { thread: Thread; savedAt: number }>();

  private key(conversationId: string, agentNodeId: string) {
    return `${conversationId}::${agentNodeId}`;
  }

  async load(conversationId: string, agentNodeId: string) {
    const key = this.key(conversationId, agentNodeId);
    const entry = this.threads.get(key);
    if (!entry) return null;
    if (Date.now() - entry.savedAt > TTL_MS) {
      this.threads.delete(key);
      return null;
    }
    // Refresh LRU position
    this.threads.delete(key);
    this.threads.set(key, entry);
    return structuredClone(entry.thread);
  }

  async save(conversationId: string, agentNodeId: string, thread: Thread) {
    const key = this.key(conversationId, agentNodeId);
    this.threads.delete(key);
    this.threads.set(key, { thread: structuredClone(thread), savedAt: Date.now() });
    while (this.threads.size > MAX_THREADS) {
      const oldest = this.threads.keys().next().value;
      if (oldest === undefined) break;
      this.threads.delete(oldest);
    }
  }

  async clear(conversationId: string) {
    for (const key of this.threads.keys()) {
      if (key.startsWith(`${conversationId}::`)) this.threads.delete(key);
    }
  }
}

// Survive Next.js hot reloads in development.
const globalForMemory = globalThis as unknown as { builderAiMemory?: MemoryStore };
export const memoryStore: MemoryStore = globalForMemory.builderAiMemory ?? new InMemoryMemoryStore();
globalForMemory.builderAiMemory = memoryStore;
