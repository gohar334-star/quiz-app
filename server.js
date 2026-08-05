/**
 * EduQuiz Pro Backend Server
 * Technology Stack: Node.js, Express.js (JavaScript)
 * Features: Chapters, Difficulty Filtering, Negative Marking, Flashcards, Notes, Fisher-Yates Shuffling, and Gemini AI.
 */

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// JSON File Paths
const CATEGORIES_FILE = path.join(__dirname, 'data', 'categories.json');
const QUESTIONS_FILE = path.join(__dirname, 'data', 'questions.json');
const FLASHCARDS_FILE = path.join(__dirname, 'data', 'flashcards.json');
const NOTES_FILE = path.join(__dirname, 'data', 'notes.json');

// Helper to read JSON file safely
function readJsonFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const data = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error(`Error reading ${filePath}:`, error);
    return [];
  }
}

// Fisher-Yates Shuffle Helper
function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ----------------------------------------------------
// API ROUTES
// ----------------------------------------------------

/**
 * GET /api/categories
 * Returns categories and chapters
 */
app.get('/api/categories', (req, res) => {
  const categories = readJsonFile(CATEGORIES_FILE);
  res.json({ success: true, categories });
});

/**
 * GET /api/quizzes
 * Query Params: categoryId, chapterId, difficulty (easy, medium, hard, mixed), count
 */
app.get('/api/quizzes', (req, res) => {
  const { categoryId, chapterId, difficulty } = req.query;
  const count = parseInt(req.query.count) || 5;

  let questions = readJsonFile(QUESTIONS_FILE);

  if (categoryId) {
    questions = questions.filter(q => q.categoryId === categoryId);
  }

  if (chapterId) {
    questions = questions.filter(q => q.chapterId === chapterId);
  }

  if (difficulty && difficulty !== 'mixed') {
    questions = questions.filter(q => q.difficulty === difficulty);
  }

  if (questions.length === 0) {
    // Fallback: if no specific question found, return available category questions
    const allQuestions = readJsonFile(QUESTIONS_FILE);
    questions = categoryId ? allQuestions.filter(q => q.categoryId === categoryId) : allQuestions;
  }

  // Shuffle question selection & option positions
  const shuffledQuestions = shuffleArray(questions).slice(0, count);

  const clientQuestions = shuffledQuestions.map(q => {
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
  });

  res.json({
    success: true,
    totalQuestions: clientQuestions.length,
    questions: clientQuestions
  });
});

/**
 * GET /api/quizzes/:categoryId (Backward compatibility)
 */
app.get('/api/quizzes/:categoryId', (req, res) => {
  req.query.categoryId = req.params.categoryId;
  return app._router.handle({ method: 'GET', url: '/api/quizzes', query: req.query }, res);
});

/**
 * POST /api/submit
 * Validates answers, calculates score, negative marking (-0.25), XP points, and grade
 */
app.post('/api/submit', (req, res) => {
  const { categoryId, userAnswers, customQuestions, negativeMarking } = req.body;

  let sourceQuestions = [];
  if (customQuestions && Array.isArray(customQuestions) && customQuestions.length > 0) {
    sourceQuestions = customQuestions;
  } else {
    const allQuestions = readJsonFile(QUESTIONS_FILE);
    sourceQuestions = categoryId ? allQuestions.filter(q => q.categoryId === categoryId) : allQuestions;
  }

  if (!userAnswers || !Array.isArray(userAnswers)) {
    return res.status(400).json({ success: false, message: 'Invalid payload. userAnswers array required.' });
  }

  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;

  const review = userAnswers.map(ua => {
    const q = sourceQuestions.find(item => item.id === ua.questionId);
    if (!q) return null;

    let isCorrect = false;
    const isAttempted = ua.selectedIndex !== null && ua.selectedIndex >= 0;

    if (isAttempted) {
      if (ua.selectedOptionText) {
        isCorrect = ua.selectedOptionText === q.options[q.correctIndex];
      } else if (ua.optionMapping) {
        const originalIndex = ua.optionMapping[ua.selectedIndex];
        isCorrect = originalIndex === q.correctIndex;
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
  
  // Score calculation with optional Negative Marking (-0.25 deduction)
  let rawScore = correctCount;
  let penalty = 0;
  if (negativeMarking) {
    penalty = incorrectCount * 0.25;
    rawScore = Math.max(0, correctCount - penalty);
  }

  const percentage = total > 0 ? Math.round((rawScore / total) * 100) : 0;
  const totalXP = Math.round(correctCount * 100 - (penalty * 25));

  // Grade evaluation
  let grade = 'F';
  let badge = 'Needs Practice 📚';
  if (percentage >= 90) { grade = 'A+'; badge = 'Outstanding Master! 🌟'; }
  else if (percentage >= 80) { grade = 'A'; badge = 'Great Job! 🎯'; }
  else if (percentage >= 70) { grade = 'B'; badge = 'Good Performance! 👍'; }
  else if (percentage >= 60) { grade = 'C'; badge = 'Passed! 💡'; }

  res.json({
    success: true,
    summary: {
      score: rawScore,
      correctCount,
      incorrectCount,
      unattemptedCount,
      total,
      percentage,
      penalty,
      grade,
      badge,
      totalXP: Math.max(0, totalXP)
    },
    review
  });
});

/**
 * GET /api/flashcards
 * Returns study flashcard decks
 */
app.get('/api/flashcards', (req, res) => {
  const { categoryId } = req.query;
  let flashcards = readJsonFile(FLASHCARDS_FILE);

  if (categoryId) {
    flashcards = flashcards.filter(f => f.categoryId === categoryId);
  }

  res.json({ success: true, flashcards });
});

/**
 * GET /api/notes
 * Returns revision cheat sheet notes
 */
app.get('/api/notes', (req, res) => {
  const { categoryId } = req.query;
  let notes = readJsonFile(NOTES_FILE);

  if (categoryId) {
    notes = notes.filter(n => n.categoryId === categoryId);
  }

  res.json({ success: true, notes });
});

/**
 * POST /api/generate-quiz
 * Uses Gemini 2.5 Flash API to generate dynamic AI quiz questions with difficulty & count settings
 */
app.post('/api/generate-quiz', async (req, res) => {
  const { topic, difficulty = 'medium', count = 5 } = req.body;
  const apiKey = process.env.GEMINI_API_KEY;

  if (!topic || topic.trim() === '') {
    return res.status(400).json({ success: false, message: 'Topic is required.' });
  }

  if (!apiKey) {
    return res.status(500).json({ success: false, message: 'Gemini API key is not configured.' });
  }

  try {
    const prompt = `Generate a ${count}-question multiple choice quiz for students on the topic "${topic}" with difficulty level "${difficulty}".
Output MUST be a valid JSON array containing exactly ${count} objects. Do NOT include markdown code fences or backticks.
Each object must have the following keys:
- "id": a unique string ID starting with "ai-1", "ai-2", etc.
- "question": clear educational question
- "options": an array of exactly 4 strings
- "correctIndex": integer 0, 1, 2, or 3
- "explanation": concise 1-2 sentence explanation of why the correct option is right.`;

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: "application/json"
        }
      })
    });

    const data = await response.json();

    if (!response.ok || !data.candidates || !data.candidates[0]) {
      console.error('Gemini API Error:', JSON.stringify(data));
      throw new Error(data.error?.message || 'Failed to generate AI quiz');
    }

    let textResponse = data.candidates[0].content.parts[0].text.trim();
    if (textResponse.startsWith('```json')) {
      textResponse = textResponse.replace(/^```json\s*/, '').replace(/\s*```$/, '');
    } else if (textResponse.startsWith('```')) {
      textResponse = textResponse.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }

    const generatedQuestions = JSON.parse(textResponse);
    const shuffledGenQuestions = shuffleArray(generatedQuestions);

    const clientQuestions = shuffledGenQuestions.map(q => {
      const optionObjects = q.options.map((text, origIndex) => ({ text, origIndex }));
      const shuffledOpts = shuffleArray(optionObjects);

      return {
        id: q.id,
        difficulty,
        question: q.question,
        options: shuffledOpts.map(o => o.text),
        optionMapping: shuffledOpts.map(o => o.origIndex)
      };
    });

    res.json({
      success: true,
      topic,
      totalQuestions: clientQuestions.length,
      questions: clientQuestions,
      fullQuestions: shuffledGenQuestions
    });

  } catch (error) {
    console.error('Error generating AI quiz:', error);
    res.status(500).json({
      success: false,
      message: 'Could not generate AI quiz: ' + error.message
    });
  }
});

// Fallback to SPA index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start Express Server
app.listen(PORT, () => {
  console.log(`🚀 EduQuiz Pro Full Platform running at http://localhost:${PORT}`);
});
