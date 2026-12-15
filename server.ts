import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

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

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  app.post('/api/scan-caissons', async (req: Request, res: Response) => {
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
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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

      const modelsToTry = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
      let responseText = '';
      let lastError: unknown = null;

      for (let attempt = 0; attempt < modelsToTry.length; attempt += 1) {
        const model = modelsToTry[attempt];
        try {
          const response = await ai.models.generateContent({
            model,
            contents,
            config: requestConfig,
          });
          responseText = (response.text ?? '').trim();
          if (responseText) break;
        } catch (err: unknown) {
          lastError = err;
          const errMsg = err instanceof Error ? err.message : String(err);
          const isTransient =
            errMsg.includes('503') ||
            errMsg.includes('UNAVAILABLE') ||
            errMsg.includes('500') ||
            errMsg.includes('429') ||
            errMsg.includes('RESOURCE_EXHAUSTED');
          if (!isTransient || attempt === modelsToTry.length - 1) {
            throw err;
          }
          await new Promise((resolve) => setTimeout(resolve, 450 * (attempt + 1)));
        }
      }

      if (!responseText && lastError) {
        throw lastError;
      }

      const rawJson = responseText || '{}';
      const parsed = JSON.parse(rawJson) as {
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
