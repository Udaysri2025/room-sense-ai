import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import {
  isOpenVocabAvailable,
  runServerOpenVocabDetection,
} from './server/openVocabDetector.ts';
import {
  AnalyzeRoomInputSchema,
  CompareScansInputSchema,
  QuotaExhaustedError,
  analyzeRoomImage,
  compareRoomScans,
  getQuotaStatus,
} from './server/visionEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Simple per-IP sliding window rate limiter for AI endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 20;
  const current = rateBuckets.get(ip);
  if (!current || now > current.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxRequests) {
    return false;
  }
  current.count += 1;
  return true;
}

const OpenVocabInputSchema = z.object({
  imageBase64: z.string().min(60).max(12_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  prompts: z.array(z.string().min(1).max(60)).max(32).optional(),
  confidenceThreshold: z.number().min(0.05).max(0.95).optional(),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    const hasGeminiKey =
      Boolean(process.env.GEMINI_API_KEY) &&
      process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY';
    const quota = getQuotaStatus();
    res.json({
      status: 'ok',
      aiConfigured: hasGeminiKey,
      quotaCooldownUntil: quota.quotaCooldownUntil,
      openVocabAvailable: isOpenVocabAvailable(),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/open-vocab-detect', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many open-vocabulary detection requests. Please wait a moment.',
      });
      return;
    }

    if (!isOpenVocabAvailable()) {
      res.status(503).json({
        error: 'Open-vocabulary vision probe requires GEMINI_API_KEY on the server.',
      });
      return;
    }

    const parsed = OpenVocabInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid open-vocabulary payload.',
        details: parsed.error.issues.slice(0, 3).map((i) => i.message),
      });
      return;
    }

    try {
      const result = await runServerOpenVocabDetection({
        imageBase64: parsed.data.imageBase64,
        mimeType: parsed.data.mimeType,
        prompts: parsed.data.prompts,
        confidenceThreshold: parsed.data.confidenceThreshold,
      });
      res.json({
        modelId: 'open-vocab-prompted-vision',
        ...result,
      });
    } catch (err: unknown) {
      if (err instanceof QuotaExhaustedError) {
        res.status(429).json({
          error: 'Cloud AI quota reached temporarily; cooldown active.',
          quotaExhausted: true,
          cooldownUntil: err.cooldownUntil,
        });
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      console.error('Open-vocab detection failed:', err);
      res.status(500).json({
        error: `Open-vocabulary detector failed (${message.slice(0, 120)}).`,
      });
    }
  });

  app.post('/api/analyze-room', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many scan requests in a short window. Please wait a moment before scanning again.',
        quotaExhausted: false,
      });
      return;
    }

    const parsed = AnalyzeRoomInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid scan payload. Ensure a valid image and room profile are provided.',
        details: parsed.error.issues.slice(0, 3).map((i) => i.message),
      });
      return;
    }

    try {
      const analysis = await analyzeRoomImage(parsed.data);
      res.json(analysis);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Room analysis failed:', err);

      if (err instanceof QuotaExhaustedError) {
        res.status(429).json({
          error: 'Cloud AI quota limit reached. Switched to on-device YOLO + CV cooldown.',
          quotaExhausted: true,
          cooldownUntil: err.cooldownUntil,
        });
        return;
      }

      if (message === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({
          error:
            'Gemini AI key is not configured on the server. Please verify GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
        const quota = getQuotaStatus();
        res.status(429).json({
          error: 'AI quota limit reached temporarily. Switched cleanly to local detection.',
          quotaExhausted: true,
          cooldownUntil: quota.quotaCooldownUntil,
        });
        return;
      }
      if (
        message.includes('403') ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('API_KEY_INVALID') ||
        message.includes('API key not valid')
      ) {
        res.status(403).json({
          error: 'Server AI credentials were rejected. Check GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (message.includes('404') || message.includes('NOT_FOUND')) {
        res.status(502).json({
          error: 'Selected vision model is temporarily unavailable. Please retry in a moment.',
        });
        return;
      }
      res.status(500).json({
        error: `Room analysis service encountered a temporary error (${message.slice(0, 140)}). Please try again.`,
      });
    }
  });

  app.post('/api/compare-scans', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many comparison requests. Please wait a moment.',
      });
      return;
    }

    const parsed = CompareScansInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid scan comparison payload.',
      });
      return;
    }

    try {
      const comparison = await compareRoomScans(parsed.data);
      res.json(comparison);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      console.error('Scan comparison failed:', message);
      res.status(500).json({
        error: 'Unable to compare the selected scans right now.',
      });
    }
  });

  if (!IS_PROD) {
    process.env.DISABLE_HMR = 'true';
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function createHotContext() {
  return {
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(id) { return id; }
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
`);
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RoomSense AI server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RoomSense AI server:', err);
  process.exit(1);
});
