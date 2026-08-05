# 🎓 EduQuiz - Full-Stack Student Quiz Application

EduQuiz is a clean, modern, student-focused full-stack Quiz Application built using **pure JavaScript** for both the frontend and backend. It features curated academic subjects, interactive quizzes, timer options, detailed score reports with explanations, and a custom **AI Quiz Generator powered by Google Gemini API**.

---

## 🛠️ Tech Stack

- **Frontend**: HTML5, Vanilla CSS3 (Custom Design System, Responsive Layout, Academic Theme), Vanilla JavaScript (ES6 Modules/DOM Controllers).
- **Backend**: Node.js, Express.js (REST API, CORS, JSON file handling).
- **Database**: Local JSON files (`categories.json`, `questions.json`) + Gemini AI Integration for dynamic quiz generation.

---

## ✨ Features

- **Academic Student Theme**: Styled with student-friendly colors (Academic Blue `#2563eb`, Emerald Green `#10b981` success/accent, Soft Slate `#f8fafc` background) and clean card UI.
- **Curated Subjects**: Mathematics, Computer Science, General Science, and World History.
- **Custom AI Quiz Generator**: Students can enter any topic (e.g. "Photosynthesis", "Ancient Rome", "Quantum Physics") to generate a 5-question quiz using Gemini AI.
- **Timer Feature**: Built-in 15-second per-question countdown timer with visual warning alerts and enable/disable toggle.
- **Progress Bar & Navigation**: Visual completion progress bar, next question buttons, and quit quiz options.
- **Instant Answer Feedback**: Option highlight colors (green for correct, red for incorrect) accompanied by educational explanations.
- **Final Results & Review**: Comprehensive score percentage, performance grade (A+, A, B, C, F), correct/incorrect stats, and full question-by-question review with explanations.

---

## 📁 Folder Structure

```
quiz-app/
├── .env                  # Environment configuration (PORT, GEMINI_API_KEY)
├── package.json          # Node.js dependencies and scripts
├── server.js             # Express backend server with REST API routes
├── data/
│   ├── categories.json   # Curated academic subjects dataset
│   └── questions.json    # Questions, options, answers, and explanations
├── public/
│   ├── index.html        # Single Page Application HTML shell
│   ├── css/
│   │   └── style.css     # Design system, CSS variables, card UI, & animations
│   └── js/
│       ├── api.js        # Frontend API fetch client module
│       └── app.js        # Main quiz engine, state controller, and UI renderer
└── README.md             # Project documentation and run instructions
```

---

## 🚀 Run Instructions

### Prerequisites
- Node.js (version 18+ recommended) installed on your system.

### 1. Install Dependencies
Open a terminal inside the project directory and run:
```bash
npm install
```

### 2. Configure Environment Variables
Ensure the `.env` file contains your Gemini API key:
```env
PORT=3000
GEMINI_API_KEY=AIzaSyDgZrpo6IQkOaFpMj2Tx-bbXPxLRhp52UE
```

### 3. Start the Backend Server
Run the production server:
```bash
npm start
```
Or run in development mode with automatic reload:
```bash
npm run dev
```

### 4. Open in Browser
Visit [http://localhost:3000](http://localhost:3000) in your web browser.

---

## 📡 Backend API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| **GET** | `/api/categories` | Returns pre-built academic quiz categories |
| **GET** | `/api/quizzes/:categoryId` | Returns questions for the specified category |
| **POST** | `/api/submit` | Evaluates submitted user answers and returns score, grade, and feedback |
| **POST** | `/api/generate-quiz` | Generates a 5-question AI quiz on any topic via Gemini API |
