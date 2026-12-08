/**
 * EduQuiz Pro - Full Student Learning & Exam Platform Controller
 * Features: Tab Navigation, Chapters, Custom Test Builder, 3D Flashcards, Revision Notes, Bookmarks & Spaced Repetition, and Analytics.
 */

document.addEventListener('DOMContentLoaded', () => {
  // ----------------------------------------------------
  // Application State & Local Storage
  // ----------------------------------------------------
  let appState = {
    currentCategory: null,        
    questions: [],                 
    currentIndex: 0,               
    userAnswers: [],               
    timerEnabled: true,            
    timerSeconds: 35,              
    timerInterval: null,           
    soundEnabled: true,            
    streakCount: parseInt(localStorage.getItem('eduquiz_streak')) || 0,
    totalXP: parseInt(localStorage.getItem('eduquiz_xp')) || 0,
    quizzesTaken: parseInt(localStorage.getItem('eduquiz_taken')) || 0,
    correctTotal: parseInt(localStorage.getItem('eduquiz_correct')) || 0,
    questionsTotal: parseInt(localStorage.getItem('eduquiz_total_q')) || 0,
    bookmarks: (() => { try { return JSON.parse(localStorage.getItem('eduquiz_bookmarks') || '[]'); } catch (e) { return []; } })(),
    flashcards: [],
    currentFcIndex: 0,
    negativeMarking: false
  };

  // ----------------------------------------------------
  // Web Audio API Sound Effects Synthesizer
  // ----------------------------------------------------
  let audioCtx = null;

  function initAudio() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function playSfx(type) {
    if (!appState.soundEnabled) return;
    try {
      initAudio();
      if (!audioCtx) return;

      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === 'correct') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.1);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
      } else if (type === 'incorrect') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.setValueAtTime(130, now + 0.12);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
      } else if (type === 'tick') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(800, now);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.05);
      } else if (type === 'victory') {
        const notes = [523.25, 659.25, 783.99, 1046.50];
        notes.forEach((freq, idx) => {
          const noteOsc = audioCtx.createOscillator();
          const noteGain = audioCtx.createGain();
          noteOsc.type = 'sine';
          noteOsc.frequency.setValueAtTime(freq, now + (idx * 0.08));
          noteGain.gain.setValueAtTime(0.15, now + (idx * 0.08));
          noteGain.gain.exponentialRampToValueAtTime(0.001, now + (idx * 0.08) + 0.25);
          noteOsc.connect(noteGain);
          noteGain.connect(audioCtx.destination);
          noteOsc.start(now + (idx * 0.08));
          noteOsc.stop(now + (idx * 0.08) + 0.25);
        });
      }
    } catch (e) {
      console.warn('Audio SFX error:', e);
    }
  }

  // ----------------------------------------------------
  // DOM References
  // ----------------------------------------------------
  const DOM = {
    brandLogo: document.getElementById('brand-logo'),
    soundToggleBtn: document.getElementById('sound-toggle-btn'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    themeIcon: document.getElementById('theme-icon'),
    themeText: document.getElementById('theme-text'),
    soundIcon: document.getElementById('sound-icon'),
    soundText: document.getElementById('sound-text'),
    timerToggle: document.getElementById('timer-toggle'),

    // Navigation Tabs
    tabBtns: document.querySelectorAll('.tab-btn'),
    bookmarkCount: document.getElementById('bookmark-count'),

    // View Screens
    categoryScreen: document.getElementById('category-screen'),
    builderScreen: document.getElementById('builder-screen'),
    flashcardsScreen: document.getElementById('flashcards-screen'),
    bookmarksScreen: document.getElementById('bookmarks-screen'),
    analyticsScreen: document.getElementById('analytics-screen'),
    quizScreen: document.getElementById('quiz-screen'),
    resultScreen: document.getElementById('result-screen'),

    // Category Screen
    categoriesContainer: document.getElementById('categories-container'),
    aiForm: document.getElementById('ai-quiz-form'),
    aiInput: document.getElementById('ai-topic-input'),
    aiDifficulty: document.getElementById('ai-difficulty'),
    aiGenerateBtn: document.getElementById('ai-generate-btn'),

    // Custom Builder
    builderForm: document.getElementById('custom-builder-form'),
    builderSubject: document.getElementById('builder-subject'),
    builderDifficulty: document.getElementById('builder-difficulty'),
    builderCount: document.getElementById('builder-count'),
    builderNegative: document.getElementById('builder-negative'),

    // Flashcards & Notes
    flashcardElement: document.getElementById('flashcard-element'),
    flashcardTag: document.getElementById('flashcard-tag'),
    flashcardQuestion: document.getElementById('flashcard-question'),
    flashcardAnswer: document.getElementById('flashcard-answer'),
    fcPrevBtn: document.getElementById('fc-prev-btn'),
    fcNextBtn: document.getElementById('fc-next-btn'),
    fcCounterText: document.getElementById('fc-counter-text'),
    notesContainer: document.getElementById('notes-container'),

    // Bookmarks
    bookmarksListContainer: document.getElementById('bookmarks-list-container'),

    // Analytics
    analyticsAccuracy: document.getElementById('analytics-accuracy'),
    analyticsXP: document.getElementById('analytics-xp'),
    analyticsStreak: document.getElementById('analytics-streak'),
    analyticsTaken: document.getElementById('analytics-taken'),

    // Active Quiz
    quizCategoryPill: document.getElementById('quiz-category-pill'),
    quizStreakPill: document.getElementById('quiz-streak-pill'),
    bookmarkBtn: document.getElementById('bookmark-btn'),
    quizQuestionCounter: document.getElementById('quiz-question-counter'),
    timerContainer: document.getElementById('timer-container'),
    timerCountdown: document.getElementById('timer-countdown'),
    progressBarFill: document.getElementById('progress-bar-fill'),
    timeBarContainer: document.getElementById('time-bar-container'),
    timeBarFill: document.getElementById('time-bar-fill'),
    questionText: document.getElementById('question-text'),
    optionsContainer: document.getElementById('options-container'),
    feedbackBox: document.getElementById('feedback-box'),
    feedbackIcon: document.getElementById('feedback-icon'),
    feedbackTitle: document.getElementById('feedback-title'),
    feedbackExplanation: document.getElementById('feedback-explanation'),
    quitQuizBtn: document.getElementById('quit-quiz-btn'),
    nextQuestionBtn: document.getElementById('next-question-btn'),

    // Result Screen
    resultBadge: document.getElementById('result-badge'),
    resultIcon: document.getElementById('result-icon'),
    scorePercentage: document.getElementById('score-percentage'),
    scoreGrade: document.getElementById('score-grade'),
    statTotal: document.getElementById('stat-total'),
    statCorrect: document.getElementById('stat-correct'),
    statIncorrect: document.getElementById('stat-incorrect'),
    statXP: document.getElementById('stat-xp'),
    reviewContainer: document.getElementById('review-container'),
    restartQuizBtn: document.getElementById('restart-quiz-btn'),
    printScorecardBtn: document.getElementById('print-scorecard-btn'),
    homeBtn: document.getElementById('home-btn')
  };

  // ----------------------------------------------------
  // Initialize App
  // ----------------------------------------------------
  async function init() {
    bindEvents();
    updateBookmarkCount();
    await loadCategories();
    await loadFlashcards();
    await loadNotes();
  }

  function applyTheme(theme, save) {
    document.documentElement.setAttribute('data-theme', theme);
    const isLight = theme === 'light';
    if (DOM.themeIcon) DOM.themeIcon.textContent = isLight ? '☀️' : '🌙';
    if (DOM.themeText) DOM.themeText.textContent = isLight ? 'Light' : 'Dark';
    if (save) {
      try { localStorage.setItem('eduquiz-theme', theme); } catch (e) { /* ignore */ }
    }
  }

  function bindEvents() {
    DOM.brandLogo.addEventListener('click', resetToHome);

    // Light / Dark Theme Toggle (choice is remembered)
    applyTheme(document.documentElement.getAttribute('data-theme') || 'dark', false);
    DOM.themeToggleBtn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      applyTheme(next, true);
      playSfx('tick');
    });

    // Audio SFX Toggle
    DOM.soundToggleBtn.addEventListener('click', () => {
      appState.soundEnabled = !appState.soundEnabled;
      DOM.soundIcon.textContent = appState.soundEnabled ? '🔊' : '🔇';
      DOM.soundText.textContent = appState.soundEnabled ? 'Sound ON' : 'Mute';
    });

    // Timer Toggle
    DOM.timerToggle.addEventListener('change', (e) => {
      appState.timerEnabled = e.target.checked;
      if (!appState.timerEnabled) {
        stopTimer();
        DOM.timerContainer.classList.add('hidden');
      } else {
        DOM.timerContainer.classList.remove('hidden');
      }
    });

    // Quick Play: one tap starts a mixed-subject quiz for the class level
    document.querySelectorAll('[data-quick-level]').forEach(btn => {
      btn.addEventListener('click', () => {
        const level = btn.getAttribute('data-quick-level');
        const names = { easy: 'Class 1–5 Quiz', medium: 'Class 6–8 Quiz', hard: 'Class 9–10 Quiz' };
        startFilteredQuiz({ difficulty: level, count: 10, name: names[level] || 'Quick Quiz' });
      });
    });

    // Tab Navigation
    DOM.tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const targetScreenId = btn.getAttribute('data-tab');
        switchTab(targetScreenId, btn);
      });
    });

    // AI Quiz Form
    DOM.aiForm.addEventListener('submit', handleAiQuizGeneration);

    // Custom Builder Form
    DOM.builderForm.addEventListener('submit', handleCustomBuilderStart);

    // Flashcards controls
    DOM.flashcardElement.addEventListener('click', () => {
      DOM.flashcardElement.classList.toggle('flipped');
    });
    DOM.fcPrevBtn.addEventListener('click', () => navigateFlashcard(-1));
    DOM.fcNextBtn.addEventListener('click', () => navigateFlashcard(1));

    // Quiz Controls
    DOM.bookmarkBtn.addEventListener('click', toggleCurrentBookmark);
    DOM.nextQuestionBtn.addEventListener('click', handleNextQuestion);
    DOM.quitQuizBtn.addEventListener('click', () => {
      if (confirm('Are you sure you want to quit this quiz? Progress will be lost.')) {
        resetToHome();
      }
    });

    // Keyboard shortcuts: 1-4 / A-D answer, Enter = next (quiz screen only)
    document.addEventListener('keydown', (e) => {
      if (DOM.quizScreen.classList.contains('hidden-screen')) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
      const key = e.key.toLowerCase();
      const numMap = { '1': 0, '2': 1, '3': 2, '4': 3, 'a': 0, 'b': 1, 'c': 2, 'd': 3 };
      if (key in numMap) {
        const btns = DOM.optionsContainer.querySelectorAll('.option-btn:not(:disabled)');
        const btn = btns[numMap[key]];
        if (btn) btn.click();
      } else if (e.key === 'Enter' && !DOM.nextQuestionBtn.disabled) {
        e.preventDefault();
        DOM.nextQuestionBtn.click();
      }
    });

    // Result Screen Buttons
    DOM.restartQuizBtn.addEventListener('click', restartCurrentQuiz);
    DOM.printScorecardBtn.addEventListener('click', () => window.print());
    DOM.homeBtn.addEventListener('click', resetToHome);
  }

  // ----------------------------------------------------
  // Tab Switcher Controller
  // ----------------------------------------------------
  function switchTab(targetScreenId, activeBtn) {
    stopTimer();

    // Update active tab button state
    DOM.tabBtns.forEach(btn => btn.classList.remove('active'));
    if (activeBtn) activeBtn.classList.add('active');

    // Show target screen
    const screens = [
      DOM.categoryScreen, DOM.builderScreen, DOM.flashcardsScreen, 
      DOM.bookmarksScreen, DOM.analyticsScreen, DOM.quizScreen, DOM.resultScreen
    ];

    screens.forEach(screen => {
      if (screen.id === targetScreenId) {
        screen.classList.remove('hidden-screen');
        screen.classList.add('active-screen');
      } else {
        screen.classList.add('hidden-screen');
        screen.classList.remove('active-screen');
      }
    });

    if (targetScreenId === 'bookmarks-screen') renderBookmarksList();
    if (targetScreenId === 'analytics-screen') renderAnalyticsDashboard();
  }

  function resetToHome() {
    switchTab('category-screen', DOM.tabBtns[0]);
  }

  // ----------------------------------------------------
  // Categories & Chapter Loading
  // ----------------------------------------------------
  async function loadCategories() {
    DOM.categoriesContainer.innerHTML = `
      <div class="loading-state">
        <div class="spinner-large"></div>
        <p>Loading subjects and chapters...</p>
      </div>
    `;

    const res = await QuizAPI.fetchCategories();
    if (res.success && res.categories) {
      const totalQ = res.categories.reduce((sum, c) => sum + (c.questionCount || 0), 0);
      const hq = document.getElementById('hero-stat-questions');
      if (hq && totalQ > 0) hq.textContent = totalQ;
      renderCategories(res.categories);
    } else {
      DOM.categoriesContainer.innerHTML = `<div class="loading-state"><p>⚠️ Failed to load subjects.</p></div>`;
    }
  }

  function renderCategories(categories) {
    DOM.categoriesContainer.innerHTML = '';
    categories.forEach(cat => {
      const card = document.createElement('div');
      card.className = 'category-card';

      let chaptersHTML = '';
      if (cat.chapters && cat.chapters.length > 0) {
        chaptersHTML = `<div class="chapters-list">`;
        cat.chapters.forEach(ch => {
          chaptersHTML += `<button class="chapter-btn" data-cat="${cat.id}" data-chap="${ch.id}">📖 ${ch.name}</button>`;
        });
        chaptersHTML += `</div>`;
      }

      card.innerHTML = `
        <div class="card-icon">${cat.icon}</div>
        <h3>${cat.name}</h3>
        <p>${cat.description}</p>
        <div class="card-meta">
          <span>${cat.questionCount} Questions</span>
          <span>Mixed Difficulty</span>
        </div>
        ${chaptersHTML}
      `;

      // Main card click -> start subject quiz
      card.addEventListener('click', (e) => {
        if (e.target.classList.contains('chapter-btn')) {
          const catId = e.target.getAttribute('data-cat');
          const chapId = e.target.getAttribute('data-chap');
          startFilteredQuiz({ categoryId: catId, chapterId: chapId, name: e.target.textContent });
        } else {
          startFilteredQuiz({ categoryId: cat.id, name: cat.name });
        }
      });

      DOM.categoriesContainer.appendChild(card);
    });
  }

  // AI Quiz Generation
  async function handleAiQuizGeneration(e) {
    e.preventDefault();
    const topic = DOM.aiInput.value.trim();
    if (!topic) return;

    const btnText = DOM.aiGenerateBtn.querySelector('.btn-text');
    const spinner = DOM.aiGenerateBtn.querySelector('.spinner');
    btnText.textContent = 'Building...';
    spinner.classList.remove('hidden');
    DOM.aiGenerateBtn.disabled = true;

    const difficulty = DOM.aiDifficulty ? DOM.aiDifficulty.value : 'mixed';
    const res = await QuizAPI.generateTopicQuiz(topic, difficulty, 10);

    btnText.textContent = 'Build Quiz';
    spinner.classList.add('hidden');
    DOM.aiGenerateBtn.disabled = false;

    if (res.success && res.questions && res.questions.length > 0) {
      const levelName = difficulty && difficulty !== 'mixed' ? ` (${difficulty.toUpperCase()})` : '';
      appState.currentCategory = { id: 'topic', name: `Topic: ${topic}${levelName}` };
      appState.questions = res.questions;
      appState.currentIndex = 0;
      appState.userAnswers = [];
      DOM.aiInput.value = '';
      beginQuizSession();
    } else {
      alert('Error generating topic quiz: ' + (res.message || 'Please try again.'));
    }
  }

  // Custom Test Builder Form Handler
  async function handleCustomBuilderStart(e) {
    e.preventDefault();

    const subject = DOM.builderSubject.value;
    const difficulty = DOM.builderDifficulty.value;
    const count = DOM.builderCount.value;
    const negative = DOM.builderNegative.value === 'true';

    appState.negativeMarking = negative;

    const res = await QuizAPI.fetchQuiz({
      categoryId: subject,
      difficulty,
      count
    });

    if (res.success && res.questions && res.questions.length > 0) {
      appState.currentCategory = { id: subject || 'custom', name: `Custom Test (${difficulty.toUpperCase()})` };
      appState.questions = res.questions;
      appState.currentIndex = 0;
      appState.userAnswers = [];
      beginQuizSession();
    } else {
      alert('No questions match the selected criteria. Try different parameters.');
    }
  }

  async function startFilteredQuiz(params) {
    // Every quiz is 10 questions
    const res = await QuizAPI.fetchQuiz({ ...params, count: 10 });

    if (res.success && res.questions && res.questions.length > 0) {
      appState.currentCategory = { id: params.categoryId || 'quiz', name: params.name || 'Subject Test' };
      appState.questions = res.questions;
      appState.currentIndex = 0;
      appState.userAnswers = [];
      appState.negativeMarking = false;
      beginQuizSession();
    } else {
      alert('Could not load questions for this topic.');
    }
  }

  function beginQuizSession() {
    switchTab('quiz-screen');
    DOM.quizCategoryPill.textContent = appState.currentCategory.name || 'Quiz';
    updateStreakUI();
    renderQuestion();
  }

  function updateStreakUI() {
    DOM.quizStreakPill.textContent = `🔥 ${appState.streakCount} Streak`;
  }

  // ----------------------------------------------------
  // Flashcards & Revision Notes Logic
  // ----------------------------------------------------
  async function loadFlashcards() {
    const res = await QuizAPI.fetchFlashcards();
    if (res.success && res.flashcards && res.flashcards.length > 0) {
      const hf = document.getElementById('hero-stat-flashcards');
      if (hf) hf.textContent = res.flashcards.length;
      appState.flashcards = res.flashcards;
      appState.currentFcIndex = 0;
      renderFlashcard();
    }
  }

  function renderFlashcard() {
    if (!appState.flashcards || appState.flashcards.length === 0) return;
    DOM.flashcardElement.classList.remove('flipped');
    const card = appState.flashcards[appState.currentFcIndex];
    DOM.flashcardTag.textContent = card.topic || 'Concept';
    DOM.flashcardQuestion.textContent = card.front;
    DOM.flashcardAnswer.textContent = card.back;
    DOM.fcCounterText.textContent = `Card ${appState.currentFcIndex + 1} of ${appState.flashcards.length}`;
  }

  function navigateFlashcard(direction) {
    if (!appState.flashcards || appState.flashcards.length === 0) return;
    appState.currentFcIndex += direction;
    if (appState.currentFcIndex < 0) appState.currentFcIndex = appState.flashcards.length - 1;
    if (appState.currentFcIndex >= appState.flashcards.length) appState.currentFcIndex = 0;
    renderFlashcard();
  }

  async function loadNotes() {
    const res = await QuizAPI.fetchNotes();
    if (res.success && res.notes) {
      renderNotes(res.notes);
    }
  }

  function renderNotes(notes) {
    DOM.notesContainer.innerHTML = '';
    notes.forEach(note => {
      const noteEl = document.createElement('div');
      noteEl.className = 'note-card';
      noteEl.innerHTML = `
        <div class="note-title">📖 ${note.title}</div>
        <div class="note-body">${escapeHtml(note.summary)}</div>
      `;
      DOM.notesContainer.appendChild(noteEl);
    });
  }

  // ----------------------------------------------------
  // Bookmarks & Spaced Repetition
  // ----------------------------------------------------
  function updateBookmarkCount() {
    DOM.bookmarkCount.textContent = appState.bookmarks.length;
    localStorage.setItem('eduquiz_bookmarks', JSON.stringify(appState.bookmarks));
  }

  function toggleCurrentBookmark() {
    const currentQ = appState.questions[appState.currentIndex];
    if (!currentQ) return;

    const existingIndex = appState.bookmarks.findIndex(b => b.id === currentQ.id);
    if (existingIndex >= 0) {
      appState.bookmarks.splice(existingIndex, 1);
      DOM.bookmarkBtn.classList.remove('bookmarked');
      DOM.bookmarkBtn.textContent = '🔖 Bookmark';
    } else {
      appState.bookmarks.push({
        id: currentQ.id,
        question: currentQ.question,
        options: currentQ.options,
        category: appState.currentCategory ? appState.currentCategory.name : 'General'
      });
      DOM.bookmarkBtn.classList.add('bookmarked');
      DOM.bookmarkBtn.textContent = '🔖 Bookmarked';
    }
    updateBookmarkCount();
  }

  function renderBookmarksList() {
    DOM.bookmarksListContainer.innerHTML = '';
    if (appState.bookmarks.length === 0) {
      DOM.bookmarksListContainer.innerHTML = `
        <div class="empty-state">
          <p>No saved bookmarks yet! Click the 🔖 icon on any question during a quiz to save it here for spaced revision.</p>
        </div>
      `;
      return;
    }

    appState.bookmarks.forEach((bm, idx) => {
      const card = document.createElement('div');
      card.className = 'bookmark-item';
      card.innerHTML = `
        <div class="review-q-title">${idx + 1}. ${escapeHtml(bm.question)}</div>
        <span class="category-pill">${escapeHtml(bm.category)}</span>
      `;
      DOM.bookmarksListContainer.appendChild(card);
    });
  }

  // ----------------------------------------------------
  // Analytics Dashboard
  // ----------------------------------------------------
  function renderAnalyticsDashboard() {
    const accuracy = appState.questionsTotal > 0 
      ? Math.round((appState.correctTotal / appState.questionsTotal) * 100) 
      : 0;

    DOM.analyticsAccuracy.textContent = `${accuracy}%`;
    DOM.analyticsXP.textContent = appState.totalXP;
    DOM.analyticsStreak.textContent = `${appState.streakCount} Days`;
    DOM.analyticsTaken.textContent = appState.quizzesTaken;
  }

  // ----------------------------------------------------
  // Quiz Engine
  // ----------------------------------------------------
  function renderQuestion() {
    stopTimer();
    DOM.feedbackBox.classList.add('hidden');
    DOM.nextQuestionBtn.disabled = true;

    const total = appState.questions.length;
    const currentQ = appState.questions[appState.currentIndex];

    // Check if current question is bookmarked
    const isBookmarked = appState.bookmarks.some(b => b.id === currentQ.id);
    if (isBookmarked) {
      DOM.bookmarkBtn.classList.add('bookmarked');
      DOM.bookmarkBtn.textContent = '🔖 Bookmarked';
    } else {
      DOM.bookmarkBtn.classList.remove('bookmarked');
      DOM.bookmarkBtn.textContent = '🔖 Bookmark';
    }

    // Counter & Progress Bar
    DOM.quizQuestionCounter.textContent = `Question ${appState.currentIndex + 1} of ${total}`;
    const progressPercent = ((appState.currentIndex) / total) * 100;
    DOM.progressBarFill.style.width = `${progressPercent}%`;

    DOM.questionText.textContent = `${appState.currentIndex + 1}. ${currentQ.question}`;

    // Options
    DOM.optionsContainer.innerHTML = '';
    const letters = ['A', 'B', 'C', 'D'];

    currentQ.options.forEach((optText, index) => {
      const btn = document.createElement('button');
      btn.className = 'option-btn';
      btn.innerHTML = `
        <span class="option-letter">${letters[index]}</span>
        <span class="option-text">${escapeHtml(optText)}</span>
      `;
      btn.addEventListener('click', () => handleOptionSelection(index, optText, btn));
      DOM.optionsContainer.appendChild(btn);
    });

    if (appState.timerEnabled) {
      DOM.timerContainer.classList.remove('hidden');
      if (DOM.timeBarContainer) DOM.timeBarContainer.classList.remove('hidden');
      if (DOM.timeBarFill) { DOM.timeBarFill.style.width = '100%'; DOM.timeBarFill.classList.remove('low'); }
      startTimer();
    } else {
      DOM.timerContainer.classList.add('hidden');
      if (DOM.timeBarContainer) DOM.timeBarContainer.classList.add('hidden');
    }
  }

  async function handleOptionSelection(selectedIndex, selectedOptionText, clickedBtn) {
    stopTimer();

    const allOptionBtns = DOM.optionsContainer.querySelectorAll('.option-btn');
    allOptionBtns.forEach(btn => btn.disabled = true);

    const currentQ = appState.questions[appState.currentIndex];

    appState.userAnswers.push({
      questionId: currentQ.id,
      selectedIndex,
      selectedOptionText,
      optionMapping: currentQ.optionMapping,
      displayedOptions: currentQ.options
    });

    clickedBtn.classList.add('selected');

    // Instant feedback is checked on the server for every quiz type.
    // The correct answer is never sent to the browser in advance.
    const res = await QuizAPI.checkAnswer({
      questionId: currentQ.id,
      selectedOptionText,
      selectedIndex,
      optionMapping: currentQ.optionMapping
    });

    if (res.success) {
      if (res.isCorrect) {
        clickedBtn.classList.add('correct');
        playSfx('correct');
        appState.streakCount++;
        updateStreakUI();
        showFeedback(true, 'Correct Answer! 🎉', res.explanation);
      } else {
        clickedBtn.classList.add('incorrect');
        playSfx('incorrect');
        appState.streakCount = 0;
        updateStreakUI();

        const correctDisplayIdx = currentQ.options.findIndex(opt => opt === res.correctOptionText);
        if (correctDisplayIdx >= 0) {
          allOptionBtns[correctDisplayIdx].classList.add('correct');
        }
        showFeedback(false, 'Incorrect Answer', res.explanation);
      }
    }

    DOM.nextQuestionBtn.disabled = false;
    DOM.nextQuestionBtn.textContent = (appState.currentIndex === appState.questions.length - 1)
      ? 'View Final Results 🏆'
      : 'Next Question ➔';
  }

  function showFeedback(isCorrect, title, explanation) {
    DOM.feedbackBox.className = `feedback-box ${isCorrect ? 'correct' : 'incorrect'}`;
    DOM.feedbackIcon.textContent = isCorrect ? '✓' : '✗';
    DOM.feedbackTitle.textContent = title;
    DOM.feedbackExplanation.textContent = explanation;
    DOM.feedbackBox.classList.remove('hidden');
  }

  // Timer
  function startTimer() {
    appState.timerSeconds = 35;
    updateTimerUI();

    appState.timerInterval = setInterval(() => {
      appState.timerSeconds--;
      updateTimerUI();

      if (appState.timerSeconds <= 5 && appState.timerSeconds > 0) {
        playSfx('tick');
      }

      if (appState.timerSeconds <= 0) {
        stopTimer();
        handleTimerTimeout();
      }
    }, 1000);
  }

  function stopTimer() {
    if (appState.timerInterval) {
      clearInterval(appState.timerInterval);
      appState.timerInterval = null;
    }
  }

  function updateTimerUI() {
    DOM.timerCountdown.textContent = `${appState.timerSeconds}s`;
    if (DOM.timeBarFill) {
      const pct = Math.max(0, (appState.timerSeconds / 35) * 100);
      DOM.timeBarFill.style.width = `${pct}%`;
      DOM.timeBarFill.classList.toggle('low', appState.timerSeconds <= 5);
    }
    if (appState.timerSeconds <= 5) {
      DOM.timerContainer.classList.add('warning');
    } else {
      DOM.timerContainer.classList.remove('warning');
    }
  }

  function handleTimerTimeout() {
    playSfx('incorrect');
    appState.streakCount = 0;
    updateStreakUI();

    const currentQ = appState.questions[appState.currentIndex];
    appState.userAnswers.push({
      questionId: currentQ.id,
      selectedIndex: -1,
      selectedOptionText: null,
      optionMapping: currentQ.optionMapping,
      displayedOptions: currentQ.options
    });

    const allOptionBtns = DOM.optionsContainer.querySelectorAll('.option-btn');
    allOptionBtns.forEach(btn => btn.disabled = true);

    showFeedback(false, '⏱️ Time Expired!', 'Time ran out for this question.');
    DOM.nextQuestionBtn.disabled = false;
    DOM.nextQuestionBtn.textContent = (appState.currentIndex === appState.questions.length - 1) 
      ? 'View Final Results 🏆' 
      : 'Next Question ➔';
  }

  function handleNextQuestion() {
    if (appState.currentIndex < appState.questions.length - 1) {
      appState.currentIndex++;
      renderQuestion();
    } else {
      submitAndShowResults();
    }
  }

  // Submit and Render Results
  async function submitAndShowResults() {
    stopTimer();
    DOM.progressBarFill.style.width = '100%';

    const payload = {
      categoryId: appState.currentCategory.id,
      userAnswers: appState.userAnswers,
      negativeMarking: appState.negativeMarking
    };

    const res = await QuizAPI.submitQuiz(payload);

    if (res.success && res.summary) {
      playSfx('victory');

      // Update Analytics
      appState.quizzesTaken++;
      appState.correctTotal += res.summary.correctCount;
      appState.questionsTotal += res.summary.total;
      appState.totalXP += res.summary.totalXP;

      localStorage.setItem('eduquiz_streak', appState.streakCount);
      localStorage.setItem('eduquiz_xp', appState.totalXP);
      localStorage.setItem('eduquiz_taken', appState.quizzesTaken);
      localStorage.setItem('eduquiz_correct', appState.correctTotal);
      localStorage.setItem('eduquiz_total_q', appState.questionsTotal);

      renderResults(res.summary, res.review);
      switchTab('result-screen');
      if (res.summary.percentage >= 60) launchConfetti();
    } else {
      alert('Error submitting answers.');
    }
  }

  function renderResults(summary, reviewList) {
    DOM.resultBadge.textContent = summary.badge;
    DOM.scorePercentage.textContent = `${summary.percentage}%`;
    DOM.scoreGrade.textContent = `Grade: ${summary.grade}`;

    DOM.statTotal.textContent = summary.total;
    DOM.statCorrect.textContent = summary.correctCount;
    DOM.statIncorrect.textContent = summary.incorrectCount;
    DOM.statXP.textContent = summary.totalXP;

    DOM.reviewContainer.innerHTML = '';
    reviewList.forEach((item, index) => {
      const reviewCard = document.createElement('div');
      reviewCard.className = `review-item ${item.isCorrect ? 'correct' : 'incorrect'}`;

      const userChoiceText = item.selectedOptionText ? item.selectedOptionText : '<em>Skipped / Timed Out</em>';

      reviewCard.innerHTML = `
        <div class="review-q-title">${index + 1}. ${escapeHtml(item.question)}</div>
        <div class="review-ans-row">
          <strong>Your Answer:</strong> <span style="color: ${item.isCorrect ? 'var(--accent-green)' : 'var(--danger-red)'}">${escapeHtml(userChoiceText)}</span>
        </div>
        ${!item.isCorrect ? `<div class="review-ans-row"><strong>Correct Answer:</strong> <span style="color: var(--accent-green)">${escapeHtml(item.correctOptionText)}</span></div>` : ''}
        <div class="review-exp">💡 <strong>Explanation:</strong> ${escapeHtml(item.explanation)}</div>
      `;
      DOM.reviewContainer.appendChild(reviewCard);
    });
  }

  // Lightweight confetti celebration (no library, just animated pieces)
  function launchConfetti() {
    const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#a78bfa'];
    const layer = document.createElement('div');
    layer.className = 'confetti-layer';
    for (let i = 0; i < 60; i++) {
      const piece = document.createElement('span');
      piece.className = 'confetti-piece';
      piece.style.left = Math.random() * 100 + '%';
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.animationDelay = (Math.random() * 0.6) + 's';
      piece.style.animationDuration = (2.2 + Math.random() * 1.6) + 's';
      piece.style.transform = `rotate(${Math.random() * 360}deg)`;
      layer.appendChild(piece);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 4500);
  }

  function restartCurrentQuiz() {
    if (appState.currentCategory) {
      appState.currentIndex = 0;
      appState.userAnswers = [];
      beginQuizSession();
    } else {
      resetToHome();
    }
  }

  function escapeHtml(str) {
    if (typeof str !== 'string') return str;
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  init();
});
