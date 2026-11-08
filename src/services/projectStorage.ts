import { YouStoryProduction } from "../data/initialProjects";

const DB_NAME = "youstory_enchanted_studio_db";
const STORE_NAME = "productions_store";
const KEY_NAME = "saved_projects_v1";

function openStudioDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSavedProjectsFromDB(): Promise<
  YouStoryProduction[] | null
> {
  try {
    const db = await openStudioDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(KEY_NAME);
      getReq.onsuccess = () => {
        const res = getReq.result;
        if (Array.isArray(res)) {
          resolve(res);
        } else {
          resolve(null);
        }
      };
      getReq.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveProjectsToDB(
  projects: YouStoryProduction[]
): Promise<void> {
  try {
    const db = await openStudioDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      // Strip transient blob: URLs (compiledVideoUrl) while keeping all data: base64 URLs (veoVideoUrl, sceneImageUrl, audioUrl)
      const serializable = projects.map((p) => ({
        ...p,
        compiledVideoUrl: p.compiledVideoUrl?.startsWith("data:")
          ? p.compiledVideoUrl
          : undefined,
      }));
      store.put(serializable, KEY_NAME);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage quota errors gracefully
  }
}

let dbSaveTimer: ReturnType<typeof setTimeout> | null = null;

export function scheduleSaveProjectsToDB(
  projects: YouStoryProduction[],
  debounceMs = 650
): void {
  if (dbSaveTimer) clearTimeout(dbSaveTimer);
  dbSaveTimer = setTimeout(() => {
    dbSaveTimer = null;
    saveProjectsToDB(projects);
  }, debounceMs);
}

