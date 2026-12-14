import crypto from "crypto";
import type { Express, NextFunction, Request, Response } from "express";

export const STUDIO_COOKIE_NAME_SECURE = "__Host-studio_session";
export const STUDIO_COOKIE_NAME_LOCAL = "studio_session";

const MIN_SESSION_SECRET_LENGTH = 32;
const MIN_SCRYPT_N = 16384; // 2^14
const MAX_SCRYPT_N = 131072; // 2^17
const MIN_SCRYPT_R = 8;
const MAX_SCRYPT_R = 16;
const MIN_SCRYPT_P = 1;
const MAX_SCRYPT_P = 8;
const MAX_SCRYPT_RAM_BYTES = 128 * 1024 * 1024; // 128 MiB hard bound against DoS
const MAX_PASSWORD_LENGTH = 512;
const DEFAULT_TTL_HOURS = 12;
const MIN_TTL_HOURS = 1;
const MAX_TTL_HOURS = 72;
const RATE_LIMIT_MAX_ENTRIES = 2000;

const PLACEHOLDER_SECRETS = new Set([
  "my_session_secret",
  "change_me",
  "replace_me",
  "changeme",
  "your_session_secret_here",
  "studio_session_secret",
]);

export interface ParsedScryptHash {
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
}

export interface StudioShieldConfig {
  configured: boolean;
  reason?: string;
  passwordHash?: ParsedScryptHash;
  sessionSecret?: Buffer;
  ttlSeconds: number;
  sessionVersion: string;
}

export interface VerifiedSession {
  version: number;
  sessionVersion: string;
  iat: number;
  exp: number;
  jti: string;
}

function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

function isValidHex(str: string): boolean {
  return str.length > 0 && str.length % 2 === 0 && /^[0-9a-f]+$/i.test(str);
}

/**
 * Parses and strictly validates a self-contained scrypt hash string:
 *   scrypt$<N>$<r>$<p>$<saltHex>$<hashHex>
 */
export function parseScryptHash(raw?: string): ParsedScryptHash | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/^["']|["']$/g, "");
  const parts = trimmed.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltHex = parts[4];
  const hashHex = parts[5];

  if (!isPowerOfTwo(N) || N < MIN_SCRYPT_N || N > MAX_SCRYPT_N) return null;
  if (!Number.isInteger(r) || r < MIN_SCRYPT_R || r > MAX_SCRYPT_R) return null;
  if (!Number.isInteger(p) || p < MIN_SCRYPT_P || p > MAX_SCRYPT_P) return null;
  if (128 * N * r > MAX_SCRYPT_RAM_BYTES) return null;

  if (!isValidHex(saltHex) || saltHex.length < 32 || saltHex.length > 128) {
    return null;
  }
  if (!isValidHex(hashHex) || hashHex.length < 64 || hashHex.length > 128) {
    return null;
  }

  return {
    N,
    r,
    p,
    salt: Buffer.from(saltHex, "hex"),
    hash: Buffer.from(hashHex, "hex"),
  };
}

/**
 * Evaluates server environment configuration in strict fail-closed mode.
 * Never falls back to hardcoded passwords or default secrets.
 */
export function getStudioShieldConfig(): StudioShieldConfig {
  const ttlRaw = Number(process.env.STUDIO_SESSION_TTL_HOURS);
  const ttlHours =
    Number.isFinite(ttlRaw) &&
    ttlRaw >= MIN_TTL_HOURS &&
    ttlRaw <= MAX_TTL_HOURS
      ? ttlRaw
      : DEFAULT_TTL_HOURS;
  const ttlSeconds = Math.round(ttlHours * 3600);
  const sessionVersion =
    String(process.env.STUDIO_SESSION_VERSION || "1").trim() || "1";

  const parsedHash = parseScryptHash(process.env.STUDIO_ADMIN_PASSWORD_HASH);
  if (!parsedHash) {
    return {
      configured: false,
      reason: "STUDIO_ADMIN_PASSWORD_HASH ausente ou com formato scrypt inválido.",
      ttlSeconds,
      sessionVersion,
    };
  }

  const rawSecret = String(process.env.STUDIO_SESSION_SECRET || "")
    .trim()
    .replace(/^["']|["']$/g, "");
  if (
    rawSecret.length < MIN_SESSION_SECRET_LENGTH ||
    PLACEHOLDER_SECRETS.has(rawSecret.toLowerCase())
  ) {
    return {
      configured: false,
      reason:
        "STUDIO_SESSION_SECRET ausente, placeholder ou inferior a 32 caracteres.",
      ttlSeconds,
      sessionVersion,
    };
  }

  return {
    configured: true,
    passwordHash: parsedHash,
    sessionSecret: Buffer.from(rawSecret, "utf8"),
    ttlSeconds,
    sessionVersion,
  };
}

/**
 * Asynchronous scrypt password verification (non-blocking event loop)
 * with constant-time buffer comparison.
 */
export async function verifyAdminPassword(
  candidatePassword: string,
  parsedHash: ParsedScryptHash
): Promise<boolean> {
  if (
    typeof candidatePassword !== "string" ||
    candidatePassword.length === 0 ||
    candidatePassword.length > MAX_PASSWORD_LENGTH
  ) {
    return false;
  }

  const requiredRam = 128 * parsedHash.N * parsedHash.r;
  const maxmem = Math.max(64 * 1024 * 1024, requiredRam * 2 + 1024 * 1024);

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(
      candidatePassword,
      parsedHash.salt,
      parsedHash.hash.length,
      {
        N: parsedHash.N,
        r: parsedHash.r,
        p: parsedHash.p,
        maxmem,
      },
      (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey);
      }
    );
  });

  if (derived.length !== parsedHash.hash.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, parsedHash.hash);
}

/**
 * Configures Express trust proxy safely for Vercel (1 edge hop) vs local (disabled).
 */
export function configureTrustProxy(app: Express): void {
  if (process.env.VERCEL === "1") {
    app.set("trust proxy", 1);
  } else {
    app.set("trust proxy", false);
  }
}

export function getClientIp(req: Request): string {
  if (process.env.VERCEL === "1") {
    const vercelFwd = req.headers["x-vercel-forwarded-for"];
    if (typeof vercelFwd === "string" && vercelFwd.trim().length > 0) {
      return vercelFwd.split(",")[0].trim();
    }
    if (req.ip) return req.ip;
  }
  return req.socket?.remoteAddress || req.ip || "127.0.0.1";
}

export function isSecureCookieContext(req: Request): boolean {
  if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") {
    return true;
  }
  return Boolean(req.secure);
}

export function getSessionCookieName(req: Request): string {
  return isSecureCookieContext(req)
    ? STUDIO_COOKIE_NAME_SECURE
    : STUDIO_COOKIE_NAME_LOCAL;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return result;

  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eqIdx = pair.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = pair.slice(0, eqIdx).trim();
    const val = pair.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function signPayload(payloadB64Url: string, secret: Buffer): Buffer {
  return crypto
    .createHmac("sha256", secret)
    .update(`studio-shield.v1.${payloadB64Url}`, "utf8")
    .digest();
}

export function createSessionToken(config: StudioShieldConfig): {
  token: string;
  expiresAtMs: number;
} {
  if (!config.configured || !config.sessionSecret) {
    throw new Error("Studio Shield não está configurado.");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + config.ttlSeconds;
  const payload = {
    v: 1,
    sv: config.sessionVersion,
    iat: nowSec,
    exp: expSec,
    jti: crypto.randomBytes(12).toString("base64url"),
  };

  const payloadB64Url = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sigB64Url = signPayload(payloadB64Url, config.sessionSecret).toString(
    "base64url"
  );

  return {
    token: `${payloadB64Url}.${sigB64Url}`,
    expiresAtMs: expSec * 1000,
  };
}

export function verifySessionToken(
  token: string | undefined,
  config: StudioShieldConfig
): VerifiedSession | null {
  if (!config.configured || !config.sessionSecret) return null;
  if (!token || typeof token !== "string") return null;

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const [payloadB64Url, sigB64Url] = parts;
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64Url, "base64url");
  } catch {
    return null;
  }

  const expectedSig = signPayload(payloadB64Url, config.sessionSecret);
  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig)
  ) {
    return null;
  }

  try {
    const rawJson = Buffer.from(payloadB64Url, "base64url").toString("utf8");
    const parsed = JSON.parse(rawJson);
    const nowSec = Math.floor(Date.now() / 1000);

    if (
      parsed?.v !== 1 ||
      typeof parsed?.sv !== "string" ||
      parsed.sv !== config.sessionVersion ||
      typeof parsed?.iat !== "number" ||
      typeof parsed?.exp !== "number" ||
      typeof parsed?.jti !== "string"
    ) {
      return null;
    }

    if (parsed.exp <= nowSec || parsed.iat > nowSec + 60) {
      return null;
    }

    return {
      version: parsed.v,
      sessionVersion: parsed.sv,
      iat: parsed.iat,
      exp: parsed.exp,
      jti: parsed.jti,
    };
  } catch {
    return null;
  }
}

export function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
  ttlSeconds: number
): void {
  const secure = isSecureCookieContext(req);
  const cookieName = getSessionCookieName(req);
  const directives = [
    `${cookieName}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${ttlSeconds}`,
  ];
  if (secure) {
    directives.push("Secure");
  }
  res.setHeader("Set-Cookie", directives.join("; "));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = isSecureCookieContext(req);
  const cookieName = getSessionCookieName(req);
  const directives = [
    `${cookieName}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
  ];
  if (secure) {
    directives.push("Secure");
  }
  res.setHeader("Set-Cookie", directives.join("; "));
}

export function getVerifiedSessionFromRequest(
  req: Request,
  config: StudioShieldConfig
): VerifiedSession | null {
  const cookies = parseCookies(req.headers.cookie);
  const cookieName = getSessionCookieName(req);
  const token = cookies[cookieName];
  return verifySessionToken(token, config);
}

function normalizeOrigin(raw?: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/^["']|["']$/g, "");
  if (!trimmed || trimmed === "MY_APP_URL") return null;

  const candidate =
    trimmed.startsWith("http://") || trimmed.startsWith("https://")
      ? trimmed
      : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Builds the strict trusted Origin allowlist EXCLUSIVELY from owner/platform
 * environment variables (never from client-controlled Host or X-Forwarded-Host).
 */
export function getAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();

  const explicitList = String(process.env.STUDIO_ALLOWED_ORIGINS || "");
  if (explicitList.trim()) {
    for (const entry of explicitList.split(/[,;\s]+/)) {
      const norm = normalizeOrigin(entry);
      if (norm) allowed.add(norm);
    }
  }

  const appUrlOrigin = normalizeOrigin(process.env.APP_URL);
  if (appUrlOrigin) allowed.add(appUrlOrigin);

  // Platform-injected Vercel deployment URLs (Production + Preview branches)
  for (const vercelHost of [
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_URL,
  ]) {
    const norm = normalizeOrigin(vercelHost);
    if (norm) allowed.add(norm);
  }

  // Confirmed canonical production origin on Vercel
  if (process.env.VERCEL === "1") {
    allowed.add("https://mundo-encantado-studio.vercel.app");
  }

  // Local development origins (only outside Vercel and non-production)
  if (process.env.VERCEL !== "1" && process.env.NODE_ENV !== "production") {
    const port = Number(process.env.PORT) || 3000;
    allowed.add(`http://localhost:${port}`);
    allowed.add(`http://127.0.0.1:${port}`);
    allowed.add("http://localhost:3000");
    allowed.add("http://127.0.0.1:3000");
  }

  return allowed;
}

export function requireTrustedOrigin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const method = req.method.toUpperCase();
  const isMutating =
    method === "POST" ||
    method === "PUT" ||
    method === "PATCH" ||
    method === "DELETE";

  const secFetchSite = String(req.headers["sec-fetch-site"] || "")
    .trim()
    .toLowerCase();
  if (secFetchSite === "cross-site") {
    res.status(403).json({
      success: false,
      code: "STUDIO_ORIGIN_FORBIDDEN",
      error: "Pedido cross-site bloqueado pelo Studio Shield.",
    });
    return;
  }

  const rawOrigin = req.headers.origin;
  const allowedOrigins = getAllowedOrigins();

  if (typeof rawOrigin === "string" && rawOrigin.trim().length > 0) {
    const normalized = normalizeOrigin(rawOrigin);
    if (!normalized || !allowedOrigins.has(normalized)) {
      res.status(403).json({
        success: false,
        code: "STUDIO_ORIGIN_FORBIDDEN",
        error: "Origem do pedido não autorizada pelo Studio Shield.",
      });
      return;
    }
    next();
    return;
  }

  // For mutating requests (POST/PUT/PATCH/DELETE), Origin is strictly required.
  if (isMutating) {
    res.status(403).json({
      success: false,
      code: "STUDIO_ORIGIN_REQUIRED",
      error: "Cabeçalho Origin obrigatório e autorizado para esta operação.",
    });
    return;
  }

  // For safe GET/HEAD requests (e.g., GET /api/youstory/real-music/:trackId),
  // browsers may omit Origin on same-origin fetches; validate Referer if present.
  const rawReferer = req.headers.referer;
  if (typeof rawReferer === "string" && rawReferer.trim().length > 0) {
    const refOrigin = normalizeOrigin(rawReferer);
    if (!refOrigin || !allowedOrigins.has(refOrigin)) {
      res.status(403).json({
        success: false,
        code: "STUDIO_ORIGIN_FORBIDDEN",
        error: "Origem de referência não autorizada pelo Studio Shield.",
      });
      return;
    }
  }

  next();
}

/**
 * Per-instance in-memory rate limiter (bounded Map, separate buckets).
 * NOTE: On Vercel Serverless Functions, memory is scoped per warm instance
 * and does NOT replace distributed edge rate limiting.
 */
interface RateLimitEntry {
  count: number;
  resetAt: number;
}

class InMemoryRateBucket {
  private readonly store = new Map<string, RateLimitEntry>();
  private readonly windowMs: number;
  private readonly maxRequests: number;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  private pruneExpired(now: number): void {
    if (this.store.size < RATE_LIMIT_MAX_ENTRIES) return;
    for (const [k, entry] of this.store.entries()) {
      if (entry.resetAt <= now) {
        this.store.delete(k);
      }
    }
    if (this.store.size >= RATE_LIMIT_MAX_ENTRIES) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
  }

  check(key: string): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    const existing = this.store.get(key);
    if (!existing || existing.resetAt <= now) {
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if (existing.count >= this.maxRequests) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((existing.resetAt - now) / 1000)
        ),
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  consume(key: string): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    this.pruneExpired(now);

    const existing = this.store.get(key);
    if (!existing || existing.resetAt <= now) {
      this.store.set(key, { count: 1, resetAt: now + this.windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }

    if (existing.count >= this.maxRequests) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((existing.resetAt - now) / 1000)
        ),
      };
    }

    existing.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }

  reset(key: string): void {
    this.store.delete(key);
  }
}

// Separate buckets: API 401s or heavy usage NEVER lock out /api/auth/login
const loginFailureBucket = new InMemoryRateBucket(5, 15 * 60 * 1000); // 5 failed logins / 15 min per IP
const loginAttemptBucket = new InMemoryRateBucket(12, 15 * 60 * 1000); // 12 total login attempts / 15 min per IP (runs BEFORE scrypt)
const apiGeneralBucket = new InMemoryRateBucket(120, 60 * 1000); // 120 req / min per IP
const apiVeoBucket = new InMemoryRateBucket(20, 60 * 1000); // 20 Veo req / min per IP

export function rateLimitLoginMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const ip = getClientIp(req);
  const failStatus = loginFailureBucket.check(ip);
  if (!failStatus.allowed) {
    res.setHeader("Retry-After", String(failStatus.retryAfterSeconds));
    res.status(429).json({
      success: false,
      code: "STUDIO_RATE_LIMITED",
      retryAfterSeconds: failStatus.retryAfterSeconds,
      error: `Muitas tentativas de login falhadas. Aguarde ${failStatus.retryAfterSeconds}s antes de tentar novamente.`,
    });
    return;
  }

  const attemptStatus = loginAttemptBucket.consume(ip);
  if (!attemptStatus.allowed) {
    res.setHeader("Retry-After", String(attemptStatus.retryAfterSeconds));
    res.status(429).json({
      success: false,
      code: "STUDIO_RATE_LIMITED",
      retryAfterSeconds: attemptStatus.retryAfterSeconds,
      error: `Limite temporário de tentativas de login atingido. Aguarde ${attemptStatus.retryAfterSeconds}s.`,
    });
    return;
  }

  next();
}

export function recordLoginFailure(req: Request): void {
  loginFailureBucket.consume(getClientIp(req));
}

export function resetLoginFailures(req: Request): void {
  loginFailureBucket.reset(getClientIp(req));
}

export function rateLimitApiGeneral(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const status = apiGeneralBucket.consume(getClientIp(req));
  if (!status.allowed) {
    res.setHeader("Retry-After", String(status.retryAfterSeconds));
    res.status(429).json({
      success: false,
      code: "STUDIO_RATE_LIMITED",
      retryAfterSeconds: status.retryAfterSeconds,
      error: `Limite temporário de pedidos por minuto atingido. Aguarde ${status.retryAfterSeconds}s.`,
    });
    return;
  }
  next();
}

export function rateLimitApiVeo(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const status = apiVeoBucket.consume(getClientIp(req));
  if (!status.allowed) {
    res.setHeader("Retry-After", String(status.retryAfterSeconds));
    res.status(429).json({
      success: false,
      code: "STUDIO_RATE_LIMITED",
      retryAfterSeconds: status.retryAfterSeconds,
      error: `Limite de segurança para geração Veo atingido. Aguarde ${status.retryAfterSeconds}s.`,
    });
    return;
  }
  next();
}

export function studioSecurityHeaders(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  if (req.path.startsWith("/api/")) {
    res.setHeader("Cache-Control", "no-store, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Vary", "Cookie, Origin");
  }
  next();
}

/**
 * Primary fail-closed gate for all /api/youstory/* endpoints.
 * Must run BEFORE body parsing and BEFORE any paid Gemini API call.
 */
export function requireStudioAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const config = getStudioShieldConfig();
  if (!config.configured) {
    res.status(503).json({
      success: false,
      code: "STUDIO_SHIELD_MISCONFIGURED",
      error:
        "Studio Shield não configurado no servidor. Defina STUDIO_ADMIN_PASSWORD_HASH e STUDIO_SESSION_SECRET.",
    });
    return;
  }

  const session = getVerifiedSessionFromRequest(req, config);
  if (!session) {
    res.status(401).json({
      success: false,
      code: "STUDIO_AUTH_REQUIRED",
      error:
        "Sessão do estúdio ausente ou expirada. Faça login novamente para continuar.",
    });
    return;
  }

  next();
}

export function handleAuthSessionGet(req: Request, res: Response): void {
  const config = getStudioShieldConfig();
  if (!config.configured) {
    res.status(503).json({
      authenticated: false,
      configured: false,
      code: "STUDIO_SHIELD_MISCONFIGURED",
      error:
        "Studio Shield não configurado no servidor. Defina STUDIO_ADMIN_PASSWORD_HASH e STUDIO_SESSION_SECRET.",
    });
    return;
  }

  const session = getVerifiedSessionFromRequest(req, config);
  if (!session) {
    res.status(200).json({
      authenticated: false,
      configured: true,
    });
    return;
  }

  res.status(200).json({
    authenticated: true,
    configured: true,
    expiresAt: session.exp * 1000,
  });
}

export async function handleAuthLoginPost(
  req: Request,
  res: Response
): Promise<void> {
  const config = getStudioShieldConfig();
  if (!config.configured || !config.passwordHash) {
    res.status(503).json({
      success: false,
      authenticated: false,
      configured: false,
      code: "STUDIO_SHIELD_MISCONFIGURED",
      error:
        "Studio Shield não configurado no servidor. Configure STUDIO_ADMIN_PASSWORD_HASH e STUDIO_SESSION_SECRET.",
    });
    return;
  }

  const password =
    typeof req.body?.password === "string" ? req.body.password : "";
  if (!password) {
    recordLoginFailure(req);
    res.status(400).json({
      success: false,
      authenticated: false,
      error: "Digite a senha de acesso do estúdio.",
    });
    return;
  }

  try {
    const valid = await verifyAdminPassword(password, config.passwordHash);
    if (!valid) {
      recordLoginFailure(req);
      res.status(401).json({
        success: false,
        authenticated: false,
        code: "STUDIO_INVALID_CREDENTIALS",
        error: "Senha de acesso incorreta. Verifique e tente novamente.",
      });
      return;
    }

    resetLoginFailures(req);
    const { token, expiresAtMs } = createSessionToken(config);
    setSessionCookie(req, res, token, config.ttlSeconds);

    res.status(200).json({
      success: true,
      authenticated: true,
      configured: true,
      expiresAt: expiresAtMs,
    });
  } catch (err) {
    console.error("Studio Shield login verification error:", err);
    res.status(500).json({
      success: false,
      authenticated: false,
      error: "Erro interno ao verificar credenciais.",
    });
  }
}

export function handleAuthLogoutPost(req: Request, res: Response): void {
  clearSessionCookie(req, res);
  res.status(200).json({
    success: true,
    authenticated: false,
  });
}

export function studioApiErrorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.path.startsWith("/api/")) {
    next(err);
    return;
  }

  if (err?.type === "entity.too.large" || err?.status === 413) {
    res.status(413).json({
      success: false,
      code: "PAYLOAD_TOO_LARGE",
      error: "O payload enviado excede o limite de segurança permitido para esta rota.",
    });
    return;
  }

  if (
    err?.type === "entity.parse.failed" ||
    (err instanceof SyntaxError && (err as { status?: number }).status === 400)
  ) {
    res.status(400).json({
      success: false,
      code: "INVALID_JSON",
      error: "Corpo JSON inválido no pedido.",
    });
    return;
  }

  console.error("Studio API middleware error:", err);
  res.status(500).json({
    success: false,
    error: "Erro interno no servidor da API.",
  });
}
