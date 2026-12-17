import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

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

  app.post('/api/scan-caissons', async (req: Request, res: Response) => {
    req.setTimeout(95000);
    res.setTimeout(95000);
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

      const requestConfig = {
        thinkingConfig: { thinkingBudget: 0 },
        systemInstruction:
          'Menuiserie cuisine/dressing Maroc. Lis chaque ligne de caisson manuscrite sur la photo dans l’ordre sans omettre de doublons. Format carnet: "H . L . P" en cm (ex "70 . 80 . 33" => H=70, L=80, P=33; "70 63 . 33 . coin. L" => H=70, L=63, P=33, variantHint="coin_l"; "70 - 93 - 58 coin. L" => H=70, L=93, P=58, variantHint="coin_l"). Convertis mm en cm (700->70). Profondeur: haut=33/35, bas/colonne=58/60.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['summaryNote', 'items'],
          properties: {
            summaryNote: {
              type: Type.STRING,
              description: 'Brève remarque en français sur la lecture effectuée.',
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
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
                  rawText: {
                    type: Type.STRING,
                    description: 'Texte exact lu sur la ligne (ex: 70 63 . 33 . coin. L).',
                  },
                  heightCm: {
                    type: Type.NUMBER,
                    description: 'Hauteur du caisson en cm (ex: 70).',
                  },
                  widthCm: {
                    type: Type.NUMBER,
                    description: 'Largeur du caisson en cm (ex: 80).',
                  },
                  depthCm: {
                    type: Type.NUMBER,
                    description: 'Profondeur du caisson en cm (ex: 33 ou 58).',
                  },
                  quantity: {
                    type: Type.INTEGER,
                    description: 'Quantité pour cette ligne (1 par défaut).',
                  },
                  variantHint: {
                    type: Type.STRING,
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
                    type: Type.STRING,
                    enum: ['caissons_bas', 'caissons_hauts', 'colonnes', 'dressing'],
                  },
                },
              },
            },
          },
        },
      };

      const contents = {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          {
            text:
              'Lis toutes les lignes de caissons (cuisine / dressing) sur cette feuille ou photo et extrais leurs dimensions et spécificités en JSON.',
          },
        ],
      };

      const controller = new AbortController();
      let timedOut = false;
      const serverTimeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 89000);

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
            const response = await ai.models.generateContent({
              model: 'gemini-2.5-flash',
              contents,
              config: {
                ...requestConfig,
                abortSignal: controller.signal,
              },
            });
            responseText = (response.text ?? '').trim();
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
            if (!isTransient || attempt === 1 || Date.now() - startedAt > 45000) {
              throw err;
            }
            await new Promise((resolve) => setTimeout(resolve, 250));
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
1) Croquis 2D dessinés à la main -> mode="sketch", remplir "structures":
   - heightMm (H), widthMm (L), depthMm (P), quantity, dividerCount (montants verticaux intérieurs), shelfCount (étagères).
   - Mode "Normal" / "عادي" (ou défaut standard) et "Coin L" / "EN L": TOUJOURS topStyle="plafond" (fermé haut et bas, sans traverse).
   - topStyle="traverses" UNIQUEMENT pour les types "Plaque" ou "Évier" (dans ce cas shelfCount=0).
   - shelfCount par défaut selon H (sauf Plaque/Évier=0): H<300->0; 300-549->1; 550-999 (ex: 700mm/70cm)->2; 1000-1499->3; 1500-2149->4; >=2150->5.
   - backType: "panneau_18mm" (si fond/داريير 18mm/épais), "panneau_8mm" (si 8mm), "none" (si Niche ouverte / sans fond / بدون داريير), sinon "hdf_5mm" (5mm).
   - hasSlidingDoors: true si portes coulissantes / سكة / منزلقة / flèches ↔, sinon false.
2) Listes rapides manuscrites (ex: "70 60 58 — 6 pcs", "70 70 60 58 — 6 pcs", "70x58 x6", "10 x 80 x 33"):
   - Si 3+ cotes par ligne (H L P, ou H H L P comme "70 70 60 58 — 6 pcs" -> H=700 L=600 P=580 qty=6), mets dans "structures".
   - Si 2 cotes de panneau (L x l + qté, ex: "70x58 — 6 pcs" ou "71.5x39.7 x6"), mets dans "directPieces" et detectedMode="cutting_list".
3) Conversion AUTO cm -> mm: tout nombre < 300 sans unité "mm" (ex: 70, 60, 58, 33, 240) se multiplie par 10 (700, 600, 580, 330, 2400).
4) Défauts si absents: Niche P=300 backType="none"; Dressing/Placard H=2400 P=600 backType="hdf_5mm"; Cuisine H=700 P=580 (ou haut P=330) topStyle="plafond".`;

      const promptText = `Ouvrage: "${workTypeHint}". Lis ce croquis 2D ou cette liste manuscrite et retourne le JSON exact en mm.`;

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
          const upperLabel = labelStr.toUpperCase();
          const isNormalLabel = /\bNORMAL\b/i.test(upperLabel) || labelStr.includes('عادي');
          const isAngleLabel =
            upperLabel.includes('EN L') ||
            upperLabel.includes('COIN L') ||
            upperLabel.includes('EN C');
          const isPlaqueOrEvier =
            !isNormalLabel &&
            !isAngleLabel &&
            (upperLabel.includes('PLAQUE') ||
              upperLabel.includes('EVIER') ||
              upperLabel.includes('ÉVIER') ||
              labelStr.includes('حوض') ||
              labelStr.includes('بلاك'));
          const hMm = clampMm(s.heightMm, defH);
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
            widthMm: clampMm(s.widthMm, defL),
            depthMm: clampMm(s.depthMm, defP, 80, 1500),
            quantity: Number.isFinite(rawQty) && rawQty >= 1 ? Math.min(100, rawQty) : 1,
            dividerCount: Number.isFinite(rawDiv) && rawDiv >= 0 ? Math.min(20, rawDiv) : 0,
            shelfCount:
              Number.isFinite(rawSh) && rawSh >= 0 ? Math.min(40, rawSh) : defaultShelves,
            topStyle:
              isNormalLabel || isAngleLabel
                ? 'plafond'
                : s.topStyle === 'traverses' && isPlaqueOrEvier
                  ? 'traverses'
                  : s.topStyle === 'traverses'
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

  app.get('/api/export-app-html', async (_req: Request, res: Response) => {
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

  if (IS_PRODUCTION) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SK KOUZINA server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
