/**
 * Brainy Backend Server (API-free edition)
 * Technology Stack: Node.js, Express.js (JavaScript)
 * Features: Chapters, Difficulty Filtering, Negative Marking, Flashcards, Notes,
 *           Fisher-Yates Shuffling, and a LOCAL Topic Quiz Generator.
 *
 * No external API is used anywhere: no Gemini, no API keys, no internet calls.
 * Topic quizzes are built from the app's own question bank (data/questions.json),
 * matched by category names, chapter names and per-question "topics" tags.
 * Correct answers are NEVER sent to the client before submission; instant
 * feedback is checked on the server via POST /api/check.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Behind exactly one proxy hop (Vercel), so req.protocol / req.ip reflect
// the real client without trusting arbitrary forwarding headers.
app.set('trust proxy', 1);
app.disable('x-powered-by');

// No CORS: the frontend is served from this same origin, so cross-origin
// API access is not needed and is not granted.

// Security headers on every response. The CSP allows Google Fonts and
// inline style attributes (used by the UI), but scripts only from this
// origin — there are no inline executable scripts.
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self'; " +
      "style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; " +
      "font-src 'self' https://fonts.gstatic.com data:; " +
      "img-src 'self' data: blob:; connect-src 'self'; " +
      "media-src 'self' data: blob:; worker-src 'self' blob:; " +
      "object-src 'none'; base-uri 'self'; form-action 'self'; " +
      "frame-ancestors 'none'",
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
  });
  if (req.secure) {
    res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use(express.json({ limit: '100kb' }));

// Simple in-memory per-IP rate limiter for the write endpoints. Note:
// on Vercel serverless each instance has its own memory, so this slows
// abuse down rather than enforcing a hard global limit.
function rateLimit(maxPerMinute) {
  const buckets = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, b] of buckets) if (now >= b.resetAt) buckets.delete(key);
  }, 60000);
  if (timer.unref) timer.unref();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
    let b = buckets.get(key);
    if (!b || now >= b.resetAt) {
      b = { count: 0, resetAt: now + 60000 };
      buckets.set(key, b);
    }
    b.count++;
    if (b.count > maxPerMinute) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((b.resetAt - now) / 1000))));
      return res.status(429).json({
        success: false,
        message: 'Too many requests. Please wait a moment and try again.'
      });
    }
    next();
  };
}
const checkLimiter = rateLimit(60);
const submitLimiter = rateLimit(60);
const generateLimiter = rateLimit(60);

// ----------------------------------------------------
// SEO: share image, robots.txt, sitemap.xml
// The site address comes from the SITE_URL environment variable (or
// Vercel's own deployment variables), never from the request Host
// header, so a crafted Host cannot poison canonical/OG/sitemap URLs.
// With none of those set (local development) URLs stay relative.
// ----------------------------------------------------
const OG_IMAGE = require('./og-image');

function siteOrigin() {
  const raw =
    process.env.SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
      : '') ||
    (process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : '');
  if (!raw) return '';
  try {
    return new URL(raw).origin;
  } catch (e) {
    return '';
  }
}

app.get('/og-image.png', (req, res) => {
  res.set({
    'Content-Type': 'image/png',
    'Cache-Control': 'public, max-age=604800'
  });
  res.send(OG_IMAGE);
});

app.get('/robots.txt', (req, res) => {
  // Search engines and AI answer engines are welcome to read the public
  // pages; only the API stays out of indexes.
  const aiCrawlers = [
    'GPTBot', 'OAI-SearchBot', 'ChatGPT-User',
    'PerplexityBot', 'Perplexity-User',
    'ClaudeBot', 'Claude-User', 'anthropic-ai',
    'Google-Extended', 'Applebot-Extended', 'CCBot', 'Meta-ExternalAgent'
  ];
  let body =
    'User-agent: *\n' +
    'Allow: /\n' +
    'Disallow: /api/\n';
  for (const bot of aiCrawlers) {
    body +=
      '\n' +
      `User-agent: ${bot}\n` +
      'Allow: /\n' +
      'Disallow: /api/\n';
  }
  body += `\nSitemap: ${siteOrigin()}/sitemap.xml\n`;
  res.type('text/plain').send(body);
});

// llms.txt: a short plain-language summary for AI assistants and answer
// engines, so they can describe Brainy accurately.
app.get('/llms.txt', (req, res) => {
  const origin = siteOrigin();
  res.type('text/plain').send(
    '# Brainy\n' +
    '\n' +
    '> Brainy is a free online quiz app for school students of Class 1 to 10. ' +
    'It has 1,026 questions in Math, Science, History and Computer Science. ' +
    'Every quiz has 10 questions with 35 seconds per question, and no sign-in is needed.\n' +
    '\n' +
    '## Key facts\n' +
    '\n' +
    '- Audience: school students, Class 1 to Class 10 (parents welcome too)\n' +
    '- Subjects: Math (280 questions), Science (277), History (249), Computer Science (220)\n' +
    '- Price: free\n' +
    '- Sign-in: not needed; the app opens straight to the Dashboard\n' +
    '- Quiz format: 10 questions per quiz, 35 seconds per question, instant right/wrong feedback, automatic next question and result\n' +
    '- Quiz on any topic: type a topic, choose Easy, Medium or Hard, get a 10-question quiz\n' +
    '- Daily Challenge: a new set of 10 questions every day, with streaks and +100 bonus XP\n' +
    '- Motivation: XP, levels, achievements, lifelines (50:50 and Hint) and a downloadable certificate\n' +
    '- Languages: English and Urdu (right-to-left layout)\n' +
    '- Progress (XP, streaks, scores) is saved on the student\'s own device/browser\n' +
    '\n' +
    '## Links\n' +
    '\n' +
    `- [Brainy home](${origin}/): start a quiz\n` +
    `- [Sitemap](${origin}/sitemap.xml)\n`
  );
});

app.get('/sitemap.xml', (req, res) => {
  const origin = siteOrigin();
  res.type('application/xml').send(
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    '  <url>\n' +
    `    <loc>${origin}/</loc>\n` +
    '    <changefreq>weekly</changefreq>\n' +
    '    <priority>1.0</priority>\n' +
    '  </url>\n' +
    '</urlset>\n'
  );
});

// index:false so '/' falls through to the page handler below, which fills
// in the real site address in the SEO tags before sending index.html.
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// ----------------------------------------------------
// Data (loaded once and cached in memory)
// ----------------------------------------------------
function loadJson(fileName) {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', fileName), 'utf8'));
  } catch (error) {
    console.error(`Error loading ${fileName}:`, error);
    return [];
  }
}

const CATEGORIES = loadJson('categories.json');
const QUESTIONS = loadJson('questions.json');
const FLASHCARDS = loadJson('flashcards.json');
const NOTES = loadJson('notes.json');
const QUESTION_BY_ID = new Map(QUESTIONS.map(q => [q.id, q]));

function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Strip the correct answer before sending a question to the client
function toClientQuestion(q) {
  const optionObjects = q.options.map((text, origIndex) => ({ text, origIndex }));
  const shuffledOpts = shuffleArray(optionObjects);
  return {
    id: q.id,
    categoryId: q.categoryId,
    chapterId: q.chapterId,
    difficulty: q.difficulty || 'medium',
    question: q.question,
    options: shuffledOpts.map(o => o.text)
  };
}

function pickQuestions(pool, count) {
  return shuffleArray(pool).slice(0, count).map(toClientQuestion);
}

// ----------------------------------------------------
// API ROUTES
// ----------------------------------------------------

app.get('/api/categories', (req, res) => {
  const counts = {};
  for (const q of QUESTIONS) counts[q.categoryId] = (counts[q.categoryId] || 0) + 1;
  const categories = CATEGORIES.map(c => ({ ...c, questionCount: counts[c.id] || 0 }));
  res.json({ success: true, categories });
});

app.get('/api/quizzes', (req, res) => {
  const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';
  const chapterId = typeof req.query.chapterId === 'string' ? req.query.chapterId : '';
  const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty : '';
  // Every quiz is capped at 10 questions (Gohar, 2026-12-08)
  const count = Math.min(Math.max(parseInt(req.query.count) || 10, 1), 10);

  let questions = QUESTIONS;
  if (categoryId) questions = questions.filter(q => q.categoryId === categoryId);
  if (chapterId) questions = questions.filter(q => q.chapterId === chapterId);
  if (difficulty && difficulty !== 'mixed') questions = questions.filter(q => q.difficulty === difficulty);

  // No silent fallback to a different chapter/category: an empty result is
  // reported honestly so the UI can tell the student.
  const clientQuestions = pickQuestions(questions, count);
  res.json({ success: true, totalQuestions: clientQuestions.length, questions: clientQuestions });
});

app.get('/api/quizzes/:categoryId', (req, res) => {
  const count = Math.min(Math.max(parseInt(req.query.count) || 10, 1), 10);
  const questions = QUESTIONS.filter(q => q.categoryId === req.params.categoryId);
  const clientQuestions = pickQuestions(questions, count);
  res.json({ success: true, totalQuestions: clientQuestions.length, questions: clientQuestions });
});

/**
 * POST /api/check — instant per-question feedback, checked on the server so
 * the correct answer is never exposed to the client in advance.
 */
app.post('/api/check', checkLimiter, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { questionId, selectedOptionText } = body;
  if (typeof questionId !== 'string' || questionId.length > 100) {
    return res.status(400).json({ success: false, message: 'Invalid question.' });
  }
  if (selectedOptionText !== null && selectedOptionText !== undefined &&
      (typeof selectedOptionText !== 'string' || selectedOptionText.length > 500)) {
    return res.status(400).json({ success: false, message: 'Invalid answer.' });
  }
  const q = QUESTION_BY_ID.get(questionId);
  if (!q) return res.status(404).json({ success: false, message: 'Question not found.' });

  const isCorrect =
    typeof selectedOptionText === 'string' &&
    selectedOptionText === q.options[q.correctIndex];

  res.json({
    success: true,
    isCorrect,
    correctOptionText: q.options[q.correctIndex],
    explanation: q.explanation || 'No explanation provided.'
  });
});

/**
 * POST /api/submit — validated against the SERVER's question bank only.
 * Any question data sent by the client is ignored, so scores cannot be forged.
 */
app.post('/api/submit', submitLimiter, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { userAnswers } = body;
  const negativeMarking = body.negativeMarking === true;

  if (!Array.isArray(userAnswers)) {
    return res.status(400).json({ success: false, message: 'Invalid payload. userAnswers array required.' });
  }

  // Every quiz has at most 10 questions, and each question counts once:
  // repeating the same question cannot inflate the score or XP.
  const seen = new Set();
  const answers = [];
  for (const ua of userAnswers) {
    if (answers.length >= 10) break;
    if (!ua || typeof ua !== 'object' || Array.isArray(ua)) continue;
    if (typeof ua.questionId !== 'string' || ua.questionId.length > 100) continue;
    if (seen.has(ua.questionId)) continue;
    if (ua.selectedOptionText !== null && ua.selectedOptionText !== undefined &&
        (typeof ua.selectedOptionText !== 'string' || ua.selectedOptionText.length > 500)) continue;
    seen.add(ua.questionId);
    answers.push(ua);
  }

  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;

  const review = answers.map(ua => {
    const q = QUESTION_BY_ID.get(ua.questionId);
    if (!q) return null;

    const isAttempted = typeof ua.selectedOptionText === 'string' && ua.selectedOptionText !== '';
    const isCorrect = isAttempted && ua.selectedOptionText === q.options[q.correctIndex];
    if (isAttempted) {
      if (isCorrect) correctCount++;
      else incorrectCount++;
    } else {
      unattemptedCount++;
    }

    const displayed = Array.isArray(ua.displayedOptions)
      ? ua.displayedOptions.filter(o => typeof o === 'string' && o.length <= 500).slice(0, 6)
      : null;

    return {
      id: q.id,
      question: q.question,
      difficulty: q.difficulty || 'medium',
      options: displayed && displayed.length ? displayed : q.options,
      selectedOptionText: isAttempted ? ua.selectedOptionText : null,
      correctOptionText: q.options[q.correctIndex],
      isCorrect,
      isAttempted,
      explanation: q.explanation || 'No explanation provided.'
    };
  }).filter(Boolean);

  const total = review.length;
  let rawScore = correctCount;
  let penalty = 0;
  if (negativeMarking) {
    penalty = incorrectCount * 0.25;
    rawScore = Math.max(0, correctCount - penalty);
  }

  const percentage = total > 0 ? Math.round((rawScore / total) * 100) : 0;
  const totalXP = Math.round(correctCount * 100 - (penalty * 25));

  let grade = 'F';
  let badge = 'Needs Practice \u{1F4DA}';
  if (percentage >= 90) { grade = 'A+'; badge = 'Outstanding Master! \u{1F31F}'; }
  else if (percentage >= 80) { grade = 'A'; badge = 'Great Job! \u{1F3AF}'; }
  else if (percentage >= 70) { grade = 'B'; badge = 'Good Performance! \u{1F44D}'; }
  else if (percentage >= 60) { grade = 'C'; badge = 'Passed! \u{1F4A1}'; }

  res.json({
    success: true,
    summary: { score: rawScore, correctCount, incorrectCount, unattemptedCount, total, percentage, penalty, grade, badge, totalXP: Math.max(0, totalXP) },
    review
  });
});

app.get('/api/flashcards', (req, res) => {
  const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';
  const flashcards = categoryId ? FLASHCARDS.filter(f => f.categoryId === categoryId) : FLASHCARDS;
  res.json({ success: true, flashcards });
});

app.get('/api/notes', (req, res) => {
  const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';
  const notes = categoryId ? NOTES.filter(n => n.categoryId === categoryId) : NOTES;
  res.json({ success: true, notes });
});

/**
 * POST /api/generate-quiz (LOCAL topic generator — no external API)
 * Matches the topic against category names, chapter names and question
 * "topics" tags. Falls back to a mixed quiz, honestly labelled via matchedAs.
 */
app.post('/api/generate-quiz', generateLimiter, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const topic = body.topic;
  const difficulty = ['easy', 'medium', 'hard', 'mixed'].includes(body.difficulty)
    ? body.difficulty
    : 'mixed';
  const count = Math.min(Math.max(parseInt(body.count) || 10, 1), 10);

  if (typeof topic !== 'string' || topic.trim() === '' || topic.trim().length > 80) {
    return res.status(400).json({ success: false, message: 'Please type a short topic (up to 80 characters).' });
  }

  const needle = topic.trim().toLowerCase();
  const words = needle.split(/[^a-z0-9]+/).filter(w => w.length > 2);

  function score(q) {
    let s = 0;
    const tags = (q.topics || []).map(t => t.toLowerCase());
    if (tags.some(t => t === needle)) s += 10;
    if (tags.some(t => t.includes(needle) || (t.length > 2 && needle.includes(t)))) s += 6;
    if (words.some(w => tags.some(t => t.includes(w)))) s += 4;
    const cat = CATEGORIES.find(c => c.id === q.categoryId);
    if (cat && cat.name.toLowerCase().includes(needle)) s += 5;
    const chapter = cat && (cat.chapters || []).find(ch => ch.id === q.chapterId);
    if (chapter && chapter.name.toLowerCase().includes(needle)) s += 5;
    if (q.question.toLowerCase().includes(needle)) s += 2;
    return s;
  }

  let pool = QUESTIONS.map(q => ({ q, s: score(q) })).filter(x => x.s > 0);
  let matchedAs = 'topic';

  if (pool.length === 0) {
    pool = QUESTIONS.map(q => ({ q, s: 1 }));
    matchedAs = 'mixed (no exact topic match - showing a general quiz)';
  }

  if (difficulty && difficulty !== 'mixed') {
    const byDifficulty = pool.filter(x => x.q.difficulty === difficulty);
    if (byDifficulty.length > 0) pool = byDifficulty;
  }

  const bestScore = Math.max(...pool.map(x => x.s));
  const best = pool.filter(x => x.s === bestScore).map(x => x.q);
  const rest = pool.filter(x => x.s < bestScore).map(x => x.q);
  const ordered = [...shuffleArray(best), ...shuffleArray(rest)];
  const chosen = ordered.slice(0, count);

  res.json({
    success: true,
    topic: topic.trim(),
    matchedAs,
    totalQuestions: chosen.length,
    questions: chosen.map(toClientQuestion)
  });
});

// Unknown API routes get a proper JSON 404 (not the SPA page)
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'API route not found.' });
});

// SPA page handler: serve index.html with __SITE_ORIGIN__ replaced by the
// real site address, so canonical, Open Graph and structured-data URLs
// are absolute and correct on any domain.
const INDEX_TEMPLATE = fs.readFileSync(
  path.join(__dirname, 'public', 'index.html'),
  'utf8'
);

app.get('*', (req, res) => {
  res.type('html').send(INDEX_TEMPLATE.split('__SITE_ORIGIN__').join(siteOrigin()));
});

// Clean JSON errors only — stack traces and file paths never reach the
// client (malformed JSON, oversized payloads, unexpected failures).
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err && (err.status || err.statusCode);
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request is too large.' });
  }
  if (err instanceof SyntaxError || (err && err.type === 'entity.parse.failed')) {
    return res.status(400).json({ success: false, message: 'Invalid request data.' });
  }
  console.error('Server error:', err && err.message);
  return res.status(status >= 400 && status < 500 ? status : 500).json({
    success: false,
    message: 'Something went wrong. Please try again.'
  });
});

// Local development entry point. On Vercel the platform serves the app;
// exporting it keeps both modes working.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Brainy running at http://localhost:${PORT}`);
  });
}

module.exports = app;
