import { Redis } from "@upstash/redis";
import type { QueueItem } from "./models";

let client: Redis | null = null;

function getRedis(): Redis {
  if (client) return client;
  // Vercel's Upstash integration injects either UPSTASH_* or KV_* names.
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    throw new Error("Upstash Redis env vars are not set (UPSTASH_REDIS_REST_URL / _TOKEN)");
  }
  client = new Redis({ url, token });
  return client;
}

const ZKEY = "queue:index";
const itemKey = (id: string) => `queue:item:${id}`;

export type NewQueueItem = Omit<QueueItem, "id" | "added_at">;

export async function addToQueue(input: NewQueueItem): Promise<QueueItem> {
  const redis = getRedis();
  const id = crypto.randomUUID();
  const item: QueueItem = { ...input, id, added_at: new Date().toISOString() };
  await redis.set(itemKey(id), item);
  await redis.zadd(ZKEY, { score: Date.now(), member: id });
  return item;
}

function uint(v: unknown): number {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// Fill defaults for fields that may be absent on items created before the
// schema was extended, so the API always returns a complete QueueItem.
function normalize(x: Partial<QueueItem> & { id: string }): QueueItem {
  return {
    id: x.id,
    name: x.name ?? "",
    email: x.email ?? "",
    luxury_frames: uint(x.luxury_frames),
    minimal_frames: uint(x.minimal_frames),
    all_prints: uint(x.all_prints),
    free_prints: uint(x.free_prints),
    external_print: uint(x.external_print),
    additional_time: uint(x.additional_time),
    deposit: uint(x.deposit) >= 1 ? 1 : 0,
    note: x.note ?? "",
    added_at: x.added_at ?? new Date(0).toISOString(),
  };
}

export async function listQueue(): Promise<QueueItem[]> {
  const redis = getRedis();
  const ids = await redis.zrange<string[]>(ZKEY, 0, -1);
  if (!ids.length) return [];
  const items = await redis.mget<QueueItem[]>(...ids.map(itemKey));
  return items.filter((x): x is QueueItem => x != null).map(normalize);
}

export async function removeFromQueue(id: string): Promise<void> {
  const redis = getRedis();
  await redis.zrem(ZKEY, id);
  await redis.del(itemKey(id));
}

export type QueuePatch = Partial<Omit<QueueItem, "id" | "added_at">>;

export async function updateQueueItem(id: string, patch: QueuePatch): Promise<QueueItem | null> {
  const redis = getRedis();
  const current = await redis.get<QueueItem>(itemKey(id));
  if (!current) return null;
  const updated: QueueItem = { ...current, ...patch, id: current.id, added_at: current.added_at };
  await redis.set(itemKey(id), updated);
  return updated;
}
