import 'dotenv/config';
import express, {
  type ErrorRequestHandler,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  buildSecurityHeaders,
  createSlidingWindowRateLimiter,
  extractClientIp,
  hasJsonContentType,
  sanitizeGeminiError,
  verifySameOriginRequest,
} from './src/utils/serverSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_NAME = 'gemini-4-hydrogen';
const MAX_PDF_BASE64_CHARS = 8_000_000; // ~6 MB binary PDF cap

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'Gemini API key is not configured. Set GEMINI_API_KEY in .env (or Settings > Secrets in AI Studio).'
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampStringList(val: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .slice(0, maxItems)
    .map((s) => s.trim().slice(0, maxItemLen));
}

function parseJsonOutput<T>(rawText: string | undefined): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error('Gemini returned an empty response. Please try again.');
  }
  return JSON.parse(cleaned) as T;
}

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const app = express();
  app.disable('x-powered-by');

  const securityHeaders = buildSecurityHeaders(isProduction);
  app.use((_req: Request, res: Response, next: NextFunction) => {
    for (const [headerName, headerValue] of Object.entries(securityHeaders)) {
      res.setHeader(headerName, headerValue);
    }
    next();
  });

  // Lightweight health check endpoint for container / uptime probes
  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, status: 'healthy' });
  });

  // Route-scoped JSON body parsers: 256 KB for text routes, 10 MB strictly for PDF resume scan
  const textJsonParser = express.json({ limit: '256kb' });
  const resumeUploadJsonParser = express.json({ limit: '10mb' });

  // Per-IP sliding-window rate limiter (30 AI Career Studio requests / 60s)
  const careerRateLimiter = createSlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
  });

  // Same-origin CSRF guard, Content-Type enforcement, and per-IP rate limiting on `/api/career/*`
  app.use('/api/career', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
      const originCheck = verifySameOriginRequest(req.headers);
      if (!originCheck.allowed) {
        res.status(403).json({
          error: originCheck.reason ?? 'Cross-origin API requests are not permitted.',
        });
        return;
      }

      if (!hasJsonContentType(req.headers)) {
        res.status(415).json({
          error: 'Expected Content-Type: application/json.',
        });
        return;
      }
    }

    const clientIp = extractClientIp(req.headers, req.socket?.remoteAddress);
    const rateDecision = careerRateLimiter.check(clientIp);
    res.setHeader('X-RateLimit-Remaining', String(rateDecision.remaining));

    if (!rateDecision.allowed) {
      res.setHeader('Retry-After', String(rateDecision.retryAfterSeconds));
      res.status(429).json({
        error: `Too many AI Career Studio requests. Please wait ${rateDecision.retryAfterSeconds}s before trying again.`,
      });
      return;
    }

    next();
  });

  // ---------------------------------------------------------------------------
  // 1. POST /api/career/scan-resume
  //    Scans an uploaded PDF resume (`application/pdf` base64) or text resume
  //    into a structured candidate profile.
  // ---------------------------------------------------------------------------
  app.post(
    '/api/career/scan-resume',
    resumeUploadJsonParser,
    async (req: Request, res: Response) => {
      try {
        const mimeType = clampString(req.body?.mimeType, 80).toLowerCase();
        const rawBase64 =
          typeof req.body?.base64Data === 'string' ? req.body.base64Data.trim() : '';
        const resumeText = clampString(req.body?.resumeText, 24_000);

        const cleanBase64 = rawBase64
          .replace(/^data:[^;]+;base64,/i, '')
          .replace(/\s+/g, '');
        const isPdfUpload = mimeType === 'application/pdf' && cleanBase64.length > 0;

        if (!isPdfUpload && !resumeText) {
          res.status(400).json({
            error:
              'Upload a PDF or text resume, or paste your resume summary before scanning.',
          });
          return;
        }

        if (isPdfUpload && cleanBase64.length > MAX_PDF_BASE64_CHARS) {
          res.status(413).json({
            error:
              'PDF file exceeds the 6 MB upload limit. Upload a smaller PDF or paste resume text.',
          });
          return;
        }

        if (isPdfUpload && !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
          res.status(400).json({ error: 'Uploaded PDF file encoding is invalid.' });
          return;
        }

        const ai = getGeminiClient();
        const extractPrompt =
          'Scan this candidate resume carefully and extract a concise, factual profile for job interview preparation. ' +
          'Do not invent employers, metrics, or degrees not present in the resume. ' +
          'Return candidateName, candidateHeadline (their primary role focus), a 2-sentence summary, ' +
          'up to 12 coreSkills, and 4 to 6 concrete experienceHighlights (with real outcomes/metrics where present).';

        const interaction = await ai.interactions.create({
          model: MODEL_NAME,
          system_instruction:
            'You are an accurate technical recruiter and resume parser. Extract only verified facts from the provided resume.',
          input: isPdfUpload
            ? [
                {
                  type: 'document',
                  mime_type: 'application/pdf',
                  data: cleanBase64,
                },
                {
                  type: 'text',
                  text: extractPrompt,
                },
              ]
            : `${extractPrompt}\n\nRESUME CONTENT:\n${resumeText}`,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                candidateName: { type: 'string' },
                candidateHeadline: { type: 'string' },
                summary: { type: 'string' },
                coreSkills: {
                  type: 'array',
                  items: { type: 'string' },
                },
                experienceHighlights: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: [
                'candidateName',
                'candidateHeadline',
                'summary',
                'coreSkills',
                'experienceHighlights',
              ],
            },
          },
          store: false,
        });

        const parsed = parseJsonOutput<{
          candidateName: string;
          candidateHeadline: string;
          summary: string;
          coreSkills: string[];
          experienceHighlights: string[];
        }>(interaction.output_text);

        res.json({
          candidateName: clampString(parsed.candidateName, 120),
          candidateHeadline: clampString(parsed.candidateHeadline, 160),
          summary: clampString(parsed.summary, 800),
          coreSkills: clampStringList(parsed.coreSkills, 14, 60),
          experienceHighlights: clampStringList(parsed.experienceHighlights, 7, 260),
        });
      } catch (err) {
        const formatted = sanitizeGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // 2. POST /api/career/assess-role
  //    Evaluates a job role against email/JD context, user notes, and resume.
  // ---------------------------------------------------------------------------
  app.post(
    '/api/career/assess-role',
    textJsonParser,
    async (req: Request, res: Response) => {
      try {
        const roleTitle = clampString(req.body?.roleTitle, 180);
        const companyName = clampString(req.body?.companyName, 160);
        const roleDiscipline = clampString(req.body?.roleDiscipline, 100);
        const emailOrJdContext = clampString(req.body?.emailOrJdContext, 8000);
        const userNotes = clampString(req.body?.userNotes, 3000);
        const resumeSummary = clampString(req.body?.resumeProfile?.summary, 1200);
        const resumeSkills = clampStringList(req.body?.resumeProfile?.coreSkills, 15, 60);
        const resumeHighlights = clampStringList(
          req.body?.resumeProfile?.experienceHighlights,
          8,
          280
        );

        if (!roleTitle) {
          res.status(400).json({ error: 'Role title is required to assess a job role.' });
          return;
        }

        const ai = getGeminiClient();
        const prompt = [
          `TARGET ROLE: ${roleTitle}`,
          `COMPANY: ${companyName || 'Hiring Team'}`,
          `DISCIPLINE TRACK: ${roleDiscipline || 'General'}`,
          emailOrJdContext ? `ROLE / EMAIL CONTEXT:\n${emailOrJdContext}` : '',
          userNotes ? `CANDIDATE NOTES:\n${userNotes}` : '',
          resumeSummary || resumeSkills.length > 0 || resumeHighlights.length > 0
            ? `CANDIDATE RESUME PROFILE:\nSummary: ${resumeSummary}\nSkills: ${resumeSkills.join(
                ', '
              )}\nHighlights:\n- ${resumeHighlights.join('\n- ')}`
            : 'CANDIDATE RESUME PROFILE: Not uploaded yet (assess general role expectations and key areas to prepare).',
        ]
          .filter(Boolean)
          .join('\n\n');

        const interaction = await ai.interactions.create({
          model: MODEL_NAME,
          system_instruction:
            'You are a pragmatic staff hiring manager and career strategist. Provide concrete, specific role assessments without generic buzzwords or arbitrary numeric scores.',
          input: `Assess this job opportunity and help the candidate prepare effectively.\n\n${prompt}`,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                roleTrack: { type: 'string' },
                seniorityLevel: { type: 'string' },
                roleSummary: { type: 'string' },
                matchingStrengths: {
                  type: 'array',
                  items: { type: 'string' },
                },
                preparationGaps: {
                  type: 'array',
                  items: { type: 'string' },
                },
                highValueTalkingPoints: {
                  type: 'array',
                  items: { type: 'string' },
                },
                questionsForInterviewer: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: [
                'roleTrack',
                'seniorityLevel',
                'roleSummary',
                'matchingStrengths',
                'preparationGaps',
                'highValueTalkingPoints',
                'questionsForInterviewer',
              ],
            },
          },
          store: false,
        });

        const parsed = parseJsonOutput<{
          roleTrack: string;
          seniorityLevel: string;
          roleSummary: string;
          matchingStrengths: string[];
          preparationGaps: string[];
          highValueTalkingPoints: string[];
          questionsForInterviewer: string[];
        }>(interaction.output_text);

        res.json({
          roleTrack: clampString(parsed.roleTrack, 100) || roleDiscipline || 'General',
          seniorityLevel: clampString(parsed.seniorityLevel, 80) || 'Mid–Senior',
          roleSummary: clampString(parsed.roleSummary, 600),
          matchingStrengths: clampStringList(parsed.matchingStrengths, 5, 240),
          preparationGaps: clampStringList(parsed.preparationGaps, 4, 240),
          highValueTalkingPoints: clampStringList(parsed.highValueTalkingPoints, 4, 240),
          questionsForInterviewer: clampStringList(parsed.questionsForInterviewer, 4, 220),
        });
      } catch (err) {
        const formatted = sanitizeGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // 3. POST /api/career/generate-questions
  //    Generates 4 tailored mockup interview questions for the role & resume.
  // ---------------------------------------------------------------------------
  app.post(
    '/api/career/generate-questions',
    textJsonParser,
    async (req: Request, res: Response) => {
      try {
        const roleTitle = clampString(req.body?.roleTitle, 180);
        const companyName = clampString(req.body?.companyName, 160);
        const roleDiscipline = clampString(req.body?.roleDiscipline, 100);
        const emailOrJdContext = clampString(req.body?.emailOrJdContext, 6000);
        const userNotes = clampString(req.body?.userNotes, 2500);
        const resumeSummary = clampString(req.body?.resumeProfile?.summary, 1000);
        const resumeHighlights = clampStringList(
          req.body?.resumeProfile?.experienceHighlights,
          6,
          260
        );

        if (!roleTitle) {
          res
            .status(400)
            .json({ error: 'Role title is required to generate mock questions.' });
          return;
        }

        const ai = getGeminiClient();
        const contextBlock = [
          `ROLE: ${roleTitle} at ${companyName || 'Hiring Company'} (${roleDiscipline})`,
          emailOrJdContext ? `CONTEXT / JOB DETAILS:\n${emailOrJdContext}` : '',
          userNotes ? `NOTES:\n${userNotes}` : '',
          resumeSummary || resumeHighlights.length > 0
            ? `CANDIDATE BACKGROUND:\n${resumeSummary}\n${resumeHighlights.join('\n')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        const interaction = await ai.interactions.create({
          model: MODEL_NAME,
          system_instruction:
            'You are an experienced interviewer designing realistic, high-signal mock interview questions tailored to a specific role and candidate.',
          input: `Create 4 distinct, realistic mock interview questions for this candidate—covering Behavioral, Role & Domain, Problem Solving, and Culture & Ownership.\n\n${contextBlock}`,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                questions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      category: {
                        type: 'string',
                        enum: [
                          'Behavioral',
                          'Role & Domain',
                          'Problem Solving',
                          'Culture & Ownership',
                        ],
                      },
                      prompt: { type: 'string' },
                      whyAsked: { type: 'string' },
                      coachingHint: { type: 'string' },
                    },
                    required: ['category', 'prompt', 'whyAsked', 'coachingHint'],
                  },
                },
              },
              required: ['questions'],
            },
          },
          store: false,
        });

        const parsed = parseJsonOutput<{
          questions: Array<{
            category:
              | 'Behavioral'
              | 'Role & Domain'
              | 'Problem Solving'
              | 'Culture & Ownership';
            prompt: string;
            whyAsked: string;
            coachingHint: string;
          }>;
        }>(interaction.output_text);

        const questions = (parsed.questions ?? []).slice(0, 5).map((q) => ({
          category: q.category || 'Role & Domain',
          prompt: clampString(q.prompt, 360),
          whyAsked: clampString(q.whyAsked, 240),
          coachingHint: clampString(q.coachingHint, 260),
        }));

        res.json({ questions });
      } catch (err) {
        const formatted = sanitizeGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // 4. POST /api/career/tailor-answer
  //    Adopts the user's natural spoken sentence structure, cadence, and
  //    pronunciation flow while fixing grammatical errors and grounding in
  //    their resume facts.
  // ---------------------------------------------------------------------------
  app.post(
    '/api/career/tailor-answer',
    textJsonParser,
    async (req: Request, res: Response) => {
      try {
        const roleTitle = clampString(req.body?.roleTitle, 180);
        const companyName = clampString(req.body?.companyName, 160);
        const question = clampString(req.body?.question, 500);
        const roughAnswer = clampString(req.body?.roughAnswer, 4000);
        const voiceSample = clampString(req.body?.voiceSample, 2500);
        const speakingStyleNotes = clampString(req.body?.speakingStyleNotes, 600);
        const resumeSummary = clampString(req.body?.resumeProfile?.summary, 1200);
        const resumeSkills = clampStringList(req.body?.resumeProfile?.coreSkills, 14, 60);
        const resumeHighlights = clampStringList(
          req.body?.resumeProfile?.experienceHighlights,
          7,
          280
        );

        if (!question) {
          res.status(400).json({ error: 'Interview question is required.' });
          return;
        }

        const ai = getGeminiClient();

        const systemInstruction =
          'You are a spoken-interview voice coach. Your top priority is authenticity: ' +
          'adopt the candidate’s EXACT natural sentence structure, spoken rhythm, word-choice familiarity, and pronunciation-friendly cadence ' +
          'from their Voice Sample and Rough Draft, while fixing all grammatical errors, subject-verb disagreements, tense slips, and run-on clauses. ' +
          'NEVER rewrite their answer into stiff, formal corporate jargon or generic AI clichés ("spearheaded synergistic paradigms", "delighted to leverage"). ' +
          'Keep sentences easy to pronounce out loud in a real live interview, and only reference facts present in their rough draft or resume profile.';

        const userPrompt = [
          `TARGET ROLE: ${roleTitle || 'Candidate'} at ${companyName || 'Hiring Company'}`,
          `INTERVIEW QUESTION: ${question}`,
          voiceSample
            ? `CANDIDATE'S NATURAL VOICE & SENTENCE STRUCTURE SAMPLE (adopt this exact sentence construction, transition habits, and spoken cadence):\n"${voiceSample}"`
            : 'CANDIDATE VOICE SAMPLE: Not provided yet—use a natural, clear, conversational spoken cadence that is easy to pronounce.',
          speakingStyleNotes
            ? `SPEAKING & PRONUNCIATION PREFERENCES: ${speakingStyleNotes}`
            : '',
          resumeSummary || resumeHighlights.length > 0
            ? `VERIFIED RESUME CONTEXT (weave relevant details naturally without inventing facts):\nSummary: ${resumeSummary}\nSkills: ${resumeSkills.join(
                ', '
              )}\nExperience Highlights:\n- ${resumeHighlights.join('\n- ')}`
            : '',
          roughAnswer
            ? `CANDIDATE'S ROUGH SPOKEN DRAFT (preserve their voice, ideas, and sentence flow while fixing grammar and tightening clarity):\n"${roughAnswer}"`
            : 'CANDIDATE ROUGH DRAFT: Empty — draft a natural 4-to-6 sentence spoken answer grounded in their resume and matching their voice sample.',
        ]
          .filter(Boolean)
          .join('\n\n');

        const interaction = await ai.interactions.create({
          model: MODEL_NAME,
          system_instruction: systemInstruction,
          input: userPrompt,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                tailoredAnswer: {
                  type: 'string',
                  description:
                    'The spoken interview answer matching the user’s natural sentence structure with clean, grammatically correct English.',
                },
                grammarFixesApplied: {
                  type: 'array',
                  items: { type: 'string' },
                  description:
                    '2 to 4 brief notes explaining grammatical errors fixed or phrasing smoothed without altering their voice.',
                },
                voiceMatchNotes: {
                  type: 'string',
                  description:
                    '1 short sentence describing how their personal sentence structure and spoken rhythm were preserved.',
                },
                deliveryTip: {
                  type: 'string',
                  description:
                    '1 practical spoken pacing or pronunciation tip for delivering this answer aloud.',
                },
              },
              required: [
                'tailoredAnswer',
                'grammarFixesApplied',
                'voiceMatchNotes',
                'deliveryTip',
              ],
            },
          },
          store: false,
        });

        const parsed = parseJsonOutput<{
          tailoredAnswer: string;
          grammarFixesApplied: string[];
          voiceMatchNotes: string;
          deliveryTip: string;
        }>(interaction.output_text);

        res.json({
          tailoredAnswer: clampString(parsed.tailoredAnswer, 3500),
          grammarFixesApplied: clampStringList(parsed.grammarFixesApplied, 5, 220),
          voiceMatchNotes: clampString(parsed.voiceMatchNotes, 300),
          deliveryTip: clampString(parsed.deliveryTip, 260),
        });
      } catch (err) {
        const formatted = sanitizeGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // Clean JSON error handler for body-parser payload limit (413) or malformed JSON (400)
  const apiErrorHandler: ErrorRequestHandler = (err, req, res, next) => {
    if (!req.path.startsWith('/api/')) {
      next(err);
      return;
    }
    const status = typeof err?.status === 'number' ? err.status : 500;
    if (status === 413 || err?.type === 'entity.too.large') {
      res.status(413).json({
        error: 'Request payload is too large. Reduce text length or upload a smaller PDF.',
      });
      return;
    }
    if (status === 400 || err instanceof SyntaxError) {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    res.status(500).json({ error: 'Unexpected API server error.' });
  };
  app.use(apiErrorHandler);

  // ---------------------------------------------------------------------------
  // Vite Dev Middleware / Production Static Serving on Port 3000
  // ---------------------------------------------------------------------------
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        immutable: true,
        maxAge: '1y',
      })
    );
    app.use(
      express.static(distPath, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`snowlax. server running on http://0.0.0.0:${port}`);
  });
}

startServer();
