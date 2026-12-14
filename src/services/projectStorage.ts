import { YouStoryProduction } from "../data/initialProjects";

const DB_NAME = "youstory_enchanted_studio_db";
const STORE_NAME = "productions_store";
const KEY_NAME = "saved_projects_v1";

export const STUDIO_STORAGE_ERROR_EVENT = "studio-storage:persist-error";

export interface ProjectPersistenceResult {
  ok: boolean;
  quotaExceeded: boolean;
  aborted: boolean;
  transientBlobProjectIds: string[];
  error?: string;
}

function isQuotaExceededDomError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as { name?: string; code?: number; message?: string };
  const name = String(anyErr.name || "");
  const msg = String(anyErr.message || "").toLowerCase();
  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    anyErr.code === 22 ||
    anyErr.code === 1014 ||
    msg.includes("quota")
  );
}

function dispatchStoragePersistenceError(result: ProjectPersistenceResult): void {
  if (typeof window === "undefined" || result.ok) return;
  try {
    window.dispatchEvent(
      new CustomEvent<ProjectPersistenceResult>(STUDIO_STORAGE_ERROR_EVENT, {
        detail: result,
      })
    );
  } catch {}
}

function openStudioDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, 1);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error || new Error("Falha ao abrir IndexedDB do estúdio."));
    req.onblocked = () =>
      reject(new Error("IndexedDB bloqueado por outra conexão pendente."));
  });
}

export async function loadSavedProjectsFromDB(): Promise<
  YouStoryProduction[] | null
> {
  let db: IDBDatabase | null = null;
  try {
    db = await openStudioDB();
    return await new Promise<YouStoryProduction[] | null>((resolve) => {
      let settled = false;
      const finish = (val: YouStoryProduction[] | null) => {
        if (settled) return;
        settled = true;
        try {
          db?.close();
        } catch {}
        resolve(val);
      };

      try {
        const tx = db!.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const getReq = store.get(KEY_NAME);
        getReq.onsuccess = () => {
          const res = getReq.result;
          finish(Array.isArray(res) ? res : null);
        };
        getReq.onerror = () => finish(null);
        tx.onabort = () => finish(null);
        tx.onerror = () => finish(null);
      } catch {
        finish(null);
      }
    });
  } catch {
    try {
      db?.close();
    } catch {}
    return null;
  }
}

let dbSaveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingScheduledProjects: YouStoryProduction[] | null = null;
let writeQueueChain: Promise<ProjectPersistenceResult> = Promise.resolve({
  ok: true,
  quotaExceeded: false,
  aborted: false,
  transientBlobProjectIds: [],
});

export function cancelScheduledProjectsSave(): void {
  if (dbSaveTimer) {
    clearTimeout(dbSaveTimer);
    dbSaveTimer = null;
  }
  pendingScheduledProjects = null;
}

async function executeSingleIndexedDBWrite(
  projects: YouStoryProduction[]
): Promise<ProjectPersistenceResult> {
  const transientBlobProjectIds: string[] = [];
  const serializable = projects.map((p) => {
    const url = p.compiledVideoUrl;
    if (url && !url.startsWith("data:")) {
      transientBlobProjectIds.push(p.id);
    }
    return {
      ...p,
      // IndexedDB only persists data: URLs across browser sessions; transient blob: URLs remain alive in React memory
      compiledVideoUrl: url?.startsWith("data:") ? url : undefined,
    };
  });

  let db: IDBDatabase | null = null;
  try {
    db = await openStudioDB();
    const txResult = await new Promise<ProjectPersistenceResult>((resolve) => {
      let settled = false;
      const finalize = (res: ProjectPersistenceResult) => {
        if (settled) return;
        settled = true;
        try {
          db?.close();
        } catch {}
        resolve(res);
      };

      let tx: IDBTransaction;
      try {
        tx = db!.transaction(STORE_NAME, "readwrite");
      } catch (txErr: any) {
        const quota = isQuotaExceededDomError(txErr);
        finalize({
          ok: false,
          quotaExceeded: quota,
          aborted: false,
          transientBlobProjectIds,
          error:
            txErr?.message ||
            "Não foi possível iniciar a transação de gravação no IndexedDB.",
        });
        return;
      }

      let requestError: unknown = null;

      tx.oncomplete = () => {
        finalize({
          ok: true,
          quotaExceeded: false,
          aborted: false,
          transientBlobProjectIds,
        });
      };

      tx.onabort = () => {
        const rawErr = tx.error || requestError;
        const quota = isQuotaExceededDomError(rawErr);
        finalize({
          ok: false,
          quotaExceeded: quota,
          aborted: true,
          transientBlobProjectIds,
          error: quota
            ? "Quota de armazenamento local (IndexedDB) excedida ao gravar projetos."
            : (rawErr as any)?.message ||
              "Transação do IndexedDB abortada antes da conclusão.",
        });
      };

      tx.onerror = () => {
        const rawErr = tx.error || requestError;
        const quota = isQuotaExceededDomError(rawErr);
        finalize({
          ok: false,
          quotaExceeded: quota,
          aborted: false,
          transientBlobProjectIds,
          error: quota
            ? "Quota de armazenamento local (IndexedDB) excedida ao gravar projetos."
            : (rawErr as any)?.message ||
              "Erro de escrita na transação do IndexedDB.",
        });
      };

      try {
        const store = tx.objectStore(STORE_NAME);
        const putReq = store.put(serializable, KEY_NAME);
        putReq.onerror = () => {
          requestError = putReq.error;
        };
      } catch (putErr: any) {
        requestError = putErr;
        const quota = isQuotaExceededDomError(putErr);
        try {
          tx.abort();
        } catch {}
        finalize({
          ok: false,
          quotaExceeded: quota,
          aborted: true,
          transientBlobProjectIds,
          error:
            putErr?.message || "Falha ao gravar registo de projetos no IndexedDB.",
        });
      }
    });

    if (!txResult.ok) {
      dispatchStoragePersistenceError(txResult);
    }
    return txResult;
  } catch (openErr: any) {
    try {
      db?.close();
    } catch {}
    const quota = isQuotaExceededDomError(openErr);
    const failed: ProjectPersistenceResult = {
      ok: false,
      quotaExceeded: quota,
      aborted: false,
      transientBlobProjectIds,
      error:
        openErr?.message ||
        "Não foi possível aceder ao armazenamento local IndexedDB.",
    };
    dispatchStoragePersistenceError(failed);
    return failed;
  }
}

export function saveProjectsToDB(
  projects: YouStoryProduction[]
): Promise<ProjectPersistenceResult> {
  // Cancel any stale debounced snapshot because a newer explicit write is now queued
  cancelScheduledProjectsSave();
  const nextWrite = writeQueueChain
    .catch(() => undefined)
    .then(() => executeSingleIndexedDBWrite(projects));
  writeQueueChain = nextWrite;
  return nextWrite;
}

export function scheduleSaveProjectsToDB(
  projects: YouStoryProduction[],
  debounceMs = 650
): void {
  pendingScheduledProjects = projects;
  if (dbSaveTimer) clearTimeout(dbSaveTimer);
  dbSaveTimer = setTimeout(() => {
    dbSaveTimer = null;
    const snapshot = pendingScheduledProjects;
    pendingScheduledProjects = null;
    if (snapshot) {
      void saveProjectsToDB(snapshot);
    }
  }, debounceMs);
}

export function flushScheduledProjectsToDB(
  fallbackProjects?: YouStoryProduction[]
): Promise<ProjectPersistenceResult> {
  const snapshotToFlush = pendingScheduledProjects ?? fallbackProjects;
  cancelScheduledProjectsSave();
  if (!snapshotToFlush) {
    return writeQueueChain;
  }
  return saveProjectsToDB(snapshotToFlush);
}
