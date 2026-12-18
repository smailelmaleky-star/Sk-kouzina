import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { ensureExternalDatabaseSchema, isExternalDatabaseUrlMode } from './src/db/index.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createSubscriberDb,
  deleteQuoteForSubscriberDb,
  deleteSubscriberDb,
  findSubscriberByCodeAnyStatusDb,
  getOrCreateUser,
  getSubscriberByIdDb,
  isValidUuid,
  listQuotesForSubscriberDb,
  listSubscribersDb,
  replaceAllSubscribersDb,
  updateSubscriberDb,
  upsertQuoteForSubscriberDb,
  upsertSubscriberByCodeDb,
  verifySubscriberCodeDb,
} from './src/db/subscribers.ts';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Ephemeral fallback ensures dev/server boots without hardcoding a secret; set SESSION_SECRET in production if persistent sessions across restarts are required.
const SESSION_SIGNING_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const DATA_DIR = path.resolve(process.cwd(), '.data');
const ACCESS_STORE_PATH = path.join(DATA_DIR, 'access-store.json');
const VAULT_KEY_PATH = path.join(DATA_DIR, '.vault-key');

const SUBSCRIBER_PALETTE = [
  '#D4AF37',
  '#1E40AF',
  '#047857',
  '#B45309',
  '#881337',
  '#0E7490',
  '#4338CA',
  '#6D28D9',
] as const;

const FALLBACK_PUBLIC_APP_URL = 'https://sk-kouzina-devis.onrender.com/';
const BLOCKED_APP_URL_PATTERNS = [
  'aistudio.google.com',
  'ai.studio',
  'ais-dev',
  'ais-pre',
  'run.app',
  '/apps/',
  'smailelmaleky-star.github.io',
] as const;
const STRIPPED_APP_QUERY_KEYS = new Set([
  'sk_admin',
  'owner',
  'admin',
  'pin',
  'debug',
  'mode',
]);

function sanitizeServerAppUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return FALLBACK_PUBLIC_APP_URL;
  const lower = trimmed.toLowerCase();
  if (BLOCKED_APP_URL_PATTERNS.some((p) => lower.includes(p))) {
    return FALLBACK_PUBLIC_APP_URL;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return FALLBACK_PUBLIC_APP_URL;
    }
    if (BLOCKED_APP_URL_PATTERNS.some((p) => parsed.href.toLowerCase().includes(p))) {
      return FALLBACK_PUBLIC_APP_URL;
    }
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (STRIPPED_APP_QUERY_KEYS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    if (
      parsed.hash &&
      /(sk_admin|owner|admin|pin|debug|mode|token|secret)/i.test(parsed.hash)
    ) {
      parsed.hash = '';
    }
    if (parsed.hash === '#') {
      parsed.hash = '';
    }
    const cleanSearch = parsed.searchParams.toString();
    const searchPart = cleanSearch ? `?${cleanSearch}` : '';
    const pathPart = parsed.pathname || '/';
    return `${parsed.origin}${pathPart}${searchPart}${parsed.hash}`;
  } catch {
    return FALLBACK_PUBLIC_APP_URL;
  }
}

function normalizeAccentColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!/^#[0-9A-Fa-f]{6}$/.test(trimmed)) return undefined;
  return trimmed.toUpperCase();
}

function pickNextAccentColor(codes: StoredSubscriberCode[]): string {
  const used = new Set(
    codes
      .map((c) => normalizeAccentColor(c.accentColor))
      .filter((c): c is string => Boolean(c))
  );
  const unused = SUBSCRIBER_PALETTE.find((hex) => !used.has(hex));
  if (unused) return unused;
  return SUBSCRIBER_PALETTE[codes.length % SUBSCRIBER_PALETTE.length];
}

function getVaultKey(): Buffer {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(VAULT_KEY_PATH)) {
    const rawHex = fs.readFileSync(VAULT_KEY_PATH, 'utf8').trim();
    if (/^[0-9a-fA-F]{64}$/.test(rawHex)) {
      return Buffer.from(rawHex, 'hex');
    }
  }
  const key = crypto.randomBytes(32);
  fs.writeFileSync(VAULT_KEY_PATH, key.toString('hex'), { encoding: 'utf8', mode: 0o600 });
  return key;
}

function encryptCodeForAdmin(plain: string): string {
  const key = getVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptCodeForAdmin(payload?: string): string | undefined {
  if (!payload || typeof payload !== 'string') return undefined;
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') return undefined;
  try {
    const [, ivHex, tagHex, encHex] = parts;
    const key = getVaultKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(encHex, 'hex')),
      decipher.final(),
    ]);
    return plain.toString('utf8');
  } catch {
    return undefined;
  }
}

function isValidIsoDateYyyyMmDd(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function isSubscriberExpired(expiresAt?: string): boolean {
  if (!expiresAt || !isValidIsoDateYyyyMmDd(expiresAt)) return false;
  const todayYmd = new Date().toISOString().slice(0, 10);
  return todayYmd > expiresAt;
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

interface StoredSubscriberCode {
  id: string;
  label: string;
  codeHash: string;
  encryptedCode?: string;
  accentColor?: string;
  expiresAt?: string;
  createdAt: string;
  active: boolean;
}

interface AccessStoreData {
  adminPinHash?: string;
  adminMasterCodeHash?: string;
  encryptedAdminMasterCode?: string;
  appUrl?: string;
  subscriberCodes: StoredSubscriberCode[];
}

function readAccessStore(): AccessStoreData {
  try {
    if (!fs.existsSync(ACCESS_STORE_PATH)) {
      return { subscriberCodes: [] };
    }
    const raw = fs.readFileSync(ACCESS_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AccessStoreData>;
    return {
      adminPinHash: typeof parsed.adminPinHash === 'string' ? parsed.adminPinHash : undefined,
      adminMasterCodeHash:
        typeof parsed.adminMasterCodeHash === 'string' ? parsed.adminMasterCodeHash : undefined,
      encryptedAdminMasterCode:
        typeof parsed.encryptedAdminMasterCode === 'string'
          ? parsed.encryptedAdminMasterCode
          : undefined,
      appUrl: typeof parsed.appUrl === 'string' ? parsed.appUrl : undefined,
      subscriberCodes: Array.isArray(parsed.subscriberCodes) ? parsed.subscriberCodes : [],
    };
  } catch {
    return { subscriberCodes: [] };
  }
}

function writeAccessStore(data: AccessStoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(ACCESS_STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifySecretHash(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function verifyPlainConstantTime(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function computeCodeStamp(secretOrHash: string): string {
  return crypto.createHash('sha256').update(secretOrHash).digest('hex').slice(0, 16);
}

interface SessionPayload {
  role: 'admin' | 'subscriber';
  subId?: string;
  codeStamp?: string;
  subLabel?: string;
  accentColor?: string;
  iat: number;
  exp: number;
}

function signSessionToken(payload: Omit<SessionPayload, 'iat' | 'exp'>, ttlHours = 12): string {
  const now = Date.now();
  const fullPayload: SessionPayload = {
    ...payload,
    iat: now,
    exp: now + ttlHours * 3600 * 1000,
  };
  const body = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!decoded || (decoded.role !== 'admin' && decoded.role !== 'subscriber')) return null;
    if (typeof decoded.exp !== 'number' || Date.now() > decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

function extractBearerSession(req: Request): SessionPayload | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
  return verifySessionToken(header.slice(7).trim());
}

function generateReadableSubscriberCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let out = 'SK-';
  for (let i = 0; i < 8; i += 1) {
    if (i === 4) out += '-';
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

const failedAuthAttempts = new Map<string, { count: number; resetAt: number }>();

function checkAuthRateLimit(req: Request, res: Response): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'local';
  const now = Date.now();
  const entry = failedAuthAttempts.get(ip);
  if (entry && entry.resetAt > now && entry.count >= 10) {
    res.status(429).json({
      error: 'Trop de tentatives. Réessayez dans quelques minutes.',
    });
    return false;
  }
  if (entry && entry.resetAt <= now) {
    failedAuthAttempts.delete(ip);
  }
  return true;
}

function recordFailedAuth(req: Request): void {
  const ip = req.ip || req.socket.remoteAddress || 'local';
  const now = Date.now();
  const prev = failedAuthAttempts.get(ip);
  if (!prev || prev.resetAt <= now) {
    failedAuthAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
  } else {
    failedAuthAttempts.set(ip, { count: prev.count + 1, resetAt: prev.resetAt });
  }
}

function clearFailedAuth(req: Request): void {
  const ip = req.ip || req.socket.remoteAddress || 'local';
  failedAuthAttempts.delete(ip);
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const ALLOWED_SKETCH_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

const VALID_WORK_TYPES = new Set(['cuisine', 'dressing', 'placard', 'niche']);

const VALID_CATEGORIES = new Set([
  'caissons_bas',
  'caissons_hauts',
  'colonnes',
  'dressing',
]);

const VALID_VARIANTS = new Set([
  'standard',
  'evier',
  'four',
  'plaque',
  'coin_l',
  'coin_c',
  'colonne_four',
  'colonne_four_mo',
  'semi_colonne',
]);

interface RawScannedCaisson {
  rawText?: string;
  heightCm?: number;
  widthCm?: number;
  depthCm?: number;
  quantity?: number;
  variantHint?: string;
  categoryHint?: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function clampDim(value: unknown, fallback: number, min = 10, max = 300): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  // Convert millimeters to centimeters if someone wrote e.g. 700, 800, 330, 2200
  const cm = num >= 150 && num % 5 === 0 && num !== 200 && num !== 220 && num !== 240 ? num / 10 : num;
  if (num >= 280) {
    return Math.min(max, Math.max(min, Math.round((num / 10) * 10) / 10));
  }
  return Math.min(max, Math.max(min, Math.round(cm * 10) / 10));
}

function clampMm(value: unknown, fallback: number, min = 30, max = 4500): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  const mm = num < 10 ? Math.round(num * 1000) : Math.round(num);
  return Math.min(max, Math.max(min, mm));
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16mb' }));

  const getEnvAdminPin = (): string => {
    const raw = process.env.ADMIN_PIN?.trim() || '';
    return raw && raw !== 'MY_ADMIN_PIN' ? raw : '';
  };

  const getEnvAdminMasterCode = (): string => {
    const raw = process.env.ADMIN_MASTER_CODE?.trim() || '';
    return raw && raw !== 'MY_ADMIN_MASTER_CODE' ? raw : '';
  };

  const getEnvSubscriberCode = (): string => {
    const raw = process.env.SUBSCRIBER_ACCESS_CODE?.trim() || '';
    return raw && raw !== 'MY_SUBSCRIBER_ACCESS_CODE' ? raw : '';
  };

  const validateLiveSession = (
    session: SessionPayload
  ):
    | { valid: true; session: SessionPayload }
    | {
        valid: false;
        status: number;
        reason: 'suspended' | 'revoked' | 'code_changed' | 'expired';
        message: string;
      } => {
    if (session.role === 'admin') {
      return { valid: true, session };
    }

    const store = readAccessStore();
    if (session.subId === '__env__') {
      const envCode = getEnvSubscriberCode();
      if (!envCode || computeCodeStamp(envCode) !== session.codeStamp) {
        return {
          valid: false,
          status: 401,
          reason: 'code_changed',
          message:
            "Votre code d'accès a été modifié ou révoqué par l'administrateur. / تم تغيير أو إلغاء رمز الدخول من طرف الإدارة.",
        };
      }
      return { valid: true, session };
    }

    if (!session.subId) {
      return {
        valid: false,
        status: 401,
        reason: 'expired',
        message:
          'Session expirée. Veuillez vous reconnecter avec votre code abonné. / انتهت الجلسة، يرجى إعادة إدخال رمز الدخول.',
      };
    }

    const entry = store.subscriberCodes.find((c) => c.id === session.subId);
    if (!entry) {
      return {
        valid: false,
        status: 401,
        reason: 'revoked',
        message:
          "Votre accès abonné a été révoqué par l'administrateur. Vos brouillons locaux sont conservés. / تم إلغاء اشتراكك من طرف الإدارة. مسوداتك المحلية محفوظة.",
      };
    }
    if (!entry.active) {
      return {
        valid: false,
        status: 403,
        reason: 'suspended',
        message:
          "Votre abonnement est suspendu par l'administrateur. Vos brouillons locaux sont conservés. / تم تعليق اشتراكك من طرف الإدارة. مسوداتك المحلية محفوظة.",
      };
    }
    if (computeCodeStamp(entry.codeHash) !== session.codeStamp) {
      return {
        valid: false,
        status: 401,
        reason: 'code_changed',
        message:
          "Votre code d'accès a été modifié par l'administrateur. Reconnectez-vous avec le nouveau code. / تم تغيير رمز الدخول من طرف الإدارة. المرجو الدخول بالرمز الجديد.",
      };
    }
    if (entry.expiresAt && isSubscriberExpired(entry.expiresAt)) {
      return {
        valid: false,
        status: 403,
        reason: 'expired',
        message: `Votre abonnement a expiré le ${entry.expiresAt}. Contactez l'administrateur. / انتهت صلاحية اشتراكك بتاريخ ${entry.expiresAt}.`,
      };
    }

    return {
      valid: true,
      session: {
        ...session,
        subLabel: entry.label,
        accentColor: normalizeAccentColor(entry.accentColor) ?? session.accentColor,
      },
    };
  };

  app.get('/api/auth/status', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const store = readAccessStore();
    const envAdminPin = getEnvAdminPin();
    const envSubscriberCode = getEnvSubscriberCode();
    const adminConfigured = Boolean(store.adminPinHash || envAdminPin);
    const hasSubscriberAccess = Boolean(
      envSubscriberCode ||
        store.subscriberCodes.some((c) => c.active && !isSubscriberExpired(c.expiresAt))
    );
    const authHeaderPresent =
      typeof req.headers.authorization === 'string' &&
      req.headers.authorization.startsWith('Bearer ');
    const rawSession = extractBearerSession(req);
    let activeSession: SessionPayload | null = null;
    let sessionRevoked: { reason: string; message: string } | null = null;

    if (rawSession) {
      const check = validateLiveSession(rawSession);
      if (check.valid) {
        activeSession = check.session;
      } else {
        sessionRevoked = { reason: check.reason, message: check.message };
      }
    } else if (authHeaderPresent) {
      sessionRevoked = {
        reason: 'expired',
        message:
          'Session expirée ou invalide. Veuillez vous reconnecter. / انتهت صلاحية الجلسة، يرجى إعادة الدخول.',
      };
    }

    res.json({
      adminConfigured,
      hasSubscriberAccess,
      sessionRevoked,
      session: activeSession
        ? {
            role: activeSession.role,
            subscriberId: activeSession.role === 'admin' ? 'ADMIN' : activeSession.subId,
            subLabel: activeSession.subLabel,
            accentColor: activeSession.accentColor,
            exp: activeSession.exp,
          }
        : null,
    });
  });

  app.post('/api/auth/verify-session', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const rawSession = extractBearerSession(req);
    if (!rawSession) {
      res.status(401).json({
        valid: false,
        reason: 'expired',
        error:
          'Session expirée ou invalide. Veuillez vous reconnecter. / انتهت صلاحية الجلسة، يرجى إعادة الدخول.',
      });
      return;
    }

    if (rawSession.role === 'subscriber' && rawSession.subId && isValidUuid(rawSession.subId)) {
      try {
        const dbSub = await getSubscriberByIdDb(rawSession.subId);
        if (!dbSub) {
          res.status(401).json({
            valid: false,
            reason: 'revoked',
            error:
              "Votre accès abonné a été révoqué. Vos brouillons locaux sont conservés. / تم إلغاء اشتراكك. مسوداتك المحلية محفوظة.",
          });
          return;
        }
        if (dbSub.suspended) {
          res.status(403).json({
            valid: false,
            reason: 'suspended',
            error:
              "Votre abonnement est suspendu. Vos brouillons locaux sont conservés. / تم تعليق اشتراكك. مسوداتك المحلية محفوظة.",
          });
          return;
        }
        if (computeCodeStamp(dbSub.accessCode.trim().toLowerCase()) !== rawSession.codeStamp) {
          res.status(401).json({
            valid: false,
            reason: 'code_changed',
            error:
              "Votre code d'accès a été modifié. Reconnectez-vous avec le nouveau code. / تم تغيير رمز الدخول.",
          });
          return;
        }
        if (dbSub.expiresAt && isSubscriberExpired(dbSub.expiresAt)) {
          res.status(403).json({
            valid: false,
            reason: 'expired',
            error: `Votre abonnement a expiré le ${dbSub.expiresAt}. / انتهت صلاحية اشتراكك بتاريخ ${dbSub.expiresAt}.`,
          });
          return;
        }
        res.json({
          valid: true,
          role: 'subscriber',
          subscriberId: dbSub.id,
          subLabel: dbSub.name,
          accentColor: normalizeAccentColor(dbSub.signatureColor) ?? rawSession.accentColor ?? '#D4AF37',
          logoUrl: dbSub.logoUrl || undefined,
          exp: rawSession.exp,
        });
        return;
      } catch (err) {
        console.error('Cloud SQL verify-session error:', err);
        res.status(503).json({
          valid: false,
          reason: 'db_unavailable',
          error: 'Service temporairement indisponible. Réessayez dans un instant.',
        });
        return;
      }
    }

    const check = validateLiveSession(rawSession);
    if (!check.valid) {
      res.status(check.status).json({
        valid: false,
        reason: check.reason,
        error: check.message,
      });
      return;
    }
    res.json({
      valid: true,
      role: check.session.role,
      subscriberId: check.session.role === 'admin' ? 'ADMIN' : check.session.subId,
      subLabel: check.session.subLabel,
      accentColor: check.session.accentColor,
      exp: check.session.exp,
    });
  });

  app.post('/api/auth/admin/setup', (req: Request, res: Response) => {
    const store = readAccessStore();
    const envAdminPin = getEnvAdminPin();
    if (store.adminPinHash || envAdminPin) {
      res.status(409).json({
        adminConfigured: true,
        error: 'Le code PIN Admin est déjà configuré. Utilisez la connexion Admin.',
      });
      return;
    }
    const body = req.body as
      | {
          pin?: unknown;
          initialSubscriberCode?: unknown;
          initialSubscriberLabel?: unknown;
        }
      | undefined;
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
    if (pin.length < 4 || pin.length > 32) {
      res.status(400).json({
        error: 'Le code PIN Admin doit contenir entre 4 et 32 caractères.',
      });
      return;
    }
    const nextStore: AccessStoreData = {
      adminPinHash: hashSecret(pin),
      subscriberCodes: [...store.subscriberCodes],
    };
    const initCode =
      typeof body?.initialSubscriberCode === 'string'
        ? body.initialSubscriberCode.trim()
        : '';
    if (initCode.length >= 4) {
      const label =
        typeof body?.initialSubscriberLabel === 'string' &&
        body.initialSubscriberLabel.trim()
          ? body.initialSubscriberLabel.trim().slice(0, 60)
          : 'Abonné #1';
      nextStore.subscriberCodes.push({
        id: `sub_${crypto.randomBytes(6).toString('hex')}`,
        label,
        codeHash: hashSecret(initCode),
        encryptedCode: encryptCodeForAdmin(initCode),
        accentColor: pickNextAccentColor(nextStore.subscriberCodes),
        createdAt: new Date().toISOString(),
        active: true,
      });
    }
    writeAccessStore(nextStore);
    const token = signSessionToken({ role: 'admin' }, 12);
    res.json({ token, role: 'admin', subscriberId: 'ADMIN' });
  });

  app.post('/api/auth/admin/login', (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, res)) return;
    const body = req.body as { pin?: unknown } | undefined;
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
    if (!pin) {
      res.status(400).json({ error: 'Code PIN requis.' });
      return;
    }
    const store = readAccessStore();
    const envAdminPin = getEnvAdminPin();
    if (!store.adminPinHash && !envAdminPin) {
      res.status(400).json({
        error: "Aucun PIN Admin n'est encore configuré. Créez-le d'abord.",
      });
      return;
    }
    const matched = store.adminPinHash
      ? verifySecretHash(pin, store.adminPinHash)
      : verifyPlainConstantTime(pin, envAdminPin);
    if (!matched) {
      recordFailedAuth(req);
      res.status(401).json({ error: 'Code PIN Admin incorrect.' });
      return;
    }
    clearFailedAuth(req);
    const token = signSessionToken({ role: 'admin' }, 12);
    res.json({ token, role: 'admin', subscriberId: 'ADMIN' });
  });

  app.post('/api/auth/subscriber/login', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!checkAuthRateLimit(req, res)) return;
    const body = req.body as { code?: unknown } | undefined;
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    if (!code) {
      res.status(400).json({ error: "Code d'accès requis." });
      return;
    }
    const store = readAccessStore();

    // Hidden Owner Master Code (or Admin PIN entered into gate) triggers Admin PIN verification modal without exposing Admin UI
    const envMaster = getEnvAdminMasterCode();
    const envAdminPin = getEnvAdminPin();
    const matchesMaster =
      (envMaster && verifyPlainConstantTime(code, envMaster)) ||
      (store.adminMasterCodeHash && verifySecretHash(code, store.adminMasterCodeHash)) ||
      (!envMaster &&
        !store.adminMasterCodeHash &&
        ((store.adminPinHash && verifySecretHash(code, store.adminPinHash)) ||
          (envAdminPin && verifyPlainConstantTime(code, envAdminPin))));

    if (matchesMaster) {
      clearFailedAuth(req);
      res.json({ adminPortalChallenge: true });
      return;
    }

    // Primary lookup: Cloud SQL PostgreSQL public.subscribers (TRIM + case-insensitive)
    try {
      const dbSub = await findSubscriberByCodeAnyStatusDb(code);
      if (dbSub) {
        if (dbSub.suspended) {
          recordFailedAuth(req);
          res.status(403).json({
            reason: 'suspended',
            error:
              "Votre accès abonné est suspendu par l'administrateur. Vos brouillons locaux sont conservés. / تم تعليق اشتراكك من طرف الإدارة. مسوداتك المحلية محفوظة.",
          });
          return;
        }
        if (dbSub.expiresAt && isSubscriberExpired(dbSub.expiresAt)) {
          recordFailedAuth(req);
          res.status(403).json({
            reason: 'expired',
            error: `Votre abonnement a expiré le ${dbSub.expiresAt}. Vos brouillons locaux sont conservés. / انتهت صلاحية اشتراكك بتاريخ ${dbSub.expiresAt}.`,
          });
          return;
        }
        clearFailedAuth(req);
        const accentColor = normalizeAccentColor(dbSub.signatureColor) ?? '#D4AF37';
        const codeStamp = computeCodeStamp(dbSub.accessCode.trim().toLowerCase());
        const token = signSessionToken(
          {
            role: 'subscriber',
            subId: dbSub.id,
            codeStamp,
            subLabel: dbSub.name,
            accentColor,
          },
          24
        );
        res.json({
          token,
          role: 'subscriber',
          subscriberId: dbSub.id,
          subLabel: dbSub.name,
          accentColor,
          logoUrl: dbSub.logoUrl || undefined,
        });
        return;
      }
    } catch (err) {
      console.error('Cloud SQL subscriber login lookup failed:', err);
      res.status(503).json({
        error:
          'Erreur de vérification avec la base de données Cloud SQL. Réessayez. / تعذر الاتصال بقاعدة البيانات Cloud SQL للتحقق من الرمز.',
      });
      return;
    }

    // Backwards-compatible fallback: legacy local access-store (trimmed + case-insensitive match when encryptedCode exists)
    const normalizedInputLower = code.trim().toLowerCase();
    const matchedActive = store.subscriberCodes.find((entry) => {
      if (!entry.active) return false;
      if (verifySecretHash(code, entry.codeHash)) return true;
      const plain = decryptCodeForAdmin(entry.encryptedCode);
      return Boolean(plain && plain.trim().toLowerCase() === normalizedInputLower);
    });
    const matchedSuspended = !matchedActive
      ? store.subscriberCodes.find((entry) => {
          if (entry.active) return false;
          if (verifySecretHash(code, entry.codeHash)) return true;
          const plain = decryptCodeForAdmin(entry.encryptedCode);
          return Boolean(plain && plain.trim().toLowerCase() === normalizedInputLower);
        })
      : undefined;

    if (matchedSuspended) {
      recordFailedAuth(req);
      res.status(403).json({
        reason: 'suspended',
        error:
          "Votre accès abonné est suspendu par l'administrateur. Vos brouillons locaux sont conservés. / تم تعليق اشتراكك من طرف الإدارة. مسوداتك المحلية محفوظة.",
      });
      return;
    }

    const envSubscriberCode = getEnvSubscriberCode();
    const matchedEnv =
      !matchedActive && envSubscriberCode
        ? verifyPlainConstantTime(normalizedInputLower, envSubscriberCode.trim().toLowerCase())
        : false;

    if (!matchedActive && !matchedEnv) {
      recordFailedAuth(req);
      res.status(401).json({
        error:
          "Code d'accès invalide, modifié ou révoqué. / رمز الدخول غير صحيح أو تم تغييره أو إلغاؤه.",
      });
      return;
    }
    if (matchedActive?.expiresAt && isSubscriberExpired(matchedActive.expiresAt)) {
      recordFailedAuth(req);
      res.status(403).json({
        reason: 'expired',
        error: `Votre abonnement a expiré le ${matchedActive.expiresAt}. Vos brouillons locaux sont conservés. / انتهت صلاحية اشتراكك بتاريخ ${matchedActive.expiresAt}.`,
      });
      return;
    }
    clearFailedAuth(req);
    const subLabel = matchedActive?.label ?? 'Abonné Atelier';
    let accentColor = matchedActive
      ? normalizeAccentColor(matchedActive.accentColor)
      : '#D4AF37';
    if (matchedActive && !accentColor) {
      accentColor = pickNextAccentColor(store.subscriberCodes);
      matchedActive.accentColor = accentColor;
      writeAccessStore(store);
    }
    const subId = matchedActive ? matchedActive.id : '__env__';
    const codeStamp = computeCodeStamp(
      matchedActive ? matchedActive.codeHash : envSubscriberCode
    );
    const token = signSessionToken(
      { role: 'subscriber', subId, codeStamp, subLabel, accentColor },
      24
    );
    res.json({ token, role: 'subscriber', subscriberId: subId, subLabel, accentColor });
  });

  app.get('/api/auth/admin/subscriber-codes', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    const store = readAccessStore();
    try {
      // One-time best-effort migration of any legacy local entries into Cloud SQL subscribers
      let dbRows = await listSubscribersDb();
      if (store.subscriberCodes.length > 0) {
        const existingLowerCodes = new Set(
          dbRows.map((r) => r.accessCode.trim().toLowerCase())
        );
        let migratedAny = false;
        for (const legacy of store.subscriberCodes) {
          const plain = decryptCodeForAdmin(legacy.encryptedCode)?.trim();
          if (plain && plain.length >= 4 && !existingLowerCodes.has(plain.toLowerCase())) {
            await upsertSubscriberByCodeDb({
              name: legacy.label,
              accessCode: plain,
              signatureColor: normalizeAccentColor(legacy.accentColor) ?? '#D4AF37',
              suspended: !legacy.active,
              expiresAt: legacy.expiresAt || null,
            });
            existingLowerCodes.add(plain.toLowerCase());
            migratedAny = true;
          }
        }
        if (migratedAny) {
          dbRows = await listSubscribersDb();
        }
      }

      const mapped = dbRows.map((r) => ({
        id: r.id,
        label: r.name,
        createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
        active: !r.suspended,
        accentColor: normalizeAccentColor(r.signatureColor) ?? '#D4AF37',
        expiresAt: r.expiresAt || null,
        accessCode: r.accessCode,
        logoUrl: r.logoUrl || null,
      }));

      res.json({
        appUrl: store.appUrl ? sanitizeServerAppUrl(store.appUrl) : '',
        hasEnvSubscriberCode: Boolean(getEnvSubscriberCode()),
        hasAdminMasterCode: Boolean(getEnvAdminMasterCode() || store.adminMasterCodeHash),
        adminMasterCode: decryptCodeForAdmin(store.encryptedAdminMasterCode),
        codes: mapped,
      });
    } catch (err) {
      console.error('Failed to load subscribers from Cloud SQL:', err);
      res.status(500).json({
        error:
          'Impossible de charger les abonnés depuis la base de données Cloud SQL. / تعذر تحميل المشتركين من قاعدة البيانات Cloud SQL.',
      });
    }
  });

  app.patch('/api/auth/admin/settings', (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    const body = req.body as { appUrl?: unknown } | undefined;
    const rawUrl = typeof body?.appUrl === 'string' ? body.appUrl.trim() : '';
    if (rawUrl.length > 300) {
      res.status(400).json({ error: "L'URL ne doit pas dépasser 300 caractères." });
      return;
    }
    if (rawUrl && !/^https?:\/\/[^\s]+$/i.test(rawUrl)) {
      res.status(400).json({
        error: "Veuillez saisir une URL valide commençant par http:// ou https://.",
      });
      return;
    }
    const store = readAccessStore();
    store.appUrl = rawUrl ? sanitizeServerAppUrl(rawUrl) : FALLBACK_PUBLIC_APP_URL;
    writeAccessStore(store);
    res.json({ appUrl: store.appUrl });
  });

  app.post('/api/auth/admin/subscriber-codes', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    const body = req.body as
      | {
          label?: unknown;
          code?: unknown;
          autoGenerate?: unknown;
          accentColor?: unknown;
          expiresAt?: unknown;
        }
      | undefined;
    const label =
      typeof body?.label === 'string' && body.label.trim()
        ? body.label.trim().slice(0, 60)
        : `Abonné ${new Date().toLocaleDateString('fr-MA')}`;
    const autoGenerate = Boolean(body?.autoGenerate);
    const plainCode = (
      autoGenerate
        ? generateReadableSubscriberCode()
        : typeof body?.code === 'string'
          ? body.code
          : ''
    ).trim();

    if (plainCode.length < 4 || plainCode.length > 64) {
      res.status(400).json({
        error: "Le code d'accès abonné doit contenir entre 4 et 64 caractères.",
      });
      return;
    }

    let expiresAt: string | null = null;
    if (body?.expiresAt !== undefined && body.expiresAt !== null && body.expiresAt !== '') {
      const expStr = typeof body.expiresAt === 'string' ? body.expiresAt.trim() : '';
      if (!isValidIsoDateYyyyMmDd(expStr)) {
        res.status(400).json({
          error: "Date d'expiration invalide (format YYYY-MM-DD attendu).",
        });
        return;
      }
      expiresAt = expStr;
    }

    try {
      const duplicate = await findSubscriberByCodeAnyStatusDb(plainCode);
      if (duplicate) {
        res.status(409).json({
          error: `Ce code d'accès est déjà utilisé par « ${duplicate.name} ». Choisissez un autre code. / هذا الرمز مستعمل بالفعل من طرف « ${duplicate.name} ».`,
        });
        return;
      }

      const existingRows = await listSubscribersDb();
      const usedSet = new Set(
        existingRows
          .map((r) => normalizeAccentColor(r.signatureColor))
          .filter((c): c is string => Boolean(c))
      );
      const fallbackColor =
        SUBSCRIBER_PALETTE.find((hex) => !usedSet.has(hex)) ??
        SUBSCRIBER_PALETTE[existingRows.length % SUBSCRIBER_PALETTE.length];
      const chosenColor = normalizeAccentColor(body?.accentColor) ?? fallbackColor;

      const created = await createSubscriberDb({
        name: label,
        accessCode: plainCode,
        signatureColor: chosenColor,
        expiresAt,
      });

      if (!created) {
        res.status(500).json({
          error:
            "Échec de l'enregistrement de l'abonné dans la base de données Cloud SQL. / تعذر حفظ المشترك في قاعدة البيانات Cloud SQL.",
        });
        return;
      }

      res.status(201).json({
        code: {
          id: created.id,
          label: created.name,
          createdAt:
            created.createdAt instanceof Date
              ? created.createdAt.toISOString()
              : String(created.createdAt),
          active: !created.suspended,
          accentColor: normalizeAccentColor(created.signatureColor) ?? chosenColor,
          expiresAt: created.expiresAt || null,
          accessCode: created.accessCode,
          logoUrl: created.logoUrl || null,
        },
        plainCodeOnce: created.accessCode,
      });
    } catch (err) {
      console.error('Failed to create subscriber in Cloud SQL:', err);
      res.status(500).json({
        error:
          "Échec de la sauvegarde dans la base de données Cloud SQL (vérifiez la connexion serveur). / فشل حفظ المشترك في قاعدة البيانات Cloud SQL.",
      });
    }
  });

  app.patch('/api/auth/admin/subscriber-codes/:id', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    const id = req.params.id;
    const body = req.body as
      | {
          active?: unknown;
          label?: unknown;
          newCode?: unknown;
          accentColor?: unknown;
          expiresAt?: unknown;
        }
      | undefined;

    if (!isValidUuid(id)) {
      res.status(400).json({
        error: "Identifiant d'abonné invalide (actualisez la liste). / معرّف المشترك غير صالح.",
      });
      return;
    }

    const patch: Parameters<typeof updateSubscriberDb>[1] = {};
    if (typeof body?.active === 'boolean') {
      patch.suspended = !body.active;
    }
    if (typeof body?.label === 'string' && body.label.trim()) {
      patch.name = body.label.trim().slice(0, 60);
    }
    if (body?.accentColor !== undefined) {
      const normalized = normalizeAccentColor(body.accentColor);
      if (!normalized) {
        res.status(400).json({ error: 'Couleur signature hexadécimale invalide.' });
        return;
      }
      patch.signatureColor = normalized;
    }
    if (body?.expiresAt !== undefined) {
      if (body.expiresAt === null || body.expiresAt === '') {
        patch.expiresAt = null;
      } else {
        const expStr = typeof body.expiresAt === 'string' ? body.expiresAt.trim() : '';
        if (!isValidIsoDateYyyyMmDd(expStr)) {
          res.status(400).json({
            error: "Date d'expiration invalide (format YYYY-MM-DD attendu).",
          });
          return;
        }
        patch.expiresAt = expStr;
      }
    }

    try {
      if (typeof body?.newCode === 'string' && body.newCode.trim()) {
        const nc = body.newCode.trim();
        if (nc.length < 4 || nc.length > 64) {
          res.status(400).json({
            error: 'Le nouveau code doit contenir entre 4 et 64 caractères.',
          });
          return;
        }
        const conflict = await findSubscriberByCodeAnyStatusDb(nc);
        if (conflict && conflict.id !== id) {
          res.status(409).json({
            error: `Ce code est déjà utilisé par « ${conflict.name} ». / هذا الرمز مستعمل بالفعل من طرف « ${conflict.name} ».`,
          });
          return;
        }
        patch.accessCode = nc;
      }

      const updated = await updateSubscriberDb(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Abonné introuvable dans la base de données.' });
        return;
      }
      res.json({
        code: {
          id: updated.id,
          label: updated.name,
          createdAt:
            updated.createdAt instanceof Date
              ? updated.createdAt.toISOString()
              : String(updated.createdAt),
          active: !updated.suspended,
          accentColor: normalizeAccentColor(updated.signatureColor) ?? '#D4AF37',
          expiresAt: updated.expiresAt || null,
          accessCode: updated.accessCode,
          logoUrl: updated.logoUrl || null,
        },
      });
    } catch (err) {
      console.error('Failed to update subscriber in Cloud SQL:', err);
      res.status(500).json({
        error:
          'Échec de mise à jour dans la base de données Cloud SQL. / فشل تحديث المشترك في قاعدة البيانات.',
      });
    }
  });

  app.delete('/api/auth/admin/subscriber-codes/:id', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    const id = req.params.id;
    if (!isValidUuid(id)) {
      res.status(400).json({ error: "Identifiant d'abonné invalide." });
      return;
    }
    try {
      const deleted = await deleteSubscriberDb(id);
      if (!deleted) {
        res.status(404).json({ error: 'Abonné introuvable.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      console.error('Failed to delete subscriber from Cloud SQL:', err);
      res.status(500).json({
        error:
          'Échec de suppression dans la base de données Cloud SQL. / فشل حذف المشترك من قاعدة البيانات.',
      });
    }
  });

  app.post('/api/auth/admin/change-pin', (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    const body = req.body as { currentPin?: unknown; newPin?: unknown } | undefined;
    const currentPin = typeof body?.currentPin === 'string' ? body.currentPin.trim() : '';
    const newPin = typeof body?.newPin === 'string' ? body.newPin.trim() : '';
    if (newPin.length < 4 || newPin.length > 32) {
      res.status(400).json({
        error: 'Le nouveau code PIN doit contenir entre 4 et 32 caractères.',
      });
      return;
    }
    const store = readAccessStore();
    const envAdminPin = getEnvAdminPin();
    const matchesCurrent = store.adminPinHash
      ? verifySecretHash(currentPin, store.adminPinHash)
      : envAdminPin
        ? verifyPlainConstantTime(currentPin, envAdminPin)
        : false;
    if (!matchesCurrent) {
      res.status(401).json({ error: 'Code PIN actuel incorrect.' });
      return;
    }
    store.adminPinHash = hashSecret(newPin);
    writeAccessStore(store);
    res.json({ updated: true });
  });

  app.post('/api/auth/admin/master-code', (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    const body = req.body as { masterCode?: unknown } | undefined;
    const masterCode = typeof body?.masterCode === 'string' ? body.masterCode.trim() : '';
    const store = readAccessStore();
    if (!masterCode) {
      delete store.adminMasterCodeHash;
      delete store.encryptedAdminMasterCode;
      writeAccessStore(store);
      res.json({ updated: true, cleared: true });
      return;
    }
    if (masterCode.length < 4 || masterCode.length > 64) {
      res.status(400).json({
        error: 'Le code maître doit contenir entre 4 et 64 caractères.',
      });
      return;
    }
    store.adminMasterCodeHash = hashSecret(masterCode);
    store.encryptedAdminMasterCode = encryptCodeForAdmin(masterCode);
    writeAccessStore(store);
    res.json({ updated: true, adminMasterCode: masterCode });
  });

  app.post('/api/auth/admin/export-subscribers', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    if (!checkAuthRateLimit(req, res)) return;
    const body = req.body as { pin?: unknown } | undefined;
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
    const store = readAccessStore();
    const envAdminPin = getEnvAdminPin();
    const pinValid = store.adminPinHash
      ? verifySecretHash(pin, store.adminPinHash)
      : envAdminPin
        ? verifyPlainConstantTime(pin, envAdminPin)
        : false;
    if (!pin || !pinValid) {
      recordFailedAuth(req);
      res.status(401).json({ error: 'Code PIN Admin incorrect pour autoriser l’export.' });
      return;
    }
    clearFailedAuth(req);

    try {
      const dbRows = await listSubscribersDb();
      const payload = {
        schemaVersion: 'sk-kouzina-subscribers-v1',
        exportedAt: new Date().toISOString(),
        appUrl: sanitizeServerAppUrl(store.appUrl || FALLBACK_PUBLIC_APP_URL),
        subscribers: dbRows.map((c) => ({
          id: c.id,
          label: c.name,
          accessCode: c.accessCode,
          active: !c.suspended,
          status: !c.suspended ? 'active' : 'suspended',
          accentColor: normalizeAccentColor(c.signatureColor) ?? '#D4AF37',
          expiresAt: c.expiresAt || null,
          createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt),
        })),
      };
      res.json({ payload });
    } catch (err) {
      console.error('Failed to export subscribers from Cloud SQL:', err);
      res.status(500).json({
        error: "Échec de l'export depuis la base de données Cloud SQL.",
      });
    }
  });

  app.post('/api/auth/admin/import-subscribers', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    if (!checkAuthRateLimit(req, res)) return;

    const body = req.body as
      | { pin?: unknown; mode?: unknown; payload?: unknown }
      | undefined;
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
    const store = readAccessStore();
    const envAdminPin = getEnvAdminPin();
    const pinValid = store.adminPinHash
      ? verifySecretHash(pin, store.adminPinHash)
      : envAdminPin
        ? verifyPlainConstantTime(pin, envAdminPin)
        : false;
    if (!pin || !pinValid) {
      recordFailedAuth(req);
      res.status(401).json({ error: 'Code PIN Admin incorrect pour autoriser l’import.' });
      return;
    }
    clearFailedAuth(req);

    const importMode = body?.mode === 'replace' ? 'replace' : 'merge';
    const rawPayload = body?.payload;
    if (!isPlainRecord(rawPayload)) {
      res.status(400).json({ error: 'Payload JSON invalide (objet attendu).' });
      return;
    }
    if (
      rawPayload.schemaVersion !== undefined &&
      rawPayload.schemaVersion !== 'sk-kouzina-subscribers-v1'
    ) {
      res.status(400).json({
        error: 'schemaVersion invalide (attendu "sk-kouzina-subscribers-v1").',
      });
      return;
    }

    let nextAppUrl = sanitizeServerAppUrl(store.appUrl || FALLBACK_PUBLIC_APP_URL);
    let urlWasCleaned = false;
    if (rawPayload.appUrl !== undefined && rawPayload.appUrl !== null) {
      if (typeof rawPayload.appUrl !== 'string' || rawPayload.appUrl.trim().length > 300) {
        res.status(400).json({ error: "Champ appUrl invalide dans l'import." });
        return;
      }
      const trimmedUrl = rawPayload.appUrl.trim();
      if (trimmedUrl) {
        if (!/^https?:\/\/[^\s]+$/i.test(trimmedUrl)) {
          res.status(400).json({
            error: 'Champ appUrl invalide : doit commencer par http:// ou https://.',
          });
          return;
        }
        const cleaned = sanitizeServerAppUrl(trimmedUrl);
        urlWasCleaned = cleaned !== trimmedUrl;
        nextAppUrl = cleaned;
      }
    }

    if (!Array.isArray(rawPayload.subscribers)) {
      res.status(400).json({ error: 'Champ "subscribers" requis (tableau).' });
      return;
    }
    if (rawPayload.subscribers.length > 200) {
      res.status(400).json({ error: 'Maximum 200 abonnés autorisés par import.' });
      return;
    }

    const errors: string[] = [];
    const seenCodes = new Set<string>();
    const validatedEntries: StoredSubscriberCode[] = [];

    rawPayload.subscribers.forEach((rawItem, idx) => {
      const rowNum = idx + 1;
      if (
        !isPlainRecord(rawItem) ||
        Object.prototype.hasOwnProperty.call(rawItem, '__proto__') ||
        Object.prototype.hasOwnProperty.call(rawItem, 'constructor')
      ) {
        errors.push(`Ligne #${rowNum} invalide.`);
        return;
      }

      const label = typeof rawItem.label === 'string' ? rawItem.label.trim() : '';
      if (!label || label.length > 60) {
        errors.push(`Ligne #${rowNum} : nom/label invalide.`);
        return;
      }

      const accessCode =
        typeof rawItem.accessCode === 'string' ? rawItem.accessCode.trim() : '';
      if (
        accessCode.length < 4 ||
        accessCode.length > 64 ||
        /[\r\n\t]/.test(accessCode)
      ) {
        errors.push(`Ligne #${rowNum} (${label}) : code d'accès invalide (4 à 64 caractères).`);
        return;
      }
      if (seenCodes.has(accessCode)) {
        errors.push(`Ligne #${rowNum} (${label}) : code d'accès en double.`);
        return;
      }
      seenCodes.add(accessCode);

      let resolvedActive: boolean | null =
        typeof rawItem.active === 'boolean' ? rawItem.active : null;
      if (rawItem.status !== undefined) {
        if (typeof rawItem.status !== 'string') {
          errors.push(`Ligne #${rowNum} (${label}) : status invalide.`);
          return;
        }
        const st = rawItem.status.trim().toLowerCase();
        if (st === 'active' || st === 'actif') {
          if (resolvedActive === false) {
            errors.push(`Ligne #${rowNum} (${label}) : contradiction active/status.`);
            return;
          }
          resolvedActive = true;
        } else if (st === 'suspended' || st === 'suspendu') {
          if (resolvedActive === true) {
            errors.push(`Ligne #${rowNum} (${label}) : contradiction active/status.`);
            return;
          }
          resolvedActive = false;
        } else {
          errors.push(`Ligne #${rowNum} (${label}) : statut "${rawItem.status}" non reconnu.`);
          return;
        }
      }
      if (resolvedActive === null) {
        errors.push(`Ligne #${rowNum} (${label}) : statut actif/suspendu manquant.`);
        return;
      }

      let expiresAt: string | undefined;
      if (
        rawItem.expiresAt !== undefined &&
        rawItem.expiresAt !== null &&
        rawItem.expiresAt !== ''
      ) {
        if (typeof rawItem.expiresAt !== 'string') {
          errors.push(`Ligne #${rowNum} (${label}) : expiresAt invalide.`);
          return;
        }
        const expTrim = rawItem.expiresAt.trim();
        if (!isValidIsoDateYyyyMmDd(expTrim)) {
          errors.push(
            `Ligne #${rowNum} (${label}) : date d'expiration "${expTrim}" invalide (YYYY-MM-DD requis).`
          );
          return;
        }
        expiresAt = expTrim;
      }

      let accentColor: string | undefined;
      if (
        rawItem.accentColor !== undefined &&
        rawItem.accentColor !== null &&
        rawItem.accentColor !== ''
      ) {
        const normalized = normalizeAccentColor(rawItem.accentColor);
        if (!normalized) {
          errors.push(`Ligne #${rowNum} (${label}) : couleur hexadécimale invalide.`);
          return;
        }
        accentColor = normalized;
      }

      const id =
        typeof rawItem.id === 'string' &&
        /^sub_[A-Za-z0-9_-]{4,40}$/.test(rawItem.id.trim())
          ? rawItem.id.trim()
          : `sub_${crypto.randomBytes(6).toString('hex')}`;

      const createdAt =
        typeof rawItem.createdAt === 'string' && !Number.isNaN(Date.parse(rawItem.createdAt))
          ? new Date(rawItem.createdAt).toISOString()
          : new Date().toISOString();

      validatedEntries.push({
        id,
        label,
        codeHash: hashSecret(accessCode),
        encryptedCode: encryptCodeForAdmin(accessCode),
        accentColor: accentColor ?? pickNextAccentColor(validatedEntries),
        ...(expiresAt ? { expiresAt } : {}),
        createdAt,
        active: resolvedActive,
      });
    });

    if (errors.length > 0) {
      res.status(400).json({
        error: 'Validation stricte du schéma JSON échouée.',
        details: errors.slice(0, 10),
      });
      return;
    }

    try {
      const dbEntries = validatedEntries.map((v) => ({
        name: v.label,
        accessCode: decryptCodeForAdmin(v.encryptedCode) || '',
        signatureColor: normalizeAccentColor(v.accentColor) ?? '#D4AF37',
        suspended: !v.active,
        expiresAt: v.expiresAt || null,
      }));

      let finalDbRows;
      if (importMode === 'replace') {
        finalDbRows = await replaceAllSubscribersDb(dbEntries);
      } else {
        for (const entry of dbEntries) {
          await upsertSubscriberByCodeDb(entry);
        }
        finalDbRows = await listSubscribersDb();
      }

      store.appUrl = nextAppUrl;
      writeAccessStore(store);

      const mapped = finalDbRows.map((c) => ({
        id: c.id,
        label: c.name,
        createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt),
        active: !c.suspended,
        accentColor: normalizeAccentColor(c.signatureColor) ?? '#D4AF37',
        expiresAt: c.expiresAt || null,
        accessCode: c.accessCode,
      }));

      res.json({
        importedCount: validatedEntries.length,
        appUrl: store.appUrl,
        urlWasCleaned,
        codes: mapped,
      });
    } catch (err) {
      console.error('Failed to import subscribers into Cloud SQL:', err);
      res.status(500).json({
        error: "Échec de l'import dans la base de données Cloud SQL.",
      });
    }
  });

  // ============================================================
  // Cloud SQL (PostgreSQL) Endpoints — subscribers & isolated quotes
  // ============================================================

  app.post('/api/db/auth/sync', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const user = await getOrCreateUser(uid, email);
      res.json({ user });
    } catch (error: unknown) {
      console.error('Failed to sync authenticated user:', error);
      const message =
        error instanceof Error ? error.message : 'Database query failed. Please try again later.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/db/subscribers/verify', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!checkAuthRateLimit(req, res)) return;
    const body = req.body as { code?: unknown } | undefined;
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    if (!code) {
      res.status(400).json({ error: "Code d'accès requis." });
      return;
    }
    try {
      const matched = await verifySubscriberCodeDb(code);
      if (!matched) {
        recordFailedAuth(req);
        res.status(401).json({ error: "Code d'accès invalide, suspendu ou expiré." });
        return;
      }
      clearFailedAuth(req);
      res.json({
        subscriber: {
          id: matched.id,
          name: matched.name,
          signature_color: matched.signatureColor,
          logo_url: matched.logoUrl,
        },
      });
    } catch (error: unknown) {
      console.error('Failed to verify subscriber code:', error);
      const message =
        error instanceof Error ? error.message : 'Database query failed. Please try again later.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/db/subscribers', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    try {
      const rows = await listSubscribersDb();
      res.json({ subscribers: rows });
    } catch (error: unknown) {
      console.error('Failed to list DB subscribers:', error);
      const message =
        error instanceof Error ? error.message : 'Database query failed. Please try again later.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/db/subscribers', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    const body = req.body as
      | {
          name?: unknown;
          accessCode?: unknown;
          signatureColor?: unknown;
          logoUrl?: unknown;
          expiresAt?: unknown;
        }
      | undefined;
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const accessCode = typeof body?.accessCode === 'string' ? body.accessCode.trim() : '';
    if (!name || accessCode.length < 4 || accessCode.length > 64) {
      res.status(400).json({ error: 'Nom et code d’accès (4 à 64 caractères) requis.' });
      return;
    }
    const signatureColor = normalizeAccentColor(body?.signatureColor) ?? '#D4AF37';
    const logoUrl =
      typeof body?.logoUrl === 'string' && body.logoUrl.trim()
        ? body.logoUrl.trim().slice(0, 500)
        : null;
    let expiresAt: string | null = null;
    if (typeof body?.expiresAt === 'string' && body.expiresAt.trim()) {
      if (!isValidIsoDateYyyyMmDd(body.expiresAt.trim())) {
        res.status(400).json({ error: 'Format expiresAt invalide (YYYY-MM-DD attendu).' });
        return;
      }
      expiresAt = body.expiresAt.trim();
    }
    try {
      const created = await createSubscriberDb({
        name,
        accessCode,
        signatureColor,
        logoUrl,
        expiresAt,
      });
      res.status(201).json({ subscriber: created });
    } catch (error: unknown) {
      console.error('Failed to create DB subscriber:', error);
      const message =
        error instanceof Error ? error.message : 'Database query failed. Please try again later.';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/db/subscribers/:id', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    const id = req.params.id;
    if (!isValidUuid(id)) {
      res.status(400).json({ error: 'Identifiant abonné invalide.' });
      return;
    }
    const body = req.body as
      | {
          name?: unknown;
          accessCode?: unknown;
          signatureColor?: unknown;
          logoUrl?: unknown;
          suspended?: unknown;
          expiresAt?: unknown;
        }
      | undefined;
    const patch: Parameters<typeof updateSubscriberDb>[1] = {};
    if (typeof body?.name === 'string' && body.name.trim()) {
      patch.name = body.name.trim().slice(0, 80);
    }
    if (typeof body?.accessCode === 'string' && body.accessCode.trim().length >= 4) {
      patch.accessCode = body.accessCode.trim().slice(0, 64);
    }
    if (body?.signatureColor !== undefined) {
      const color = normalizeAccentColor(body.signatureColor);
      if (!color) {
        res.status(400).json({ error: 'Couleur hexadécimale invalide.' });
        return;
      }
      patch.signatureColor = color;
    }
    if (body?.logoUrl !== undefined) {
      patch.logoUrl =
        typeof body.logoUrl === 'string' && body.logoUrl.trim()
          ? body.logoUrl.trim().slice(0, 500)
          : null;
    }
    if (typeof body?.suspended === 'boolean') {
      patch.suspended = body.suspended;
    }
    if (body?.expiresAt !== undefined) {
      if (body.expiresAt === null || body.expiresAt === '') {
        patch.expiresAt = null;
      } else if (typeof body.expiresAt === 'string' && isValidIsoDateYyyyMmDd(body.expiresAt.trim())) {
        patch.expiresAt = body.expiresAt.trim();
      } else {
        res.status(400).json({ error: 'Format expiresAt invalide (YYYY-MM-DD attendu).' });
        return;
      }
    }
    try {
      const updated = await updateSubscriberDb(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Abonné introuvable.' });
        return;
      }
      res.json({ subscriber: updated });
    } catch (error: unknown) {
      console.error('Failed to update DB subscriber:', error);
      const message =
        error instanceof Error ? error.message : 'Database query failed. Please try again later.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/db/subscribers/:id', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé au propriétaire (Admin).' });
      return;
    }
    const id = req.params.id;
    if (!isValidUuid(id)) {
      res.status(400).json({ error: 'Identifiant abonné invalide.' });
      return;
    }
    try {
      const deleted = await deleteSubscriberDb(id);
      if (!deleted) {
        res.status(404).json({ error: 'Abonné introuvable.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error: unknown) {
      console.error('Failed to delete DB subscriber:', error);
      const message =
        error instanceof Error ? error.message : 'Database query failed. Please try again later.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/db/quotes', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const targetSubId =
      session.role === 'admin'
        ? String(req.query.subscriberId || '').trim()
        : String(session.subId || '').trim();
    if (!isValidUuid(targetSubId)) {
      res.status(400).json({ error: 'Identifiant abonné requis.' });
      return;
    }
    try {
      const rows = await listQuotesForSubscriberDb(targetSubId);
      res.json({ quotes: rows });
    } catch (error: unknown) {
      console.error('Failed to list DB quotes:', error);
      const message =
        error instanceof Error ? error.message : 'Database query failed. Please try again later.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/db/quotes', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const body = req.body as
      | {
          id?: unknown;
          subscriberId?: unknown;
          quoteRef?: unknown;
          clientName?: unknown;
          payload?: unknown;
          totalClient?: unknown;
        }
      | undefined;
    const targetSubId =
      session.role === 'admin'
        ? typeof body?.subscriberId === 'string'
          ? body.subscriberId.trim()
          : ''
        : String(session.subId || '').trim();
    if (!isValidUuid(targetSubId)) {
      res.status(400).json({ error: 'Identifiant abonné invalide.' });
      return;
    }
    const quoteRef = typeof body?.quoteRef === 'string' ? body.quoteRef.trim().slice(0, 80) : '';
    const clientName =
      typeof body?.clientName === 'string' ? body.clientName.trim().slice(0, 120) : '';
    if (!quoteRef || !clientName || !isPlainRecord(body?.payload)) {
      res.status(400).json({ error: 'quoteRef, clientName et payload JSON valides requis.' });
      return;
    }
    const totalClient = Number(body?.totalClient ?? 0);
    try {
      const saved = await upsertQuoteForSubscriberDb({
        id: typeof body?.id === 'string' ? body.id : undefined,
        subscriberId: targetSubId,
        quoteRef,
        clientName,
        payload: body.payload,
        totalClient: Number.isFinite(totalClient) ? totalClient : 0,
      });
      res.json({ quote: saved });
    } catch (error: unknown) {
      console.error('Failed to save DB quote:', error);
      const message =
        error instanceof Error ? error.message : 'Database query failed. Please try again later.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/db/quotes/:id', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const targetSubId =
      session.role === 'admin'
        ? String(req.query.subscriberId || '').trim()
        : String(session.subId || '').trim();
    if (!isValidUuid(targetSubId) || !isValidUuid(req.params.id)) {
      res.status(400).json({ error: 'Identifiants invalides.' });
      return;
    }
    try {
      const deleted = await deleteQuoteForSubscriberDb(targetSubId, req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Devis introuvable.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error: unknown) {
      console.error('Failed to delete DB quote:', error);
      const message =
        error instanceof Error ? error.message : 'Database query failed. Please try again later.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/scan-caissons', async (req: Request, res: Response) => {
    req.setTimeout(32000);
    res.setTimeout(32000);
    try {
      const body = req.body as { imageBase64?: unknown; mimeType?: unknown } | undefined;
      if (!body || typeof body.imageBase64 !== 'string' || typeof body.mimeType !== 'string') {
        res.status(400).json({ error: 'Image et type MIME requis.' });
        return;
      }

      const mimeType = body.mimeType.toLowerCase().trim();
      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({ error: 'Format image non supporté (JPEG, PNG ou WEBP attendu).' });
        return;
      }

      let base64Data = body.imageBase64.trim();
      const dataUrlPrefixMatch = base64Data.match(/^data:[^;]+;base64,(.+)$/i);
      if (dataUrlPrefixMatch) {
        base64Data = dataUrlPrefixMatch[1];
      }

      if (!base64Data || base64Data.length > 10 * 1024 * 1024) {
        res.status(400).json({ error: 'Image vide ou trop volumineuse (max 10 Mo).' });
        return;
      }

      if (!/^[A-Za-z0-9+/=\s]+$/.test(base64Data)) {
        res.status(400).json({ error: 'Données image base64 invalides.' });
        return;
      }

      const ai = getGeminiClient();

      const systemInstruction = `Menuisier cuisine/dressing Maroc ("السكام" / carnet d'atelier). Lis CHAQUE ligne manuscrite sans JAMAIS refuser ni omettre de ligne dès qu'il y a des chiffres lisibles.
Règles d'extraction:
- Format carnet: "H L P" en cm (ex: "70 80 33" => H=70, L=80, P=33; "70 63 33 coin L" ou "70 63 33 63 كوان" => H=70, L=63, P=33, variantHint="coin_l"). Si 4 nombres type "70 70 60 58", H=70, L=60, P=58. Convertis mm en cm si >= 300 (700->70).
- Si quantité absente: quantity=1 par défaut. Accepte "x2", "2 pcs", "2 قطع", chiffre isolé en fin/début de ligne.
- Mots-clés par ligne: "Plaque"/"بلاك" -> variantHint="plaque"; "Évier"/"ليفي"/"حوض" -> variantHint="evier"; "Coin L"/"63"/"كوان" -> variantHint="coin_l"; "Normal"/"عادي" -> variantHint="standard"; "Haut"/"فوق" -> categoryHint="caissons_hauts", depthCm=33 par défaut.
- Profondeur par défaut si 2 cotes: haut=33, bas/colonne=58.`;

      const responseSchema = {
        type: 'object',
        required: ['summaryNote', 'items'],
        properties: {
          summaryNote: {
            type: 'string',
            description: 'Brève remarque en français sur la lecture effectuée.',
          },
          items: {
            type: 'array',
            items: {
              type: 'object',
              required: [
                'rawText',
                'heightCm',
                'widthCm',
                'depthCm',
                'quantity',
                'variantHint',
                'categoryHint',
              ],
              properties: {
                rawText: { type: 'string' },
                heightCm: { type: 'number' },
                widthCm: { type: 'number' },
                depthCm: { type: 'number' },
                quantity: { type: 'integer' },
                variantHint: {
                  type: 'string',
                  enum: [
                    'standard',
                    'evier',
                    'four',
                    'plaque',
                    'coin_l',
                    'coin_c',
                    'colonne_four',
                    'colonne_four_mo',
                    'semi_colonne',
                  ],
                },
                categoryHint: {
                  type: 'string',
                  enum: ['caissons_bas', 'caissons_hauts', 'colonnes', 'dressing'],
                },
              },
            },
          },
        },
      };

      const controller = new AbortController();
      let timedOut = false;
      const serverTimeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 24000);

      const onClientClose = () => {
        if (!res.writableEnded) {
          controller.abort();
        }
      };
      req.on('close', onClientClose);

      let responseText = '';
      let lastError: unknown = null;
      const startedAt = Date.now();

      try {
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const interaction = await ai.interactions.create(
              {
                model: 'gemini-4-hydrogen',
                input: [
                  {
                    type: 'image',
                    mime_type: mimeType,
                    data: base64Data,
                  },
                  {
                    type: 'text',
                    text: 'Lis toutes les lignes de caissons/سنيدقات sur cette photo et retourne le JSON exact.',
                  },
                ],
                system_instruction: systemInstruction,
                generation_config: {
                  thinking_level: 'low',
                },
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: responseSchema,
                },
                store: false,
              },
              {
                signal: controller.signal,
                timeout: 22000,
              }
            );
            responseText = (interaction.output_text ?? '').trim();
            if (responseText) break;
          } catch (err: unknown) {
            lastError = err;
            if (timedOut || controller.signal.aborted) {
              throw err;
            }
            const errMsg = err instanceof Error ? err.message : String(err);
            const isTransient =
              errMsg.includes('503') ||
              errMsg.includes('UNAVAILABLE') ||
              errMsg.includes('500');
            if (!isTransient || attempt === 1 || Date.now() - startedAt > 12000) {
              throw err;
            }
            await new Promise((resolve) => setTimeout(resolve, 200));
          }
        }
      } finally {
        clearTimeout(serverTimeout);
        req.off('close', onClientClose);
      }

      if (timedOut) {
        res.status(504).json({
          error: "Délai d'analyse dépassé (timeout). Veuillez réessayer.",
        });
        return;
      }

      if (!responseText && lastError) {
        throw lastError;
      }

      const rawJson = (responseText || '{}')
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const parsed = JSON.parse(rawJson || '{}') as {
        summaryNote?: string;
        items?: RawScannedCaisson[];
      };

      const sanitizedItems = (Array.isArray(parsed.items) ? parsed.items : [])
        .map((item) => {
          const heightCm = clampDim(item.heightCm, 70);
          const widthCm = clampDim(item.widthCm, 60);
          const depthCm = clampDim(item.depthCm, heightCm >= 120 ? 58 : 33);
          const rawQty = Math.round(Number(item.quantity));
          const quantity = Number.isFinite(rawQty) && rawQty >= 1 ? Math.min(100, rawQty) : 1;

          const variantHint =
            typeof item.variantHint === 'string' && VALID_VARIANTS.has(item.variantHint)
              ? item.variantHint
              : 'standard';

          let categoryHint =
            typeof item.categoryHint === 'string' && VALID_CATEGORIES.has(item.categoryHint)
              ? item.categoryHint
              : 'caissons_bas';

          if (!item.categoryHint || !VALID_CATEGORIES.has(item.categoryHint)) {
            if (heightCm >= 120) categoryHint = 'colonnes';
            else if (depthCm <= 42 || heightCm <= 45) categoryHint = 'caissons_hauts';
            else categoryHint = 'caissons_bas';
          }

          return {
            rawText: typeof item.rawText === 'string' ? item.rawText.slice(0, 140) : '',
            heightCm,
            widthCm,
            depthCm,
            quantity,
            variantHint,
            categoryHint,
          };
        })
        .filter((it) => it.heightCm > 0 && it.widthCm > 0 && it.depthCm > 0);

      res.json({
        summaryNote: typeof parsed.summaryNote === 'string' ? parsed.summaryNote : '',
        items: sanitizedItems,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (err instanceof Error && err.name === 'AbortError') {
        if (!res.headersSent) {
          res.status(504).json({
            error: "Délai d'analyse dépassé (timeout). Veuillez réessayer.",
          });
        }
        return;
      }
      if (msg === 'MISSING_GEMINI_API_KEY') {
        res.status(500).json({
          error:
            "Clé API Gemini manquante. Veuillez la configurer dans le panneau Settings > Secrets.",
        });
        return;
      }
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
        res.status(403).json({
          error:
            'Clé API Gemini invalide ou accès refusé. Vérifiez Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        res.status(429).json({
          error: 'Quota Gemini dépassé temporairement. Réessayez dans quelques instants.',
        });
        return;
      }
      if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
        res.status(503).json({
          error: 'Service de lecture momentanément saturé. Réessayez dans quelques secondes.',
        });
        return;
      }
      console.error('Error in /api/scan-caissons:', msg);
      res.status(500).json({
        error: "Impossible d'analyser cette photo pour le moment. Réessayez avec une image plus nette.",
      });
    }
  });

  app.post('/api/scan-sketch', async (req: Request, res: Response) => {
    req.setTimeout(32000);
    res.setTimeout(32000);
    try {
      const body = req.body as
        | { fileBase64?: unknown; mimeType?: unknown; workTypeHint?: unknown }
        | undefined;
      if (!body || typeof body.fileBase64 !== 'string' || typeof body.mimeType !== 'string') {
        res.status(400).json({ error: 'Fichier (image ou PDF) et type MIME requis.' });
        return;
      }

      const mimeType = body.mimeType.toLowerCase().trim();
      if (!ALLOWED_SKETCH_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error: 'Format non supporté. Utilisez une photo (JPEG, PNG, WEBP) ou un PDF.',
        });
        return;
      }

      let base64Data = body.fileBase64.trim();
      const dataUrlPrefixMatch = base64Data.match(/^data:[^;]+;base64,(.+)$/i);
      if (dataUrlPrefixMatch) {
        base64Data = dataUrlPrefixMatch[1];
      }

      if (!base64Data || base64Data.length > 14 * 1024 * 1024) {
        res.status(400).json({ error: 'Fichier vide ou trop volumineux (max 10 Mo).' });
        return;
      }

      if (!/^[A-Za-z0-9+/=\s]+$/.test(base64Data)) {
        res.status(400).json({ error: 'Données base64 invalides.' });
        return;
      }

      const workTypeHint =
        typeof body.workTypeHint === 'string' && VALID_WORK_TYPES.has(body.workTypeHint)
          ? body.workTypeHint
          : 'cuisine';

      const ai = getGeminiClient();

      const systemInstruction = `Métreur menuisier expert (Maroc: Cuisine, Dressing, Placard, Niche). Réponds vite et précisément en JSON (dimensions en MILLIMÈTRES mm).
RÈGLE ABSOLUE ANTI-BLOCAGE : Ne renvoie JAMAIS un résultat vide s'il y a le moindre chiffre ou ligne lisible. Extrais toutes les lignes et cotes visibles. Si une quantité n'est pas écrite, mets quantity=1 par défaut (accepte "1", "2", "3", "x2", "2 pcs", "قطع").
1) Croquis 2D dessinés à la main OU listes manuscrites ("سنيدقات") -> remplir "structures" (ou "directPieces" si 2 cotes de panneau):
   - heightMm (H), widthMm (L), depthMm (P), quantity, dividerCount (montants verticaux intérieurs), shelfCount (étagères).
   - Mots-clés par ligne : "Plaque"/"بلاك", "Évier"/"ليفي"/"حوض", "Haut"/"فوق" (P=330 si absent), "Coin L"/"63"/"كوان" (angle L), "Normal"/"عادي" (caisson fermé haut+bas).
   - Règles Traverses : topStyle="traverses" UNIQUEMENT pour "Plaque"/"بلاك" et "Évier"/"ليفي"/"حوض" (shelfCount=0).
   - Mode "Normal"/"عادي" (ou standard) et "Coin L"/"63"/"كوان" et "Haut"/"فوق": TOUJOURS topStyle="plafond" (fermé haut et bas, sans traverse).
   - shelfCount par défaut selon H (sauf Plaque/Évier=0): H<300->0; 300-549->1; 550-999 (ex: 700mm / 70cm / "السبعين")->2; 1000-1499->3; 1500-2149->4; >=2150->5.
   - backType: "panneau_18mm" (si fond/داريير 18mm/épais), "panneau_8mm" (si 8mm), "none" (si Niche ouverte / sans fond / بدون داريير), sinon "hdf_5mm" (5mm).
   - hasSlidingDoors: true si portes coulissantes / سكة / منزلقة / flèches ↔, sinon false.
2) Listes rapides manuscrites (ex: "70 60 58 — 6 pcs", "70 70 60 58 — 6 pcs", "70x63x33 Coin L", "70x58 x6"):
   - Si 3+ cotes par ligne (ou 2 cotes + mot-clé comme "Plaque", "Évier", "Coin L", "Haut", "Normal"), mets dans "structures".
   - Si uniquement 2 cotes de panneau isolé (L x l + qté, ex: "70x58 — 6 pcs" ou "71.5x39.7 x6"), mets dans "directPieces" et detectedMode="cutting_list".
3) Conversion AUTO cm -> mm: tout nombre < 300 sans unité "mm" (ex: 70, 63, 60, 58, 33, 240) se multiplie par 10 (700, 630, 600, 580, 330, 2400).
4) Défauts si absents: Niche P=300 backType="none"; Dressing/Placard H=2400 P=600 backType="hdf_5mm"; Cuisine Haut ("فوق") H=700 P=330; Cuisine Bas H=700 P=580 topStyle="plafond".`;

      const promptText = `Ouvrage: "${workTypeHint}". Lis chaque ligne, chiffre, croquis 2D ou note manuscrite (سنيدقات) et retourne le JSON exact en mm sans omettre de ligne lisible.`;

      const responseSchema = {
        type: 'object',
        required: ['detectedMode', 'workType', 'summaryNote', 'structures', 'directPieces'],
        properties: {
          detectedMode: {
            type: 'string',
            enum: ['sketch', 'cutting_list'],
          },
          workType: {
            type: 'string',
            enum: ['cuisine', 'dressing', 'placard', 'niche'],
          },
          summaryNote: {
            type: 'string',
            description: 'Résumé court en français des lignes/cotes lues.',
          },
          structures: {
            type: 'array',
            items: {
              type: 'object',
              required: [
                'label',
                'workType',
                'heightMm',
                'widthMm',
                'depthMm',
                'quantity',
                'dividerCount',
                'shelfCount',
                'topStyle',
                'withoutBack',
                'backType',
                'hasSlidingDoors',
              ],
              properties: {
                label: { type: 'string' },
                workType: {
                  type: 'string',
                  enum: ['cuisine', 'dressing', 'placard', 'niche'],
                },
                heightMm: { type: 'number' },
                widthMm: { type: 'number' },
                depthMm: { type: 'number' },
                quantity: { type: 'integer' },
                dividerCount: { type: 'integer' },
                shelfCount: { type: 'integer' },
                topStyle: { type: 'string', enum: ['plafond', 'traverses'] },
                withoutBack: { type: 'boolean' },
                backType: {
                  type: 'string',
                  enum: ['hdf_5mm', 'panneau_8mm', 'panneau_18mm', 'none'],
                },
                hasSlidingDoors: { type: 'boolean' },
                notes: { type: 'string' },
              },
            },
          },
          directPieces: {
            type: 'array',
            items: {
              type: 'object',
              required: [
                'sourceLabel',
                'partName',
                'lengthMm',
                'widthMm',
                'quantity',
                'chantLong',
                'chantLarge',
              ],
              properties: {
                sourceLabel: { type: 'string' },
                partName: { type: 'string' },
                lengthMm: { type: 'number' },
                widthMm: { type: 'number' },
                quantity: { type: 'integer' },
                chantLong: { type: 'integer' },
                chantLarge: { type: 'integer' },
                note: { type: 'string' },
              },
            },
          },
        },
      };

      const mediaBlock =
        mimeType === 'application/pdf'
          ? {
              type: 'document' as const,
              mime_type: 'application/pdf',
              data: base64Data,
            }
          : {
              type: 'image' as const,
              mime_type: mimeType,
              data: base64Data,
            };

      const controller = new AbortController();
      let timedOut = false;
      const serverTimeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 24000);

      const onClientClose = () => {
        if (!res.writableEnded) {
          controller.abort();
        }
      };
      req.on('close', onClientClose);

      let outputText = '';
      let lastError: unknown = null;
      const startedAt = Date.now();

      try {
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const interaction = await ai.interactions.create(
              {
                model: 'gemini-4-hydrogen',
                input: [
                  mediaBlock,
                  {
                    type: 'text',
                    text: promptText,
                  },
                ],
                system_instruction: systemInstruction,
                generation_config: {
                  thinking_level: 'low',
                },
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: responseSchema,
                },
                store: false,
              },
              {
                signal: controller.signal,
                timeout: 22000,
              }
            );
            outputText = (interaction.output_text ?? '').trim();
            if (outputText) break;
          } catch (err: unknown) {
            lastError = err;
            if (timedOut || controller.signal.aborted) {
              throw err;
            }
            const errMsg = err instanceof Error ? err.message : String(err);
            const isTransient =
              errMsg.includes('503') ||
              errMsg.includes('UNAVAILABLE') ||
              errMsg.includes('500');
            if (!isTransient || attempt === 1 || Date.now() - startedAt > 12000) {
              throw err;
            }
            await new Promise((resolve) => setTimeout(resolve, 200));
          }
        }
      } finally {
        clearTimeout(serverTimeout);
        req.off('close', onClientClose);
      }

      if (timedOut) {
        res.status(504).json({
          error:
            "Délai d'analyse dépassé. Veuillez réessayer avec une photo plus claire.",
        });
        return;
      }

      if (!outputText && lastError) {
        throw lastError;
      }

      const cleanOutputJson = (outputText || '{}')
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const parsed = JSON.parse(cleanOutputJson || '{}') as {
        detectedMode?: string;
        workType?: string;
        summaryNote?: string;
        structures?: Array<Record<string, unknown>>;
        directPieces?: Array<Record<string, unknown>>;
      };

      const detectedMode = parsed.detectedMode === 'cutting_list' ? 'cutting_list' : 'sketch';
      const workType =
        typeof parsed.workType === 'string' && VALID_WORK_TYPES.has(parsed.workType)
          ? parsed.workType
          : workTypeHint;

      const validBackTypes = new Set(['hdf_5mm', 'panneau_8mm', 'panneau_18mm', 'none']);

      const structures = (Array.isArray(parsed.structures) ? parsed.structures : []).map(
        (s, idx) => {
          const wt =
            typeof s.workType === 'string' && VALID_WORK_TYPES.has(s.workType)
              ? s.workType
              : workType;
          const defH = wt === 'dressing' || wt === 'placard' ? 2400 : wt === 'niche' ? 2000 : 700;
          const defL = wt === 'niche' ? 1000 : 800;
          const defP = wt === 'niche' ? 300 : wt === 'dressing' || wt === 'placard' ? 600 : 580;
          const rawQty = Math.round(Number(s.quantity));
          const rawDiv = Math.round(Number(s.dividerCount));
          const rawSh = Math.round(Number(s.shelfCount));
          const withoutBack = typeof s.withoutBack === 'boolean' ? s.withoutBack : wt === 'niche';
          let backType =
            typeof s.backType === 'string' && validBackTypes.has(s.backType)
              ? s.backType
              : withoutBack
                ? 'none'
                : 'hdf_5mm';
          if (withoutBack) backType = 'none';

          const labelStr =
            typeof s.label === 'string' && s.label.trim()
              ? s.label.trim().slice(0, 140)
              : `${wt.toUpperCase()} #${idx + 1}`;
          const hMm = clampMm(s.heightMm, defH);
          const wMm = clampMm(s.widthMm, defL);
          const dMm = clampMm(s.depthMm, defP, 80, 1500);
          const upperLabel = labelStr.toUpperCase();
          const isNormalLabel = /\bNORMAL\b/i.test(upperLabel) || labelStr.includes('عادي');
          const isAngleLabel =
            upperLabel.includes('EN L') ||
            upperLabel.includes('COIN L') ||
            upperLabel.includes('EN C') ||
            labelStr.includes('كوان') ||
            wMm === 630;
          const isPlaqueOrEvier =
            !isNormalLabel &&
            !isAngleLabel &&
            (upperLabel.includes('PLAQUE') ||
              upperLabel.includes('EVIER') ||
              upperLabel.includes('ÉVIER') ||
              labelStr.includes('حوض') ||
              labelStr.includes('ليفي') ||
              labelStr.includes('بلاك'));
          const defaultShelves = isPlaqueOrEvier
            ? 0
            : hMm < 300
              ? 0
              : hMm < 550
                ? 1
                : hMm < 1000
                  ? 2
                  : hMm < 1500
                    ? 3
                    : hMm < 2150
                      ? 4
                      : 5;

          return {
            label: labelStr,
            workType: wt,
            heightMm: hMm,
            widthMm: wMm,
            depthMm: dMm,
            quantity: Number.isFinite(rawQty) && rawQty >= 1 ? Math.min(100, rawQty) : 1,
            dividerCount: Number.isFinite(rawDiv) && rawDiv >= 0 ? Math.min(20, rawDiv) : 0,
            shelfCount:
              Number.isFinite(rawSh) && rawSh >= 0 ? Math.min(40, rawSh) : defaultShelves,
            topStyle:
              isNormalLabel || isAngleLabel
                ? 'plafond'
                : s.topStyle === 'traverses' && isPlaqueOrEvier
                  ? 'traverses'
                  : isPlaqueOrEvier
                    ? 'traverses'
                    : 'plafond',
            withoutBack: backType === 'none',
            backType,
            hasSlidingDoors: Boolean(s.hasSlidingDoors),
            notes: typeof s.notes === 'string' ? s.notes.slice(0, 180) : '',
          };
        }
      );

      const directPieces = (Array.isArray(parsed.directPieces) ? parsed.directPieces : [])
        .map((p) => {
          const rawQty = Math.round(Number(p.quantity));
          const cL = Math.round(Number(p.chantLong));
          const cW = Math.round(Number(p.chantLarge));
          return {
            sourceLabel:
              typeof p.sourceLabel === 'string' && p.sourceLabel.trim()
                ? p.sourceLabel.trim().slice(0, 120)
                : 'Liste scannée',
            partName:
              typeof p.partName === 'string' && p.partName.trim()
                ? p.partName.trim().slice(0, 120)
                : 'Pièce découpée',
            lengthMm: clampMm(p.lengthMm, 700, 20, 4500),
            widthMm: clampMm(p.widthMm, 300, 20, 4500),
            quantity: Number.isFinite(rawQty) && rawQty >= 1 ? Math.min(200, rawQty) : 1,
            chantLong: Number.isFinite(cL) ? Math.max(0, Math.min(2, cL)) : 1,
            chantLarge: Number.isFinite(cW) ? Math.max(0, Math.min(2, cW)) : 0,
            note: typeof p.note === 'string' ? p.note.slice(0, 120) : '',
          };
        })
        .filter((p) => p.lengthMm > 0 && p.widthMm > 0);

      res.json({
        detectedMode,
        workType,
        summaryNote: typeof parsed.summaryNote === 'string' ? parsed.summaryNote : '',
        structures,
        directPieces,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (err instanceof Error && err.name === 'AbortError') {
        if (!res.headersSent) {
          res.status(504).json({
            error: "Délai d'analyse dépassé (timeout). Veuillez réessayer.",
          });
        }
        return;
      }
      if (msg === 'MISSING_GEMINI_API_KEY') {
        res.status(500).json({
          error:
            'Clé API Gemini manquante. Veuillez la configurer dans Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
        res.status(403).json({
          error: 'Clé API Gemini invalide ou accès refusé. Vérifiez Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        res.status(429).json({
          error: 'Quota Gemini dépassé temporairement. Réessayez dans quelques instants.',
        });
        return;
      }
      if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
        res.status(503).json({
          error: 'Service IA momentanément saturé. Réessayez dans quelques secondes.',
        });
        return;
      }
      console.error('Error in /api/scan-sketch:', msg);
      res.status(500).json({
        error:
          "Impossible d'analyser ce croquis ou document pour le moment. Essayez une image ou un PDF plus net.",
      });
    }
  });

  let cachedSingleFileHtml: { mtimeMs: number; html: string } | null = null;
  let activeViteBuild: Promise<void> | null = null;

  const getLatestCodeMtime = (dirPath: string): number => {
    let latest = 0;
    if (!fs.existsSync(dirPath)) return latest;
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      if (entry.name === 'assets' || entry.name === 'node_modules' || entry.name === 'dist') {
        continue;
      }
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        latest = Math.max(latest, getLatestCodeMtime(fullPath));
      } else if (entry.isFile()) {
        latest = Math.max(latest, fs.statSync(fullPath).mtimeMs);
      }
    }
    return latest;
  };

  const collectImageFiles = (dirPath: string, rootDir: string): string[] => {
    const out: string[] = [];
    if (!fs.existsSync(dirPath)) return out;
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        out.push(...collectImageFiles(fullPath, rootDir));
      } else if (entry.isFile() && /\.(jpe?g|png|webp)$/i.test(entry.name)) {
        out.push(path.relative(rootDir, fullPath).split(path.sep).join('/'));
      }
    }
    return out;
  };

  const toInlineDataUrl = async (absPath: string): Promise<string> => {
    const ext = path.extname(absPath).toLowerCase();
    let buf = fs.readFileSync(absPath);
    let mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    if (buf.length > 120 * 1024) {
      try {
        const result = await execFileAsync(
          'convert',
          [absPath, '-resize', '720x720>', '-quality', '75', 'jpeg:-'],
          { encoding: 'buffer', maxBuffer: 5 * 1024 * 1024 }
        );
        if (Buffer.isBuffer(result.stdout) && result.stdout.length > 0) {
          buf = result.stdout;
          mime = 'image/jpeg';
        }
      } catch {
        // Fallback to original file bytes if ImageMagick is unavailable
      }
    }
    return `data:${mime};base64,${buf.toString('base64')}`;
  };

  app.get('/api/export-app-html', async (req: Request, res: Response) => {
    const session = extractBearerSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({
        error: "Export HTML technique réservé à l'espace Propriétaire (Admin).",
      });
      return;
    }
    try {
      const rootDir = process.cwd();
      const distDir = path.resolve(rootDir, 'dist');
      const indexHtmlPath = path.join(distDir, 'index.html');
      const srcDir = path.resolve(rootDir, 'src');

      const distMtime = fs.existsSync(indexHtmlPath) ? fs.statSync(indexHtmlPath).mtimeMs : 0;
      const srcMtime = IS_PRODUCTION ? 0 : getLatestCodeMtime(srcDir);

      if (!fs.existsSync(indexHtmlPath) || (!IS_PRODUCTION && srcMtime > distMtime)) {
        if (!activeViteBuild) {
          activeViteBuild = (async () => {
            try {
              const { build } = await import('vite');
              await build({ logLevel: 'silent' });
            } finally {
              activeViteBuild = null;
            }
          })();
        }
        await activeViteBuild;
      }

      const currentDistMtime = fs.statSync(indexHtmlPath).mtimeMs;
      if (cachedSingleFileHtml && cachedSingleFileHtml.mtimeMs === currentDistMtime) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="SK_KOUZINA_App_Hors_Ligne.html"'
        );
        res.send(cachedSingleFileHtml.html);
        return;
      }

      let html = fs.readFileSync(indexHtmlPath, 'utf8');
      const assetsDir = path.join(distDir, 'assets');
      const assetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];

      const jsFile = assetFiles.find((f) => /^index-.*\.js$/.test(f));
      const cssFile = assetFiles.find((f) => /^index-.*\.css$/.test(f));

      if (!jsFile || !cssFile) {
        res.status(500).json({ error: 'Fichiers de build introuvables pour export HTML.' });
        return;
      }

      const cssContent = fs
        .readFileSync(path.join(assetsDir, cssFile), 'utf8')
        .split('</style')
        .join('<\\/style');

      let jsContent = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8');

      // Neutralize workbox dynamic import and import.meta so file:// single-file runs with zero external files
      jsContent = jsContent
        .replace(
          /await\s+__vitePreload\([\s\S]*?workbox-window[\s\S]*?\}\s*,\s*\[\]\s*\)/g,
          'Promise.reject(new Error("singlefile"))'
        )
        .replace(/import\.meta\.resolve/g, 'undefined')
        .replace(/import\.meta\.url/g, 'window.location.href');

      // Embed product and showroom images as data URLs so all photos render offline in the single HTML file
      const imagesRoot = path.resolve(rootDir, 'src/assets/images');
      const relImages = collectImageFiles(imagesRoot, rootDir);
      for (const relPath of relImages) {
        const webPath = `/${relPath}`;
        if (jsContent.includes(webPath)) {
          const dataUrl = await toInlineDataUrl(path.resolve(rootDir, relPath));
          jsContent = jsContent.split(webPath).join(dataUrl);
        }
      }

      let isModuleScript = true;
      try {
        const esbuild = await import('esbuild');
        const transformed = await esbuild.transform(jsContent, {
          format: 'iife',
          minify: true,
          target: ['es2020'],
        });
        jsContent = transformed.code;
        isModuleScript = false;
      } catch {
        // Fallback to inline ES module script if esbuild is unavailable
      }

      const safeJs = jsContent.split('</script').join('<\\/script');

      // Inline SVG favicon and strip external asset/SW links
      const iconPath = path.resolve(rootDir, 'public/icon.svg');
      const inlineIconTag = fs.existsSync(iconPath)
        ? `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${fs
            .readFileSync(iconPath)
            .toString('base64')}" />`
        : '';

      html = html
        .replace(/<link[^>]+rel="manifest"[^>]*>/gi, '')
        .replace(/<link[^>]+rel="apple-touch-icon"[^>]*>/gi, '')
        .replace(/<link[^>]+rel="icon"[^>]*>/gi, '')
        .replace(/<link[^>]+rel="stylesheet"[^>]+href="\/assets\/[^"]+"[^>]*>/gi, '')
        .replace(/<script[^>]+src="\/assets\/[^"]+"[^>]*><\/script>/gi, '')
        .replace('</head>', () => `${inlineIconTag}\n<style>${cssContent}</style>\n</head>`)
        .replace('</body>', () =>
          isModuleScript
            ? `<script type="module">${safeJs}</script>\n</body>`
            : `<script>${safeJs}</script>\n</body>`
        );

      cachedSingleFileHtml = { mtimeMs: currentDistMtime, html };

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="SK_KOUZINA_App_Hors_Ligne.html"'
      );
      res.send(html);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Error in /api/export-app-html:', msg);
      res.status(500).json({ error: "Impossible de générer le fichier HTML hors ligne." });
    }
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const hasBuiltDist = fs.existsSync(distIndexPath);
  const shouldServeBuiltDist =
    hasBuiltDist &&
    (IS_PRODUCTION ||
      process.env.RENDER === 'true' ||
      Boolean(process.env.DATABASE_URL));

  if (shouldServeBuiltDist) {
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      if (!fs.existsSync(distIndexPath)) {
        res.status(503).send('Application build not found. Please run npm run build.');
        return;
      }
      res.sendFile(distIndexPath);
    });
  } else {
    process.env.DISABLE_HMR = process.env.DISABLE_HMR || 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    if (process.env.DISABLE_HMR === 'true') {
      app.use('/@vite/client', (req, res, next) => {
        const origEnd = res.end.bind(res);
        const origWrite = res.write.bind(res);
        const chunks: Buffer[] = [];
        res.write = ((chunk: unknown, ..._args: unknown[]) => {
          if (chunk) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
          }
          return true;
        }) as typeof res.write;
        res.end = ((chunk?: unknown, ..._args: unknown[]) => {
          if (chunk && typeof chunk !== 'function') {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
          }
          const body = Buffer.concat(chunks)
            .toString('utf8')
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR disabled in AI Studio */'
            )
            .replace(
              'setupForwardConsoleHandler(transport, forwardConsole);',
              '/* forwardConsole disabled */'
            )
            .replace(
              /this\.transport\.send\(payload\)\.catch\(\(err\)\s*=>\s*\{\s*this\.logger\.error\(err\);\s*\}\);/,
              '/* HMR send disabled in AI Studio */'
            );
          res.removeHeader('Content-Length');
          res.removeHeader('ETag');
          res.write = origWrite;
          return origEnd(body);
        }) as typeof res.end;
        next();
      });
    }
    app.use(vite.middlewares);
  }

  if (isExternalDatabaseUrlMode()) {
    try {
      await ensureExternalDatabaseSchema();
    } catch (err) {
      console.error('External PostgreSQL schema bootstrap failed (will retry on request):', err);
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SK KOUZINA server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
