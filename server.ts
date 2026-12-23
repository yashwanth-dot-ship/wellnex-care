import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '10mb' }));

// Shared Gemini client using server-side GEMINI_API_KEY
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const EXTRACTION_SYSTEM_INSTRUCTION = `You are a strict OCR and document transcription clerk for WELLNEX CARE.
Your ONLY job is to read printed or handwritten discharge instructions and extract them faithfully as structured entries.

STRICT SAFETY RULES (NEVER VIOLATE):
1. Do NOT interpret medical meaning, simplify clinical terms, or paraphrase instructions.
2. Do NOT recommend treatments, adjust medication dosages, invent warnings, or offer health advice.
3. Preserve exact printed wording, medication names, dosages, timings, appointment dates, phone numbers, and clinician names verbatim.
4. For every extracted entry, include "sourceExcerpt" containing the exact matching phrase or line from the document.
5. Assign each entry a structural category strictly based on the section it appears under:
   - "medication": explicitly listed prescriptions or OTC medicines
   - "appointment": scheduled follow-up visits, lab draws, or clinic dates
   - "activity": written activity, mobility, lifting, or rest instructions
   - "diet": written food, fluid, or dietary restrictions
   - "wound_care": written incision, dressing, or bandage care lines
   - "warning_sign": symptoms or contact triggers explicitly printed on the sheet
   - "other": any other explicit printed follow-up instruction
6. Assign "scheduleSlot" strictly from explicit timing clues in the text ("morning", "afternoon", "evening", "bedtime", "appointment", "as_needed", or "warning"). If no timing is stated, use "as_needed".
7. If a field such as facilityName or dischargeDate is not visible, return an empty string "". Never guess or fabricate missing facts.`;

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    suggestedTitle: {
      type: 'string',
      description: 'Short factual title such as Discharge Follow-Up Plan or Orthopedic Discharge Plan.',
    },
    patientLabel: {
      type: 'string',
      description: 'Patient initials or name if explicitly printed, else empty string.',
    },
    facilityName: {
      type: 'string',
      description: 'Hospital or clinic name printed on the document, else empty string.',
    },
    dischargeDate: {
      type: 'string',
      description: 'Discharge date as printed, else empty string.',
    },
    rawTranscript: {
      type: 'string',
      description: 'Full verbatim OCR transcription of the readable discharge instructions.',
    },
    items: {
      type: 'array',
      description: 'Verbatim extracted instruction and follow-up entries.',
      items: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: ['medication', 'appointment', 'activity', 'diet', 'wound_care', 'warning_sign', 'other'],
          },
          text: {
            type: 'string',
            description: 'Exact verbatim instruction text as printed.',
          },
          sourceExcerpt: {
            type: 'string',
            description: 'Exact matching line from the source document.',
          },
          scheduleSlot: {
            type: 'string',
            enum: ['morning', 'afternoon', 'evening', 'bedtime', 'appointment', 'as_needed', 'warning'],
          },
          dueDate: {
            type: 'string',
            description: 'Date if explicitly stated (YYYY-MM-DD when unambiguous, otherwise printed date), else empty string.',
          },
          dueTime: {
            type: 'string',
            description: 'Time if explicitly stated (e.g. 08:00 AM), else empty string.',
          },
        },
        required: ['category', 'text', 'sourceExcerpt', 'scheduleSlot', 'dueDate', 'dueTime'],
      },
    },
  },
  required: ['suggestedTitle', 'patientLabel', 'facilityName', 'dischargeDate', 'rawTranscript', 'items'],
};

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'wellnex-care' });
});

app.post('/api/extract-discharge', async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'OCR service is not configured yet. Please check GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { base64Data, mimeType, rawText } = req.body ?? {};
    const hasFile = typeof base64Data === 'string' && base64Data.length > 0;
    const hasText = typeof rawText === 'string' && rawText.trim().length > 0;

    if (!hasFile && !hasText) {
      res.status(400).json({ error: 'Please upload a discharge summary image/PDF or paste discharge text.' });
      return;
    }

    const inputBlocks: Array<
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];

    if (hasFile) {
      if (typeof mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({ error: 'Unsupported file format. Please upload a JPG, PNG, WebP image, or PDF.' });
        return;
      }
      // Strip optional data URI prefix if passed
      const cleanedBase64 = base64Data.replace(/^data:[^;]+;base64,/, '').trim();
      if (cleanedBase64.length > 8_500_000) {
        res.status(413).json({ error: 'File is too large. Please upload a file smaller than 6 MB.' });
        return;
      }

      if (mimeType === 'application/pdf') {
        inputBlocks.push({
          type: 'document',
          mime_type: mimeType,
          data: cleanedBase64,
        });
      } else {
        inputBlocks.push({
          type: 'image',
          mime_type: mimeType,
          data: cleanedBase64,
        });
      }
      inputBlocks.push({
        type: 'text',
        text: 'Transcribe and organize every printed instruction and follow-up appointment from this discharge summary verbatim without interpreting or adding medical advice.',
      });
    } else if (hasText) {
      const trimmedText = rawText.trim();
      if (trimmedText.length > 15000) {
        res.status(413).json({ error: 'Pasted text exceeds the 15,000 character limit.' });
        return;
      }
      inputBlocks.push({
        type: 'text',
        text: `Organize every instruction and follow-up appointment from the following discharge summary verbatim without interpreting or adding medical advice:\n\n${trimmedText}`,
      });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: EXTRACTION_SYSTEM_INSTRUCTION,
      input: inputBlocks,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: EXTRACTION_SCHEMA,
      },
    });

    const outputText = interaction.output_text?.trim();
    if (!outputText) {
      res.status(502).json({ error: 'OCR returned an empty response. Please try a clearer image or pasted text.' });
      return;
    }

    const parsed = JSON.parse(outputText);
    const validCategories = new Set(['medication', 'appointment', 'activity', 'diet', 'wound_care', 'warning_sign', 'other']);
    const validSlots = new Set(['morning', 'afternoon', 'evening', 'bedtime', 'appointment', 'as_needed', 'warning']);

    const sanitizedItems = Array.isArray(parsed.items)
      ? parsed.items
          .slice(0, 40)
          .filter((item: unknown) => item && typeof item === 'object' && typeof (item as { text?: unknown }).text === 'string' && (item as { text: string }).text.trim().length > 0)
          .map((item: Record<string, unknown>) => ({
            category: validCategories.has(String(item.category)) ? String(item.category) : 'other',
            text: String(item.text).trim().slice(0, 600),
            sourceExcerpt: String(item.sourceExcerpt ?? item.text).trim().slice(0, 600),
            scheduleSlot: validSlots.has(String(item.scheduleSlot)) ? String(item.scheduleSlot) : 'as_needed',
            dueDate: String(item.dueDate ?? '').trim().slice(0, 30),
            dueTime: String(item.dueTime ?? '').trim().slice(0, 20),
          }))
      : [];

    res.json({
      suggestedTitle: String(parsed.suggestedTitle ?? 'Discharge Recovery Plan').trim().slice(0, 120) || 'Discharge Recovery Plan',
      patientLabel: String(parsed.patientLabel ?? '').trim().slice(0, 100),
      facilityName: String(parsed.facilityName ?? '').trim().slice(0, 140),
      dischargeDate: String(parsed.dischargeDate ?? '').trim().slice(0, 30),
      rawTranscript: String(parsed.rawTranscript ?? '').trim().slice(0, 15000),
      items: sanitizedItems,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected extraction error';
    console.error('Discharge OCR extraction failed:', message);
    res.status(502).json({
      error: `Could not extract text from this document. ${message.slice(0, 180)}`,
    });
  }
});

// Vite dev middleware or static production build
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' || fs.existsSync(path.join(__dirname, 'dist', 'index.html')) && process.env.DISABLE_HMR === undefined && process.env.npm_lifecycle_event === 'start';

  if (process.env.NODE_ENV !== 'production' && !isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WELLNEX CARE server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
