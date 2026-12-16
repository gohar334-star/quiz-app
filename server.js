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
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Behind Vercel's proxy, so req.protocol reflects the real https scheme.
app.set('trust proxy', true);

app.use(cors());
app.use(express.json());

// ----------------------------------------------------
// SEO: share image, robots.txt, sitemap.xml
// The site address is taken from each request, so canonical/OG links and
// the sitemap stay correct on whatever domain the app is deployed to.
// ----------------------------------------------------
const OG_IMAGE = require('./og-image');

function siteOrigin(req) {
  return `${req.protocol}://${req.get('host')}`;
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
  body += `\nSitemap: ${siteOrigin(req)}/sitemap.xml\n`;
  res.type('text/plain').send(body);
});

// llms.txt: a short plain-language summary for AI assistants and answer
// engines, so they can describe Brainy accurately.
app.get('/llms.txt', (req, res) => {
  const origin = siteOrigin(req);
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
  const origin = siteOrigin(req);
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
    options: shuffledOpts.map(o => o.text),
    optionMapping: shuffledOpts.map(o => o.origIndex)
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
  const { categoryId, chapterId, difficulty } = req.query;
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
app.post('/api/check', (req, res) => {
  const { questionId, selectedOptionText, selectedIndex, optionMapping } = req.body || {};
  const q = QUESTION_BY_ID.get(questionId);
  if (!q) return res.status(404).json({ success: false, message: 'Question not found.' });

  let isCorrect = false;
  if (typeof selectedOptionText === 'string') {
    isCorrect = selectedOptionText === q.options[q.correctIndex];
  } else if (Array.isArray(optionMapping) && typeof selectedIndex === 'number') {
    isCorrect = optionMapping[selectedIndex] === q.correctIndex;
  } else if (typeof selectedIndex === 'number') {
    isCorrect = selectedIndex === q.correctIndex;
  }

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
app.post('/api/submit', (req, res) => {
  const { userAnswers, negativeMarking } = req.body || {};

  if (!userAnswers || !Array.isArray(userAnswers)) {
    return res.status(400).json({ success: false, message: 'Invalid payload. userAnswers array required.' });
  }

  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;

  const review = userAnswers.map(ua => {
    const q = QUESTION_BY_ID.get(ua.questionId);
    if (!q) return null;

    let isCorrect = false;
    const isAttempted = ua.selectedIndex !== null && ua.selectedIndex !== undefined && ua.selectedIndex >= 0;

    if (isAttempted) {
      if (ua.selectedOptionText) {
        isCorrect = ua.selectedOptionText === q.options[q.correctIndex];
      } else if (ua.optionMapping) {
        isCorrect = ua.optionMapping[ua.selectedIndex] === q.correctIndex;
      } else {
        isCorrect = ua.selectedIndex === q.correctIndex;
      }
      if (isCorrect) correctCount++;
      else incorrectCount++;
    } else {
      unattemptedCount++;
    }

    return {
      id: q.id,
      question: q.question,
      difficulty: q.difficulty || 'medium',
      options: ua.displayedOptions || q.options,
      selectedOptionText: ua.selectedOptionText || (ua.displayedOptions && isAttempted ? ua.displayedOptions[ua.selectedIndex] : null),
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
  let badge = 'Needs Practice 📚';
  if (percentage >= 90) { grade = 'A+'; badge = 'Outstanding Master! 🌟'; }
  else if (percentage >= 80) { grade = 'A'; badge = 'Great Job! 🎯'; }
  else if (percentage >= 70) { grade = 'B'; badge = 'Good Performance! 👍'; }
  else if (percentage >= 60) { grade = 'C'; badge = 'Passed! 💡'; }

  res.json({
    success: true,
    summary: { score: rawScore, correctCount, incorrectCount, unattemptedCount, total, percentage, penalty, grade, badge, totalXP: Math.max(0, totalXP) },
    review
  });
});

app.get('/api/flashcards', (req, res) => {
  const { categoryId } = req.query;
  const flashcards = categoryId ? FLASHCARDS.filter(f => f.categoryId === categoryId) : FLASHCARDS;
  res.json({ success: true, flashcards });
});

app.get('/api/notes', (req, res) => {
  const { categoryId } = req.query;
  const notes = categoryId ? NOTES.filter(n => n.categoryId === categoryId) : NOTES;
  res.json({ success: true, notes });
});

/**
 * POST /api/generate-quiz (LOCAL topic generator — no external API)
 * Matches the topic against category names, chapter names and question
 * "topics" tags. Falls back to a mixed quiz, honestly labelled via matchedAs.
 */
app.post('/api/generate-quiz', (req, res) => {
  const { topic, difficulty = 'mixed' } = req.body || {};
  const count = Math.min(Math.max(parseInt(req.body && req.body.count) || 10, 1), 10);

  if (!topic || String(topic).trim() === '') {
    return res.status(400).json({ success: false, message: 'Topic is required.' });
  }

  const needle = String(topic).trim().toLowerCase();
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
    topic,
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
  res.type('html').send(INDEX_TEMPLATE.split('__SITE_ORIGIN__').join(siteOrigin(req)));
});

// Local development entry point. On Vercel the platform serves the app;
// exporting it keeps both modes working.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Brainy running at http://localhost:${PORT}`);
  });
}

module.exports = app;
