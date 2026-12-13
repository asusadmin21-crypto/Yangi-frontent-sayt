import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const LANG_INSTRUCTIONS: Record<'uz' | 'ru' | 'en', string> = {
  uz: "Javobni faqat zamonaviy O'zbek lotin alifbosida (o', g', sh, ch, ' belgilarini to'g'ri qo'llab), juda sodda, tushunarli va aniq tilda yozing.",
  ru: 'Отвечайте на русском языке — просто, понятно, точно и структурированно.',
  en: 'Respond in clear, simple, accurate English.',
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/ai-search', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        query?: unknown;
        context?: unknown;
        history?: unknown;
        lang?: unknown;
      };
      const rawQuery = typeof body?.query === 'string' ? body.query.trim() : '';
      const context = typeof body?.context === 'string' ? body.context.trim() : '';
      const lang: 'uz' | 'ru' | 'en' =
        body?.lang === 'ru' || body?.lang === 'en' ? body.lang : 'uz';
      const historyList = Array.isArray(body?.history)
        ? body.history
            .filter(
              (m): m is { role: 'user' | 'assistant'; text: string } =>
                Boolean(m) &&
                (m.role === 'user' || m.role === 'assistant') &&
                typeof m.text === 'string' &&
                m.text.trim().length > 0
            )
            .slice(-6)
        : [];

      if (!rawQuery || rawQuery.length > 2500) {
        res.status(400).json({
          error: "Savol matni 1 tadan 2500 tagacha belgi bo'lishi kerak.",
        });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Serverda GEMINI_API_KEY sozlanmagan.',
        });
        return;
      }

      const historyText =
        historyList.length > 0
          ? `\nOldingi suhbat:\n${historyList.map((h) => `${h.role === 'user' ? "O'quvchi" : 'Ustoz AI'}: ${h.text}`).join('\n')}`
          : '';
      const contextText = context ? `\nJoriy bo'lim / mavzu / kod konteksti:\n${context}` : '';

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `${rawQuery}${contextText}${historyText}`,
        config: {
          systemInstruction: `You are "Ustoz AI", a patient, practical mentor and universal tutor. Help the learner solve any problem, error, code bug, lesson question, test question, or concept clearly and step by step. ${LANG_INSTRUCTIONS[lang]} Return JSON with: 1) title: short clear title of the answer, 2) summary: clear, direct explanation solving the learner's question or issue, 3) practicalPoints: 2 to 4 useful key facts, steps, or tips, 4) codeExample: if relevant to code, math, or a structured example, provide clean code/example; otherwise return "".`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              practicalPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              codeExample: { type: Type.STRING },
            },
            required: ['title', 'summary', 'practicalPoints', 'codeExample'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: "AI xizmatidan bo'sh javob keldi." });
        return;
      }

      res.json(JSON.parse(rawText));
    } catch (err) {
      const message = err instanceof Error ? err.message : "AI so'rovida xatolik yuz berdi.";
      console.error('AI search error:', err);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  
app.post('/api/mentor-ai', async (req, res) => {
  try {
    const question = String(req.body?.question || '').trim();
    const context = String(req.body?.context || '').trim();
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];
    const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || process.env.API_KEY;

    if (!apiKey) {
      return res.status(200).json({
        ok: false,
        reason: 'NO_API_KEY',
        answer: ''
      });
    }

    const systemInstruction =
      'Siz "Imkoniyatlar Kaliti" va "FrontendCore Mastery" akademiyasining tajribali AI Ustozisiz. ' +
      'Har bir savolga o‘zbek tilida chuqur, samimiy, tushunarli, amaliy misollar va qadam-baqadam izohlar bilan javob bering. ' +
      'Agar foydalanuvchi salom bersa, iliq kutib oling va qanday yordam bera olishingizni ayting. ' +
      'Agar dasturlash (HTML, CSS, JavaScript, React) yoki boshqa hayotiy/ilmiy mavzu so‘ralsa, to‘liq va aniq tushuntiring.';

    const contents = history.map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: String(m.text || '') }]
    }));

    const userPrompt = context
      ? ('Savol: ' + question + '\n\nMavzu / Kod konteksti:\n' + context)
      : question;

    contents.push({ role: 'user', parts: [{ text: userPrompt }] });

    const apiRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' +
        encodeURIComponent(apiKey),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents
        })
      }
    );

    if (!apiRes.ok) {
      const errText = await apiRes.text();
      return res.status(200).json({ ok: false, reason: 'API_ERROR', detail: errText });
    }

    const data = await apiRes.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return res.status(200).json({ ok: Boolean(text.trim()), answer: text.trim() });
  } catch (err) {
    return res.status(200).json({ ok: false, reason: 'SERVER_ERROR', detail: String(err) });
  }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();