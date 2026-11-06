import fs from "fs";
import path from "path";

const CACHE_BASE_DIR = process.env.VERCEL ? "/tmp" : process.cwd();
const CACHE_FILE_PATH = path.join(CACHE_BASE_DIR, ".youstory-media-cache.json");
const VEO_CACHE_FILE_PATH = path.join(CACHE_BASE_DIR, ".youstory-veo-cache.json");

interface DiskCachePayload {
  tts: Record<string, string>;
  images: Record<string, string>;
}

interface VeoDiskCachePayload {
  videos: Record<string, string>;
}

export function loadPersistentMediaCache(
  ttsCache: Map<string, string>,
  imageCache: Map<string, string>,
  veoVideoCache?: Map<string, string>
): void {
  try {
    if (fs.existsSync(CACHE_FILE_PATH)) {
      const raw = fs.readFileSync(CACHE_FILE_PATH, "utf-8");
      const parsed = JSON.parse(raw) as Partial<DiskCachePayload>;
      if (parsed.tts && typeof parsed.tts === "object") {
        for (const [k, v] of Object.entries(parsed.tts)) {
          if (typeof v === "string") ttsCache.set(k, v);
        }
      }
      if (parsed.images && typeof parsed.images === "object") {
        for (const [k, v] of Object.entries(parsed.images)) {
          if (typeof v === "string") imageCache.set(k, v);
        }
      }
    }
  } catch {
    // Ignore corrupt or missing cache file gracefully
  }

  if (veoVideoCache) {
    try {
      if (fs.existsSync(VEO_CACHE_FILE_PATH)) {
        const rawVeo = fs.readFileSync(VEO_CACHE_FILE_PATH, "utf-8");
        const parsedVeo = JSON.parse(rawVeo) as Partial<VeoDiskCachePayload>;
        if (parsedVeo.videos && typeof parsedVeo.videos === "object") {
          for (const [k, v] of Object.entries(parsedVeo.videos)) {
            if (typeof v === "string") veoVideoCache.set(k, v);
          }
        }
      }
    } catch {
      // Ignore corrupt or missing Veo cache file gracefully
    }
  }
}

let saveTimer: NodeJS.Timeout | null = null;
let saveVeoTimer: NodeJS.Timeout | null = null;

export function scheduleSavePersistentMediaCache(
  ttsCache: Map<string, string>,
  imageCache: Map<string, string>
): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      // Keep last 60 TTS entries and 30 3D image entries on disk to keep file fast and compact
      const ttsEntries = Array.from(ttsCache.entries()).slice(-60);
      const imageEntries = Array.from(imageCache.entries()).slice(-30);
      const payload: DiskCachePayload = {
        tts: Object.fromEntries(ttsEntries),
        images: Object.fromEntries(imageEntries),
      };
      fs.writeFileSync(CACHE_FILE_PATH, JSON.stringify(payload), "utf-8");
    } catch {
      // Ignore write errors gracefully
    }
  }, 1500);
}

export function scheduleSavePersistentVeoCache(
  veoVideoCache: Map<string, string>
): void {
  if (saveVeoTimer) clearTimeout(saveVeoTimer);
  saveVeoTimer = setTimeout(() => {
    try {
      // Keep last 12 Veo MP4 clips on disk so server restarts never lose generated Veo videos
      const videoEntries = Array.from(veoVideoCache.entries()).slice(-12);
      const payload: VeoDiskCachePayload = {
        videos: Object.fromEntries(videoEntries),
      };
      fs.writeFileSync(VEO_CACHE_FILE_PATH, JSON.stringify(payload), "utf-8");
    } catch {
      // Ignore write errors gracefully
    }
  }, 1500);
}

