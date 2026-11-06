import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/youtube",
];

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));

const SESSION_TOKEN_KEY = "youstory_yt_access_token";
const SESSION_TOKEN_TS_KEY = "youstory_yt_token_ts";
const TOKEN_VALIDITY_MS = 50 * 60 * 1000; // 50 minutes

const loadStoredAccessToken = (): string | null => {
  try {
    const token = sessionStorage.getItem(SESSION_TOKEN_KEY);
    const ts = Number(sessionStorage.getItem(SESSION_TOKEN_TS_KEY) || "0");
    if (token && ts && Date.now() - ts < TOKEN_VALIDITY_MS) {
      return token;
    }
  } catch {}
  return null;
};

const saveStoredAccessToken = (token: string | null) => {
  try {
    if (token) {
      sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      sessionStorage.setItem(SESSION_TOKEN_TS_KEY, String(Date.now()));
    } else {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
      sessionStorage.removeItem(SESSION_TOKEN_TS_KEY);
    }
  } catch {}
};

let isSigningIn = false;
let cachedAccessToken: string | null = loadStoredAccessToken();

export const initYouTubeAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (!cachedAccessToken) {
        cachedAccessToken = loadStoredAccessToken();
      }
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      saveStoredAccessToken(null);
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleYouTubeSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        "Não foi possível obter o token de acesso do YouTube via Google Auth."
      );
    }

    cachedAccessToken = credential.accessToken;
    saveStoredAccessToken(cachedAccessToken);
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const logoutYouTube = async () => {
  await auth.signOut();
  cachedAccessToken = null;
  saveStoredAccessToken(null);
};

export interface YouTubeChannelInfo {
  id: string;
  title: string;
  subscriberCount: string;
  videoCount: string;
  thumbnailUrl: string;
}

export const fetchConnectedYouTubeChannel = async (
  accessToken: string
): Promise<YouTubeChannelInfo | null> => {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok) return null;
  const data = await res.json();
  const item = data.items?.[0];
  if (!item) return null;

  return {
    id: item.id,
    title: item.snippet?.title || "Meu Canal YouTube",
    subscriberCount: item.statistics?.subscriberCount || "0",
    videoCount: item.statistics?.videoCount || "0",
    thumbnailUrl: item.snippet?.thumbnails?.default?.url || "",
  };
};

export class YouTubeUploadError extends Error {
  activationUrl?: string;
  constructor(message: string, activationUrl?: string) {
    super(message);
    this.name = "YouTubeUploadError";
    this.activationUrl = activationUrl;
  }
}

// Compresses any thumbnail image to <1MB high-quality JPEG so YouTube's strict 2MB thumbnail limit never rejects it
export const compressThumbnailForYouTube = async (
  imageUrl: string
): Promise<Blob | null> => {
  if (!imageUrl) return null;
  try {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = imageUrl;
    });
    if (!img) return null;

    const maxDim = 1280;
    let targetW = img.naturalWidth || 1280;
    let targetH = img.naturalHeight || 720;
    if (targetW > maxDim || targetH > maxDim) {
      const scale = maxDim / Math.max(targetW, targetH);
      targetW = Math.round(targetW * scale);
      targetH = Math.round(targetH * scale);
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, targetW, targetH);

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (blob) => resolve(blob),
        "image/jpeg",
        0.88
      );
    });
  } catch {
    return null;
  }
};

export const extractYouTubeVideoId = (urlOrId: string): string | null => {
  if (!urlOrId) return null;
  const match =
    urlOrId.match(/[?&]v=([a-zA-Z0-9_-]{11})/) ||
    urlOrId.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/) ||
    urlOrId.match(/shorts\/([a-zA-Z0-9_-]{11})/);
  if (match) return match[1];
  if (/^[a-zA-Z0-9_-]{11}$/.test(urlOrId.trim())) return urlOrId.trim();
  return null;
};

export const uploadCustomThumbnailToYouTube = async (
  accessToken: string,
  videoId: string,
  thumbnailUrl: string
): Promise<{ uploaded: boolean; reason?: string }> => {
  const thumbBlob = await compressThumbnailForYouTube(thumbnailUrl);
  if (!thumbBlob) {
    return { uploaded: false, reason: "Não foi possível preparar a imagem da capa." };
  }

  const res = await fetch(
    `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(
      videoId
    )}&uploadType=media`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "image/jpeg",
      },
      body: thumbBlob,
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    return { uploaded: false, reason: errText };
  }
  return { uploaded: true };
};

// Upload video Blob + full SEO metadata + compressed custom thumbnail directly to the user's YouTube channel
export const uploadApprovedVideoToYouTube = async (params: {
  accessToken: string;
  videoBlob: Blob;
  title: string;
  description: string;
  tags: string[];
  hashtags?: string[];
  privacyStatus: "public" | "unlisted" | "private";
  madeForKids: boolean;
  thumbnailDataUrl?: string;
  publishAt?: string;
}): Promise<{
  videoId: string;
  videoUrl: string;
  thumbnailUploaded: boolean;
}> => {
  const {
    accessToken,
    videoBlob,
    title,
    description,
    tags,
    hashtags = [],
    privacyStatus,
    madeForKids,
    thumbnailDataUrl,
    publishAt,
  } = params;

  const isScheduled = Boolean(publishAt && publishAt.trim().length > 0);
  const scheduledIso = isScheduled
    ? new Date(publishAt!).toISOString()
    : undefined;

  // Build rich SEO description with hashtags included at the bottom
  const cleanHashtags = hashtags
    .map((h) => (h.startsWith("#") ? h.trim() : `#${h.trim()}`))
    .filter(Boolean);
  const hashtagBlock =
    cleanHashtags.length > 0 ? `\n\n${cleanHashtags.join(" ")}` : "";
  const fullDescription = description.includes("#")
    ? description
    : `${description.trim()}${hashtagBlock}`;

  // Clean tags to satisfy YouTube's 500-char total tag limit
  const sanitizedTags: string[] = [];
  let totalTagChars = 0;
  for (const rawTag of tags) {
    const t = rawTag.replace(/#/g, "").trim();
    if (!t) continue;
    if (totalTagChars + t.length + 2 <= 460) {
      sanitizedTags.push(t);
      totalTagChars += t.length + 2;
    }
  }

  const metadata = {
    snippet: {
      title: title.slice(0, 100),
      description: fullDescription.slice(0, 4900),
      tags: sanitizedTags,
      categoryId: "24",
      defaultLanguage: "pt-BR",
      defaultAudioLanguage: "pt-BR",
    },
    status: {
      privacyStatus: isScheduled ? "private" : privacyStatus,
      ...(scheduledIso ? { publishAt: scheduledIso } : {}),
      selfDeclaredMadeForKids: madeForKids,
    },
  };

  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(videoBlob.size),
        "X-Upload-Content-Type": videoBlob.type || "video/webm",
      },
      body: JSON.stringify(metadata),
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text();
    let activationUrl: string | undefined;

    try {
      const errJson = JSON.parse(errText);
      const details = errJson?.error?.details || [];
      for (const d of details) {
        if (d?.metadata?.activationUrl) {
          activationUrl = d.metadata.activationUrl;
          break;
        }
      }
      if (!activationUrl) {
        const match = errText.match(
          /https:\/\/console\.developers\.google\.com\/apis\/api\/youtube\.googleapis\.com\/overview\?project=[0-9a-zA-Z_-]+/
        );
        if (match) activationUrl = match[0];
      }
    } catch {
      const match = errText.match(
        /https:\/\/console\.developers\.google\.com\/apis\/api\/youtube\.googleapis\.com\/overview\?project=[0-9a-zA-Z_-]+/
      );
      if (match) activationUrl = match[0];
    }

    if (activationUrl) {
      throw new YouTubeUploadError(
        "Falta apenas 1 clique para ativar a YouTube Data API v3 no projeto vinculado a este login (20453845251). Clique no botão abaixo para abrir e ativar, aguarde 30 segundos e clique em Publicar novamente!",
        activationUrl
      );
    }

    throw new YouTubeUploadError(
      `Erro ao iniciar upload no YouTube (${initRes.status}): ${errText}`
    );
  }

  const uploadUrl = initRes.headers.get("Location");
  if (!uploadUrl) {
    throw new YouTubeUploadError(
      "O YouTube não retornou a URL de upload resumível."
    );
  }

  const uploadRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": videoBlob.type || "video/webm",
    },
    body: videoBlob,
  });

  if (!uploadRes.ok) {
    const errUpload = await uploadRes.text();
    throw new YouTubeUploadError(`Falha no envio dos bytes do vídeo: ${errUpload}`);
  }

  const uploadedVideo = await uploadRes.json();
  const videoId: string = uploadedVideo.id;

  let thumbnailUploaded = false;
  if (thumbnailDataUrl && videoId) {
    const thumbRes = await uploadCustomThumbnailToYouTube(
      accessToken,
      videoId,
      thumbnailDataUrl
    );
    thumbnailUploaded = thumbRes.uploaded;
  }

  return {
    videoId,
    videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
    thumbnailUploaded,
  };
};

// Updates Title, Description, Hashtags, and Tags directly on an already-published YouTube video
export const updatePublishedVideoSeoOnYouTube = async (params: {
  accessToken: string;
  videoId: string;
  title: string;
  description: string;
  tags: string[];
  hashtags?: string[];
}): Promise<{ updated: boolean; reason?: string }> => {
  const { accessToken, videoId, title, description, tags, hashtags = [] } =
    params;

  const cleanHashtags = hashtags
    .map((h) => (h.startsWith("#") ? h.trim() : `#${h.trim()}`))
    .filter(Boolean);
  const hashtagBlock =
    cleanHashtags.length > 0 ? `\n\n${cleanHashtags.join(" ")}` : "";
  const fullDescription = description.includes("#")
    ? description
    : `${description.trim()}${hashtagBlock}`;

  const sanitizedTags: string[] = [];
  let totalTagChars = 0;
  for (const rawTag of tags) {
    const t = rawTag.replace(/#/g, "").trim();
    if (!t) continue;
    if (totalTagChars + t.length + 2 <= 460) {
      sanitizedTags.push(t);
      totalTagChars += t.length + 2;
    }
  }

  const bodyPayload = {
    id: videoId,
    snippet: {
      title: title.slice(0, 100),
      description: fullDescription.slice(0, 4900),
      tags: sanitizedTags,
      categoryId: "24",
      defaultLanguage: "pt-BR",
      defaultAudioLanguage: "pt-BR",
    },
  };

  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/videos?part=snippet",
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify(bodyPayload),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    return { updated: false, reason: errText };
  }
  return { updated: true };
};

