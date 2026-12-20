import * as SecureStore from "expo-secure-store";

const INDEX_KEY = "vital_offline_ev_index";
const CHUNK_SIZE = 1800; // Stay safely under SecureStore's 2048-byte per-key limit

export type UtensilPreset = "small_katori" | "medium_bowl" | "large_bowl";
export type CookingRichness = "home_light" | "standard" | "restaurant_rich";

export interface QueuedEvidenceItem {
  id: string;
  activityType: string;
  imageBase64: string;
  createdAt: string;
  bowlMode?: "basic" | "intermediate" | "advanced";
  utensilPreset?: UtensilPreset;
  cookingRichness?: CookingRichness;
  waterMl?: number;
}

function metaKey(id: string): string {
  return `vital_offline_ev_${id}_count`;
}

function chunkKey(id: string, index: number): string {
  return `vital_offline_ev_${id}_c_${index}`;
}

async function readIndex(): Promise<string[]> {
  try {
    const raw = await SecureStore.getItemAsync(INDEX_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

async function writeIndex(ids: string[]): Promise<void> {
  await SecureStore.setItemAsync(INDEX_KEY, JSON.stringify(ids));
}

async function readItemById(id: string): Promise<QueuedEvidenceItem | null> {
  try {
    const countStr = await SecureStore.getItemAsync(metaKey(id));
    if (!countStr) return null;
    const count = parseInt(countStr, 10);
    if (!Number.isFinite(count) || count <= 0) return null;

    const chunks: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const part = await SecureStore.getItemAsync(chunkKey(id, i));
      if (part == null) return null;
      chunks.push(part);
    }
    return JSON.parse(chunks.join("")) as QueuedEvidenceItem;
  } catch {
    return null;
  }
}

async function deleteItemKeys(id: string): Promise<void> {
  const countStr = await SecureStore.getItemAsync(metaKey(id)).catch(() => null);
  const count = countStr ? parseInt(countStr, 10) : 0;
  if (Number.isFinite(count) && count > 0) {
    for (let i = 0; i < count; i += 1) {
      await SecureStore.deleteItemAsync(chunkKey(id, i)).catch(() => {});
    }
  }
  await SecureStore.deleteItemAsync(metaKey(id)).catch(() => {});
}

export async function enqueueEvidence(
  item: Omit<QueuedEvidenceItem, "id" | "createdAt">
): Promise<QueuedEvidenceItem> {
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const entry: QueuedEvidenceItem = {
    ...item,
    id,
    createdAt: new Date().toISOString(),
  };

  const serialized = JSON.stringify(entry);
  const totalChunks = Math.max(1, Math.ceil(serialized.length / CHUNK_SIZE));
  for (let i = 0; i < totalChunks; i += 1) {
    const slice = serialized.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    await SecureStore.setItemAsync(chunkKey(id, i), slice);
  }
  await SecureStore.setItemAsync(metaKey(id), String(totalChunks));

  const ids = await readIndex();
  await writeIndex([...ids.filter((x) => x !== id), id]);
  return entry;
}

export async function listQueuedEvidence(): Promise<QueuedEvidenceItem[]> {
  const ids = await readIndex();
  const items: QueuedEvidenceItem[] = [];
  for (const id of ids) {
    const item = await readItemById(id);
    if (item) items.push(item);
  }
  return items;
}

export async function removeQueuedEvidence(id: string): Promise<void> {
  await deleteItemKeys(id);
  const ids = await readIndex();
  await writeIndex(ids.filter((x) => x !== id));
}
