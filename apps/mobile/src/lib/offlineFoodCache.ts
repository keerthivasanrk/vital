import * as SecureStore from "expo-secure-store";
import { vitalClient } from "@/src/lib/api";
import type { OfflineCatalogPayload } from "@/src/lib/api/fitnessNutritionPhase3Types";

const META_KEY = "vital_offline_food_catalog_meta";
const CHUNK_PREFIX = "vital_offline_food_catalog_c_";
const CHUNK_SIZE = 1800; // Keep chunks safely under SecureStore's 2048-byte key limit

interface CatalogMeta {
  readonly version: string;
  readonly totalChunks: number;
  readonly savedAt: string;
}

let memoryCatalog: OfflineCatalogPayload | null = null;

function chunkKey(index: number): string {
  return `${CHUNK_PREFIX}${index}`;
}

async function readMeta(): Promise<CatalogMeta | null> {
  try {
    const raw = await SecureStore.getItemAsync(META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CatalogMeta>;
    if (
      typeof parsed.version !== "string" ||
      typeof parsed.totalChunks !== "number" ||
      !Number.isFinite(parsed.totalChunks) ||
      parsed.totalChunks <= 0
    ) {
      return null;
    }
    return {
      version: parsed.version,
      totalChunks: parsed.totalChunks,
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : "",
    };
  } catch {
    return null;
  }
}

async function deleteTrailingChunks(fromIndex: number, toExclusive: number): Promise<void> {
  for (let i = fromIndex; i < toExclusive; i += 1) {
    await SecureStore.deleteItemAsync(chunkKey(i)).catch(() => {});
  }
}

export function getCachedOfflineCatalog(): OfflineCatalogPayload | null {
  return memoryCatalog;
}

export async function saveOfflineCatalog(
  catalog: OfflineCatalogPayload
): Promise<OfflineCatalogPayload> {
  memoryCatalog = catalog;
  const prevMeta = await readMeta();
  const serialized = JSON.stringify(catalog);
  const totalChunks = Math.max(1, Math.ceil(serialized.length / CHUNK_SIZE));

  for (let i = 0; i < totalChunks; i += 1) {
    const slice = serialized.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    await SecureStore.setItemAsync(chunkKey(i), slice);
  }

  const nextMeta: CatalogMeta = {
    version: catalog.version,
    totalChunks,
    savedAt: new Date().toISOString(),
  };
  await SecureStore.setItemAsync(META_KEY, JSON.stringify(nextMeta));

  if (prevMeta && prevMeta.totalChunks > totalChunks) {
    await deleteTrailingChunks(totalChunks, prevMeta.totalChunks);
  }
  return catalog;
}

export async function loadOfflineCatalog(options?: {
  readonly bypassMemory?: boolean;
}): Promise<OfflineCatalogPayload | null> {
  if (memoryCatalog && !options?.bypassMemory) {
    return memoryCatalog;
  }
  const meta = await readMeta();
  if (!meta) {
    return null;
  }
  try {
    const chunks: string[] = [];
    for (let i = 0; i < meta.totalChunks; i += 1) {
      const part = await SecureStore.getItemAsync(chunkKey(i));
      if (part == null) return null;
      chunks.push(part);
    }
    const parsed = JSON.parse(chunks.join("")) as OfflineCatalogPayload;
    if (!parsed || !Array.isArray(parsed.foods) || typeof parsed.version !== "string") {
      return null;
    }
    memoryCatalog = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export async function syncOfflineCatalogIfStale(
  fetcher: () => Promise<OfflineCatalogPayload> = () => vitalClient.getOfflineCatalog()
): Promise<OfflineCatalogPayload | null> {
  const cached = await loadOfflineCatalog();
  try {
    const remote = await fetcher();
    if (cached && cached.version === remote.version) {
      memoryCatalog = cached;
      return cached;
    }
    return await saveOfflineCatalog(remote);
  } catch (err) {
    if (cached) {
      return cached;
    }
    throw err;
  }
}

export async function clearOfflineCatalogCache(): Promise<void> {
  const meta = await readMeta();
  memoryCatalog = null;
  if (meta) {
    await deleteTrailingChunks(0, meta.totalChunks);
  }
  await SecureStore.deleteItemAsync(META_KEY).catch(() => {});
}
