# 🎓 EduQuiz Pro — Full-Stack Student Quiz Application (API-Free Edition)

EduQuiz Pro is a clean, modern, student-focused full-stack Quiz Application built with **pure JavaScript** on the frontend and backend. It features curated academic subjects and chapters, interactive quizzes with instant server-checked feedback, flashcards, revision notes, bookmarks, analytics, and a **Topic Quiz Builder that works 100% locally**.

> **No external APIs. No API keys. No internet required.**
> Earlier versions used the Google Gemini API to generate quizzes. That dependency has been removed completely: topic quizzes are now built instantly from the app's own question bank, matched by category, chapter and per-question topic tags.

---

## 🛠️ Tech Stack

- **Frontend**: HTML5, Vanilla CSS3 (custom design system, responsive, academic theme), Vanilla JavaScript
- **Backend**: Node.js, Express.js (REST API, JSON file data store cached in memory)
- **Data**: Local JSON files — `categories.json`, `questions.json` (50 questions, every question tagged with `topics`), `flashcards.json`, `notes.json`

---

## ✨ Features

- **Curated Subjects**: Computer Science, Mathematics, General Science, World History — 12–14 questions per subject, 3–4 per chapter
- **Topic Quiz Builder**: Type any topic (e.g. "Photosynthesis", "Algebra", "Magna Carta") and get a quiz instantly from the local question bank — no key, no quota, never fails offline
- **Instant Answer Feedback**: Every answer is checked on the server (`POST /api/check`), with the correct answer and explanation — for *every* quiz type. Correct answers are never sent to the browser in advance, so scores cannot be cheated from the Network tab
- **Custom Test Builder**: Pick subject, difficulty and question count, with optional negative marking (−0.25)
- **Timer**: 15-second per-question countdown with warnings and a toggle
- **Flashcards & Revision Notes**: For every subject, including History
- **Bookmarks & Analytics**: Save questions for spaced revision; XP, streaks and accuracy are tracked in the browser
- **Results & Review**: Score percentage, grade (A+ to F), badge, XP, and a full question-by-question review with explanations

---

## 📁 Folder Structure

```
quiz-app/
├── package.json          # Dependencies (express, cors only) and scripts
├── server.js             # Express backend: REST API + local topic generator
├── data/
│   ├── categories.json   # Subjects and chapters (question counts are computed by the server)
│   ├── questions.json    # Questions with options, correctIndex, explanation and topics[]
│   ├── flashcards.json   # Study flashcards
│   └── notes.json        # Revision notes / cheat sheets
├── public/
│   ├── index.html        # Single-page app shell
│   ├── css/style.css     # Design system
│   └── js/
│       ├── api.js        # Frontend API client
│       └── app.js        # Quiz engine, state controller and UI renderer
├── .env.example          # Optional settings (only PORT — no secrets needed)
└── README.md
```

---

## 🚀 Run Instructions

### Prerequisites
- Node.js 18+ installed

### 1. Install dependencies
```bash
npm install
```

### 2. Start the server
```bash
npm start          # production
npm run dev        # development (auto-reload)
```

### 3. Open in browser
Visit [http://localhost:3000](http://localhost:3000)

No environment variables are required. To use a different port, set `PORT` in your shell or hosting platform (see `.env.example`); the app reads `process.env.PORT`.

> ⚠️ **Never put a real API key or any secret in this README or in the repo.** This app needs no secrets at all.

---

## 📡 Backend API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| **GET** | `/api/categories` | Subjects and chapters, with real question counts computed from the bank |
| **GET** | `/api/quizzes?categoryId=&chapterId=&difficulty=&count=` | Filtered quiz questions (answers stripped) |
| **GET** | `/api/quizzes/:categoryId` | Backward-compatible category quiz |
| **POST** | `/api/check` | Instant per-question feedback, checked server-side |
| **POST** | `/api/submit` | Final scoring validated against the server's bank only (client-sent question data is ignored) |
| **POST** | `/api/generate-quiz` | **Local** topic quiz generator — builds a quiz from the bank by topic; no external API |
| **GET** | `/api/flashcards` | Flashcards, optionally filtered by `categoryId` |
| **GET** | `/api/notes` | Revision notes, optionally filtered by `categoryId` |

---

## ☁️ Deployment (Vercel)

This app is deployed on **Vercel**, connected to this GitHub repository:

- Pushing to **`main`** creates a **Production** deployment.
- Pushing to **any other branch** creates a **Preview** deployment with its own URL — production is not touched. Always test changes on a branch preview first, then merge to `main`.
- No environment variables or API keys need to be configured on Vercel.

---

## ➕ Adding Questions

Add an object to `data/questions.json`:

```json
{
  "id": "sci-13",
  "categoryId": "science",
  "chapterId": "sci-bio",
  "difficulty": "easy",
  "question": "Your question?",
  "options": ["Option A", "Option B", "Option C", "Option D"],
  "correctIndex": 0,
  "explanation": "Why the correct option is right.",
  "topics": ["biology", "your topic keywords"]
}
```

The `topics` tags are what the Topic Quiz Builder matches against, so add every keyword a student might type.
