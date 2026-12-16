/**
 * Brainy — Premium Student Quiz Web App (SPA)
 * Vanilla JS, no build step. Talks to the existing Express API:
 *   GET  /api/categories, /api/quizzes, /api/flashcards, /api/notes
 *   POST /api/check, /api/submit, /api/generate-quiz
 * Profile/auth/history are LOCAL ONLY (localStorage) — there is no server
 * account system. Existing eduquiz_* progress keys are preserved.
 */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  function hashCode(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h << 5) - h + str.charCodeAt(i); return Math.abs(h); }

  const store = {
    get(key, fallback) { try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} },
    getRaw(key, fallback) { try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; } },
    setRaw(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }
  };

  const I18N = {
    en: { nav_dashboard:'Dashboard', nav_explore:'Explore Quizzes', nav_subjects:'My Subjects', nav_learning:'My Learning', games:'Brain Games', nav_games:'Brain Games', nav_history:'Quiz History', nav_leaderboard:'Leaderboard', nav_achievements:'Achievements', nav_analytics:'Analytics', nav_settings:'Settings', nav_help:'Help & Support', dashboard:'Dashboard', explore:'Explore Quizzes', subjects:'My Subjects', learning:'My Learning', history:'Quiz History', leaderboard:'Leaderboard', achievements:'Achievements', analytics:'Analytics', settings:'Settings', help:'Help & Support', profile:'My Profile', quiz:'Quiz', results:'Your Results', review:'Review Answers', subject:'Subject', details:'Quiz Details', start_quiz:'Start Quiz', questions:'questions', minutes:'min', easy:'Easy', medium:'Medium', hard:'Hard', mixed:'Mixed', search_ph:'Search quizzes, subjects, topics…' },
    ur: { nav_dashboard:'ڈیش بورڈ', nav_explore:'کوئز دیکھیں', nav_subjects:'میرے مضامین', nav_learning:'میری تعلیم', games:'دماغی کھیل', nav_games:'دماغی کھیل', nav_history:'کوئز کی تاریخ', nav_leaderboard:'لیڈر بورڈ', nav_achievements:'کامیابیاں', nav_analytics:'تجزیہ', nav_settings:'ترتیبات', nav_help:'مدد', dashboard:'ڈیش بورڈ', explore:'کوئز دیکھیں', subjects:'میرے مضامین', learning:'میری تعلیم', history:'کوئز کی تاریخ', leaderboard:'لیڈر بورڈ', achievements:'کامیابیاں', analytics:'تجزیہ', settings:'ترتیبات', help:'مدد', profile:'میرا پروفائل', quiz:'کوئز', results:'آپ کا نتیجہ', review:'جوابات دیکھیں', subject:'مضمون', details:'کوئز کی تفصیل', start_quiz:'کوئز شروع کریں', questions:'سوالات', minutes:'منٹ', easy:'آسان', medium:'درمیانہ', hard:'مشکل', mixed:'مختلف', search_ph:'کوئز، مضامین، موضوعات تلاش کریں…' }
  };
  let lang = store.getRaw('eduquiz_lang', 'en') === 'ur' ? 'ur' : 'en';
  const t = key => (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
  function applyLanguage() {
    document.documentElement.lang = lang === 'ur' ? 'ur' : 'en';
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    const gs = $('#globalSearch'); if (gs) gs.placeholder = t('search_ph');
  }

  const state = {
    profile: store.get('eduquiz_profile', null),
    prefs: store.get('eduquiz_prefs', { notifications: true, reminders: true, sound: false }),
    history: store.get('eduquiz_history', []),
    notifications: store.get('eduquiz_notifications', null),
    unlocked: store.get('eduquiz_unlocked', []),
    streak: parseInt(store.getRaw('eduquiz_streak', '0')) || 0,
    xp: parseInt(store.getRaw('eduquiz_xp', '0')) || 0,
    taken: parseInt(store.getRaw('eduquiz_taken', '0')) || 0,
    correctTotal: parseInt(store.getRaw('eduquiz_correct', '0')) || 0,
    questionsTotal: parseInt(store.getRaw('eduquiz_total_q', '0')) || 0,
    bookmarks: store.get('eduquiz_bookmarks', []),
    categories: [], catalog: [], flashcards: [], notes: [],
    currentQuiz: null, lastResult: null,
    daily: store.get('eduquiz_daily', { lastDate: '', streak: 0, completions: {} }),
    soundOn: store.getRaw('eduquiz_sound', '1') !== '0',
    explore: { query: '', subject: 'all', difficulty: 'mixed', listView: false },
    learnTab: 'flashcards', lbTab: 'weekly'
  };
  function saveProgress() {
    store.setRaw('eduquiz_streak', String(state.streak));
    store.setRaw('eduquiz_xp', String(state.xp));
    store.setRaw('eduquiz_taken', String(state.taken));
    store.setRaw('eduquiz_correct', String(state.correctTotal));
    store.setRaw('eduquiz_total_q', String(state.questionsTotal));
    store.set('eduquiz_bookmarks', state.bookmarks);
    store.set('eduquiz_history', state.history.slice(0, 100));
    store.set('eduquiz_unlocked', state.unlocked);
  }
  const saveProfile = () => store.set('eduquiz_profile', state.profile);
  const savePrefs = () => store.set('eduquiz_prefs', state.prefs);
  const saveNotifications = () => store.set('eduquiz_notifications', state.notifications);

  /* ================= kamal features: sound, confetti, mascot, levels, daily ================= */
  const saveDaily = () => store.set('eduquiz_daily', state.daily);
  const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  /* --- sound effects (WebAudio, no audio files) --- */
  let audioCtx = null;
  function ensureAudio() {
    if (!state.soundOn) return null;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) { return null; }
  }
  function tone(freq, startIn, dur, type, vol) {
    const ctx = ensureAudio(); if (!ctx) return;
    try {
      const t0 = ctx.currentTime + startIn;
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol || 0.08, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.05);
    } catch (e) { /* sound is best-effort */ }
  }
  const sfx = {
    click() { tone(620, 0, 0.07, 'triangle', 0.03); },
    correct() { tone(784, 0, 0.14, 'sine', 0.09); tone(1047, 0.11, 0.22, 'sine', 0.09); },
    wrong() { tone(196, 0, 0.28, 'sawtooth', 0.045); tone(147, 0.05, 0.3, 'sawtooth', 0.04); },
    timeout() { tone(440, 0, 0.16, 'triangle', 0.06); tone(330, 0.15, 0.24, 'triangle', 0.06); },
    lifeline() { tone(523, 0, 0.12, 'triangle', 0.07); tone(659, 0.1, 0.12, 'triangle', 0.07); tone(784, 0.2, 0.2, 'triangle', 0.07); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.32, 'triangle', 0.09)); tone(1319, 0.58, 0.5, 'sine', 0.08); },
    levelUp() { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.1, 0.3, 'sine', 0.085)); }
  };
  function setSound(on) {
    state.soundOn = !!on;
    store.setRaw('eduquiz_sound', on ? '1' : '0');
    const btn = $('#btnSound');
    if (btn) { btn.classList.toggle('sound-off', !on); btn.setAttribute('aria-pressed', String(on)); }
    if (on) sfx.click();
  }

  /* --- confetti (lightweight canvas, brand colors) --- */
  function confettiBurst(big) {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const canvas = document.createElement('canvas');
      canvas.className = 'confetti-canvas'; canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      const ctx = canvas.getContext('2d');
      const W = canvas.width = window.innerWidth, H = canvas.height = window.innerHeight;
      const colors = ['#4965F5', '#7856DC', '#19C997', '#FFB547', '#F05252'];
      const parts = Array.from({ length: big ? 170 : 110 }, () => ({
        x: Math.random() * W, y: -30 - Math.random() * H * 0.35,
        w: 6 + Math.random() * 7, h: 8 + Math.random() * 9,
        vy: 2.4 + Math.random() * 3.4, vx: -1.6 + Math.random() * 3.2,
        rot: Math.random() * Math.PI, vr: -0.14 + Math.random() * 0.28,
        color: colors[Math.floor(Math.random() * colors.length)], circle: Math.random() < 0.35
      }));
      const started = performance.now();
      (function frame(now) {
        const elapsed = now - started;
        ctx.clearRect(0, 0, W, H);
        parts.forEach(pt => {
          pt.y += pt.vy; pt.x += pt.vx + Math.sin((elapsed / 320) + pt.rot) * 0.7; pt.rot += pt.vr;
          ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
          ctx.globalAlpha = elapsed > 2100 ? Math.max(0, 1 - (elapsed - 2100) / 700) : 1;
          ctx.fillStyle = pt.color;
          if (pt.circle) { ctx.beginPath(); ctx.arc(0, 0, pt.w / 2, 0, Math.PI * 2); ctx.fill(); }
          else ctx.fillRect(-pt.w / 2, -pt.h / 2, pt.w, pt.h);
          ctx.restore();
        });
        if (elapsed < 2900) requestAnimationFrame(frame); else canvas.remove();
      })(started);
    } catch (e) { /* celebration is best-effort */ }
  }

  /* --- mascot (inline SVG owl, no external image) --- */
  function mascotSvg(mood) {
    const eyes = mood === 'happy' || mood === 'celebrate'
      ? '<path d="M28 42q5-6 10 0M62 42q5-6 10 0" stroke="#18213B" stroke-width="4" fill="none" stroke-linecap="round"/>'
      : mood === 'sad'
        ? '<circle cx="33" cy="44" r="4" fill="#18213B"/><circle cx="67" cy="44" r="4" fill="#18213B"/><path d="M26 34l12 4M74 34l-12 4" stroke="#18213B" stroke-width="3.4" stroke-linecap="round"/>'
        : '<circle cx="33" cy="43" r="5" fill="#18213B"/><circle cx="67" cy="43" r="5" fill="#18213B"/><circle cx="35" cy="41" r="1.7" fill="#fff"/><circle cx="69" cy="41" r="1.7" fill="#fff"/>';
    const beak = mood === 'celebrate'
      ? '<path d="M42 54h16l-8 11z" fill="#FFB547"/>'
      : '<path d="M43 53h14l-7 8z" fill="#FFB547"/>';
    const wings = mood === 'celebrate'
      ? '<path d="M14 58Q2 44 8 30q12 8 14 22zM86 58q12-14 6-28-12 8-14 22z" fill="#7856DC"/>'
      : '<path d="M15 56q-8 16 4 26 6-12 4-26zM85 56q8 16-4 26-6-12-4-26z" fill="#7856DC"/>';
    const hat = '<path d="M50 4 88 20 50 34 12 20z" fill="#18213B"/><path d="M34 27v13q16 9 32 0V27L50 34z" fill="#2b3757"/><path d="M88 20v16" stroke="#FFB547" stroke-width="4" stroke-linecap="round"/><circle cx="88" cy="40" r="5" fill="#FFB547"/>';
    return '<svg class="mascot-svg mascot-' + mood + '" viewBox="0 0 100 100" role="img" aria-label="Brainy mascot" focusable="false">' +
      wings + '<ellipse cx="50" cy="58" rx="36" ry="38" fill="#4965F5"/>' +
      '<ellipse cx="50" cy="70" rx="22" ry="23" fill="#EEF1FF"/>' +
      '<circle cx="33" cy="43" r="13" fill="#fff"/><circle cx="67" cy="43" r="13" fill="#fff"/>' +
      eyes + beak +
      '<circle cx="24" cy="56" r="5" fill="#FFB547" opacity=".65"/><circle cx="76" cy="56" r="5" fill="#FFB547" opacity=".65"/>' +
      '<path d="M38 94h9M53 94h9" stroke="#FFB547" stroke-width="5" stroke-linecap="round"/>' + hat + '</svg>';
  }
  const MASCOT_LINES = {
    en: {
      idle: ['You can do it!', 'Think calmly, champ.', 'One question at a time.', 'I believe in you!'],
      correct: ['Well done! Correct!', 'Brilliant work!', 'Yes! That is right!', 'Superb!'],
      wrong: ['No problem — next question!', 'No worries — learn and move on.', 'Almost! Keep going.'],
      timeout: ["Time's up — the next one is yours!", 'No problem — next question!'],
      celebrate: ['Amazing work!', 'You are a star!'],
      daily: ["Today's challenge is ready!", "Daily Challenge — let's go!"]
    },
    ur: {
      idle: ['تم کر سکتے ہو!', 'سکون سے سوچو، چیمپئن۔', 'ایک ایک سوال، آرام سے۔', 'مجھے تم پر یقین ہے!'],
      correct: ['شاباش! بالکل صحیح!', 'کمال کر دیا!', 'واہ! صحیح جواب!', 'زبردست!'],
      wrong: ['کوئی بات نہیں، اگلا سوال!', 'پریشان نہ ہو، سیکھو اور آگے بڑھو۔', 'قریب تھے! لگے رہو۔'],
      timeout: ['وقت ختم — اگلا تمہارا ہے!', 'کوئی بات نہیں، اگلا سوال!'],
      celebrate: ['کمال کر دیا!', 'تم ستارے ہو!'],
      daily: ['آج کا چیلنج تیار ہے!', 'روزانہ کا چیلنج — چلو شروع کریں!']
    }
  };
  function mascotLine(kind, seed) {
    const lines = (MASCOT_LINES[lang] || MASCOT_LINES.en)[kind] || MASCOT_LINES.en.idle;
    return lines[Math.abs(seed || 0) % lines.length];
  }
  function mascotHtml(mood, line) {
    return '<div class="mascot-wrap">' + mascotSvg(mood) +
      '<div class="mascot-bubble">' + esc(line) + '</div></div>';
  }

  /* --- XP levels --- */
  /* Inline SVG icons (no emojis in UI) */
  const ICONS = {
    flame: '<path d="M12 22c4.1 0 7-2.8 7-6.6 0-3-1.9-5.1-3.4-7.1C14.2 6.5 13.2 4.6 13.1 2.2 10.3 4.2 8.2 6.7 8 9.6c-.9-.5-1.7-1.3-2.2-2.4C5.3 8.9 5 10.4 5 12c0 5.6 3.1 10 7 10Z"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="m8.6 12.4 2.4 2.4 4.6-5.2"/>',
    x: '<circle cx="12" cy="12" r="8.5"/><path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
    star: '<path d="m12 3.6 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 3.6Z"/>',
    trophy: '<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 5.5H4.5a2.5 2.5 0 0 0 2.6 4.4M17 5.5h2.5a2.5 2.5 0 0 1-2.6 4.4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/>',
    bolt: '<path d="M13 2.5 4.5 13.5H11L9.8 21.5 18.5 10H12l1-7.5Z"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z"/><path d="M4 18V5.5"/><path d="M8.5 7.5H16"/>',
    code: '<path d="m8 7-4.5 5L8 17M16 7l4.5 5L16 17"/>',
    flask: '<path d="M10 3h4M10.5 3v5.2L5.8 18a2 2 0 0 0 1.8 3h8.8a2 2 0 0 0 1.8-3L13.5 8.2V3"/><path d="M8 14.5h8"/>',
    atom: '<circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="9" ry="3.8"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(120 12 12)"/>',
    dna: '<path d="M8 3c0 6 8 6 8 9s-8 3-8 9M16 3c0 6-8 6-8 9s8 3 8 9"/><path d="M8.6 6.5h6.8M8.6 17.5h6.8M9.8 12h4.4"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5Z"/>',
    map: '<path d="m9 4-5 1.8v13L9 17l6 1.8 5-1.8V4l-5 1.8L9 4Z"/><path d="M9 4v13M15 5.8v13"/>',
    scroll: '<path d="M7 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7"/><path d="M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2"/><path d="M10 8.5h6M10 12h6"/>',
    ruler: '<rect x="2.8" y="9" width="18.4" height="6.5" rx="1.2"/><path d="M7 9v2.6M11 9v2.6M15 9v2.6"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
    crown: '<path d="m3.5 8 4.2 3.4L12 5l4.3 6.4L20.5 8l-1.6 9.5H5.1L3.5 8Z"/><path d="M5.5 20.5h13"/>',
    gem: '<path d="m7 4h10l3.5 5L12 20 3.5 9 7 4Z"/><path d="M3.5 9h17M12 20 8.5 9l2-5M12 20l3.5-11-2-5"/>',
    sprout: '<path d="M12 21v-8"/><path d="M12 13c0-3.5-2.6-5.5-6.5-5.5 0 4 2.3 6.2 6.5 5.5ZM12 11c0-3.5 2.6-5.5 6.5-5.5 0 4-2.3 6.2-6.5 5.5Z"/>',
    medal: '<circle cx="12" cy="9.5" r="5.5"/><path d="m12 6.6.95 1.9 2.1.3-1.5 1.5.35 2.1L12 11.4l-1.9 1-.35-2.1-1.5-1.5 2.1-.3L12 6.6Z"/><path d="m8.8 14.3-1.6 6.2 4.8-2.6 4.8 2.6-1.6-6.2"/>',
    chart: '<path d="M4 4v15a1 1 0 0 0 1 1h15"/><path d="M8.5 16v-4M12.5 16V8.5M16.5 16v-6.5"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15L6 16Z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>',
    bulb: '<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 1 3.5 10.9c-.7.5-1 1.2-1 2.1h-5c0-.9-.3-1.6-1-2.1A6 6 0 0 1 12 3Z"/>',
    flag: '<path d="M5.5 21.5v-17"/><path d="M5.5 4.5c3.5-1.8 6.5 1.6 10.5.2v8c-4 1.4-7-2-10.5-.2"/>',
    bookmark: '<path d="M7 3.5h10v17l-5-3.6-5 3.6v-17Z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    inbox: '<path d="M3.5 13.5 6 4.5h12l2.5 9V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19v-5.5Z"/><path d="M3.5 13.5H9l1.2 2h3.6l1.2-2h5.5"/>',
    layers: '<path d="m12 3.5 9 4.7-9 4.7-9-4.7 9-4.7Z"/><path d="m3.5 12.7 8.5 4.4 8.5-4.4M3.5 17l8.5 4.4 8.5-4.4"/>',
    note: '<path d="M6 3.5h9L19 7.5v13H6v-17Z"/><path d="M14.5 3.5v4.5H19M9 12h6M9 15.5h6"/>',
    history: '<path d="M3.5 12a8.5 8.5 0 1 1 2.5 6"/><path d="M3.5 12H8M3.5 12l2.2-4"/><path d="M12 8v4.4l3 1.8"/>',
    alert: '<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4"/><circle cx="12" cy="17" r="0.7" fill="currentColor" stroke="none"/>',
    skip: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12h6M11.5 8.8 14.7 12l-3.2 3.2"/>',
    rocket: '<path d="M12 15c5-3.5 6.5-8.5 6.5-12.5C14.5 3 9.5 4.5 6 9.5L4 14l4.5-2C9.5 13.5 10.5 14.5 12 15Z"/><path d="m6 12-2.5 6L9.5 15.5"/><circle cx="14" cy="8" r="1.8"/>',
    question: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4A2.5 2.5 0 1 1 12 12.4V14"/><circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none"/>',
    scissors: '<circle cx="6" cy="7" r="2.6"/><circle cx="6" cy="17" r="2.6"/><path d="M8.2 8.8 20 19M8.2 15.2 20 5"/>'
  };
  function ic(name) {
    return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || ICONS.book) + '</svg>';
  }
  const LEVELS = [
    { xp: 0, title: 'Beginner', icon: 'sprout' },
    { xp: 300, title: 'Quiz Explorer', icon: 'compass' },
    { xp: 800, title: 'Rising Star', icon: 'star' },
    { xp: 1500, title: 'Quiz Star', icon: 'star' },
    { xp: 2500, title: 'Quiz Champion', icon: 'trophy' },
    { xp: 4000, title: 'Quiz Master', icon: 'crown' },
    { xp: 6000, title: 'Legend', icon: 'gem' }
  ];
  function levelFor(xp) {
    let idx = 0;
    LEVELS.forEach((l, i) => { if (xp >= l.xp) idx = i; });
    const cur = LEVELS[idx], next = LEVELS[idx + 1] || null;
    const pct = next ? clamp(Math.round(((xp - cur.xp) / (next.xp - cur.xp)) * 100), 0, 100) : 100;
    return { level: idx + 1, title: cur.title, icon: cur.icon, next, pct, toNext: next ? next.xp - xp : 0 };
  }

  /* --- daily challenge (date-seeded, same 10 questions for everyone) --- */
  function seededRandom(seedStr) {
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
    let a = h >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function seededShuffle(arr, rand) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const tmp = a[i]; a[i] = a[j]; a[j] = tmp; }
    return a;
  }
  let dailyBankPromise = null;
  function loadDailyBank() {
    if (window.QUIZ_DAILY_BANK) return Promise.resolve(window.QUIZ_DAILY_BANK);
    if (!dailyBankPromise) {
      dailyBankPromise = new Promise((resolve, reject) => {
        const sc = document.createElement('script');
        sc.src = 'js/daily-bank.js';
        sc.onload = () => window.QUIZ_DAILY_BANK ? resolve(window.QUIZ_DAILY_BANK) : reject(new Error('Daily bank missing'));
        sc.onerror = () => reject(new Error('Could not load Daily Challenge'));
        document.head.appendChild(sc);
      });
    }
    return dailyBankPromise;
  }
  function dailyQuestions(bank, dateKey) {
    const rand = seededRandom('quizapp-daily-' + dateKey);
    const cats = ['cs', 'math', 'science', 'history'];
    const byCat = {};
    cats.forEach(c => { byCat[c] = seededShuffle(bank.filter(r => r[1] === c), rand); });
    // 3/3/2/2 split, the two "extra" categories rotate deterministically by date
    const order = seededShuffle(cats, rand);
    const counts = {}; order.forEach((c, i) => { counts[c] = i < 2 ? 3 : 2; });
    let picked = [];
    cats.forEach(c => { picked = picked.concat(byCat[c].slice(0, counts[c])); });
    picked = seededShuffle(picked, rand).slice(0, 10);
    return picked.map(r => ({
      id: r[0], categoryId: r[1], chapterId: r[2], difficulty: r[3], question: r[4],
      options: seededShuffle(r[5], rand)
    }));
  }
  async function startDailyChallenge() {
    const key = todayKey();
    stopTimer(); stopAutoAdvance();
    const retryBtn = $('#btnRetryResult'); if (retryBtn) retryBtn.remove();
    navigate('quiz');
    $('#quizTitle').textContent = 'Daily Challenge';
    $('#quizQuestion').innerHTML = '<span class="spinner"></span> Loading the Daily Challenge…';
    $('#quizOptions').innerHTML = skeletonCards(2);
    $('#quizFeedback').hidden = true;
    $('#quizNavigator').innerHTML = '';
    try {
      const bank = await loadDailyBank();
      const questions = dailyQuestions(bank, key);
      state.currentQuiz = {
        meta: { quizId: 'daily-' + key, title: 'Daily Challenge — ' + key, subjectId: 'general-knowledge', subjectName: 'Daily Challenge', icon: 'star', daily: true, dateKey: key },
        source: { type: 'daily' }, questions, index: 0, finished: false,
        answers: questions.map(() => ({ selectedIndex: null, selectedOptionText: null, locked: false, correct: null, correctOptionText: null, explanation: null, timedOut: false, eliminated: [], hintShown: false, secondsLeftAtLock: 0 })),
        lifelines: { fifty: false, hint: false },
        startedAt: Date.now(), secondsLeft: QUESTION_SECONDS
      };
      sfx.lifeline();
      renderQuestion();
    } catch (err) {
      $('#quizQuestion').textContent = 'Could not load the Daily Challenge.';
      $('#quizOptions').innerHTML = emptyState('alert', 'Could not load challenge', err.message,
        '<button class="btn btn-primary" id="btnDailyErrBack">Back to Dashboard</button>');
      const b = $('#btnDailyErrBack'); if (b) b.onclick = () => { state.currentQuiz = null; navigate('dashboard'); };
    }
  }


  const SUBJECTS = [
    { id:'mathematics', name:'Mathematics', icon:'ruler', color:'#4965F5', categoryId:'math', desc:'Algebra, calculus, geometry and problem solving.' },
    { id:'science', name:'Science', icon:'flask', color:'#19C997', categoryId:'science', desc:'Physics, chemistry, biology and the natural world.' },
    { id:'computer-science', name:'Computer Science', icon:'code', color:'#7856DC', categoryId:'cs', desc:'Programming, algorithms, databases and the web.' },
    { id:'english', name:'English', icon:'book', color:'#FFB547', categoryId:'history', chapterId:'hist-lit', topic:'english literature', desc:'English literature, authors and famous books.' },
    { id:'general-knowledge', name:'General Knowledge', icon:'globe', color:'#F05252', categoryId:null, desc:'A mix of everything — Pakistan, the world and more.' },
    { id:'physics', name:'Physics', icon:'atom', color:'#4965F5', categoryId:'science', chapterId:'sci-phy', desc:'Motion, forces, energy and light.' },
    { id:'chemistry', name:'Chemistry', icon:'flask', color:'#19C997', categoryId:'science', chapterId:'sci-chem', desc:'Elements, compounds and the periodic table.' },
    { id:'biology', name:'Biology', icon:'dna', color:'#2FBF71', categoryId:'science', chapterId:'sci-bio', desc:'Cells, plants, animals and the human body.' },
    { id:'history', name:'History', icon:'scroll', color:'#B7791F', categoryId:'history', desc:'Ancient civilizations to the modern world.' },
    { id:'geography', name:'Geography', icon:'map', color:'#0EA5A5', categoryId:'history', topic:'geography', desc:'Countries, capitals, rivers and mountains.' }
  ];
  const subjectById = id => SUBJECTS.find(s => s.id === id);
  const categoryById = id => state.categories.find(c => c.id === id);
  function subjectQuestionCount(sub) {
    const cat = sub.categoryId ? categoryById(sub.categoryId) : null;
    if (!cat) return state.categories.reduce((a, c) => a + (c.questionCount || 0), 0);
    if (sub.chapterId) return Math.max(10, Math.round((cat.questionCount || 0) / Math.max(1, (cat.chapters || []).length)));
    return cat.questionCount || 0;
  }

  const ratingFor = id => (4.2 + (hashCode(id) % 9) / 10).toFixed(1);
  function buildCatalog() {
    const items = [];
    SUBJECTS.forEach(sub => {
      const mk = (suffix, title, difficulty, desc) => items.push({
        id: 'sub-' + sub.id + suffix, title, subjectId: sub.id, subjectName: sub.name,
        icon: sub.icon, color: sub.color, difficulty, questions: 10, durationMin: 6,
        rating: ratingFor('sub-' + sub.id + suffix), desc,
        source: sub.topic ? { type:'topic', topic:sub.topic, difficulty }
          : { type:'bank', categoryId:sub.categoryId, chapterId:sub.chapterId || null, difficulty }
      });
      mk('', sub.name + ' Challenge', 'mixed', 'Ten questions from ' + sub.name + '. You get 35 seconds for every question.');
      ['easy','medium','hard'].forEach(d => mk('-' + d, sub.name + ' — ' + d[0].toUpperCase() + d.slice(1), d,
        d[0].toUpperCase() + d.slice(1) + ' level questions from ' + sub.name + '.'));
    });
    state.categories.forEach(cat => (cat.chapters || []).forEach(ch => {
      const sub = SUBJECTS.find(s => s.categoryId === cat.id && s.chapterId === ch.id) ||
                  SUBJECTS.find(s => s.categoryId === cat.id && !s.chapterId) || SUBJECTS[0];
      items.push({ id:'ch-' + ch.id, title:ch.name, subjectId:sub.id, subjectName:sub.name,
        icon:cat.icon || sub.icon, color:sub.color, difficulty:'mixed', questions:10, durationMin:6,
        rating:ratingFor('ch-' + ch.id), desc:'Chapter quiz: ' + ch.name + ' (' + cat.name + ').',
        source:{ type:'bank', categoryId:cat.id, chapterId:ch.id, difficulty:'mixed' } });
    }));
    [['1-5','easy','Classes 1–5'],['6-8','medium','Classes 6–8'],['9-10','hard','Classes 9–10']].forEach(([band, d, label]) => {
      items.push({ id:'quick-' + band, title:'Quick Play — ' + label, subjectId:'general-knowledge',
        subjectName:'General Knowledge', icon:'bolt', color:'#FFB547', difficulty:d, questions:10, durationMin:6,
        rating:ratingFor('quick-' + band), desc:'One-tap mixed quiz for ' + label + '. All subjects, ten questions.',
        source:{ type:'bank', categoryId:null, chapterId:null, difficulty:d } });
    });
    state.catalog = items;
  }
  const quizById = id => state.catalog.find(q => q.id === id);

  function toast(message, kind) {
    const wrap = $('#toastWrap'); if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || ''); el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => el.classList.add('show'), 10);
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 3600);
  }
  function openModal(html) {
    const o = $('#modalOverlay'), c = $('#modalCard');
    c.innerHTML = html; o.hidden = false;
    const first = c.querySelector('button'); if (first) first.focus();
  }
  function closeModal() { $('#modalOverlay').hidden = true; $('#modalCard').innerHTML = ''; }
  function confirmDialog(title, body, confirmLabel) {
    return new Promise(resolve => {
      openModal('<h3>' + esc(title) + '</h3><p class="muted">' + esc(body) + '</p>' +
        '<div class="modal-actions"><button class="btn btn-ghost" id="modalCancel">Cancel</button>' +
        '<button class="btn btn-primary" id="modalOk">' + esc(confirmLabel || 'Confirm') + '</button></div>');
      $('#modalCancel').onclick = () => { closeModal(); resolve(false); };
      $('#modalOk').onclick = () => { closeModal(); resolve(true); };
    });
  }

  const PAGE_TITLES = {
    dashboard:['dashboard','Keep your streak alive — one quiz a day.'], explore:['explore','Find a quiz you will love.'],
    subjects:['subjects','Ten subjects, one question bank.'], 'subject-detail':['subject',''], 'quiz-details':['details',''],
    quiz:['quiz','35 seconds per question. You can do it!'], results:['results',''], review:['review','Learn from every answer.'],
    learning:['learning','Flashcards, notes and saved questions.'], history:['history','Every quiz you have attempted.'],
    leaderboard:['leaderboard','See how you rank this week.'], achievements:['achievements','Badges you have earned.'],
    analytics:['analytics','Your learning, in charts.'], profile:['profile',''],
    games:['games','Six short games for a sharp, focused mind.'], settings:['settings','Make the app yours.'], help:['help','Answers to common questions.']
  };
  let currentView = 'dashboard';
  function navigate(view) {
    if (state.currentQuiz && view !== 'quiz' && !state.currentQuiz.finished) {
      confirmDialog('Leave this quiz?', 'Your answers in this quiz will be lost.', 'Leave quiz').then(ok => {
        if (ok) { stopTimer(); stopAutoAdvance(); state.currentQuiz = null; navigate(view); }
      });
      return;
    }
    if (view !== 'games') stopGames();
    currentView = view;
    $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
    $$('.nav-item, .bottom-nav-item').forEach(b => b.classList.toggle('active', b.dataset.nav === view));
    const meta = PAGE_TITLES[view] || [view, ''];
    $('#pageTitle').textContent = t(meta[0]);
    $('#pageSubtitle').textContent = meta[1] || '';
    document.body.classList.remove('sidebar-open');
    $('#notifPanel').hidden = true; $('#notifPanel').classList.remove('open'); $('#profileDropdown').hidden = true; $('#profileDropdown').classList.remove('open');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const renderers = { dashboard:renderDashboard, explore:renderExplore, subjects:renderSubjects,
      learning:renderLearning, history:renderHistory, leaderboard:renderLeaderboard,
      achievements:renderAchievements, analytics:renderAnalytics, profile:renderProfile, settings:renderSettings, games:renderGames };
    if (renderers[view]) renderers[view]();
    updateChrome();
  }
  function updateChrome() {
    const name = state.profile && state.profile.name ? state.profile.name : 'Guest';
    $('#topName').textContent = name;
    $('#topAvatar').textContent = name.trim().charAt(0).toUpperCase() || 'G';
    $('#sideStreak').innerHTML = '<span class="flame">' + ic('flame') + '</span> <strong>' + state.streak + '</strong> day streak';
    const lv = levelFor(state.xp);
    $('#sideXp').innerHTML = ic(lv.icon) + ' <strong>Level ' + lv.level + '</strong> ' + esc(lv.title) + ' · ' + state.xp.toLocaleString() + ' XP';
    const unread = (state.notifications || []).filter(n => !n.read).length;
    const badge = $('#notifBadge');
    badge.hidden = unread === 0;
    badge.textContent = unread > 9 ? '9+' : String(unread);
  }

  function stats() {
    const h = state.history;
    return {
      avg: h.length ? Math.round(h.reduce((a, x) => a + x.percentage, 0) / h.length) : 0,
      accuracy: state.questionsTotal ? Math.round((state.correctTotal / state.questionsTotal) * 100) : 0,
      completed: state.taken
    };
  }
  function subjectProgress(subjectId) {
    const a = state.history.filter(x => x.subjectId === subjectId);
    return a.length ? clamp(Math.round(a.reduce((s, x) => s + x.percentage, 0) / a.length), 0, 100) : 0;
  }
  function last7Days() {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const items = state.history.filter(x => (x.date || '').slice(0, 10) === key);
      days.push({ label: d.toLocaleDateString(undefined, { weekday:'short' }), quizzes: items.length,
        avg: items.length ? Math.round(items.reduce((a, x) => a + x.percentage, 0) / items.length) : 0 });
    }
    return days;
  }

  /* ---------------- charts (canvas, no dependencies) ---------------- */
  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#4965F5'; }
  function drawBarChart(canvas, labels, values, color) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 520, h = 190;
    canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    const max = Math.max(1, ...values);
    const pad = 26, bw = (w - pad * 2) / values.length;
    ctx.font = '11px Plus Jakarta Sans, sans-serif'; ctx.textAlign = 'center';
    values.forEach((v, i) => {
      const bh = Math.max(3, ((h - 52) * v) / max);
      const x = pad + i * bw + bw * 0.22, y = h - 26 - bh;
      ctx.fillStyle = color; ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, bw * 0.56, bh, 6); else ctx.rect(x, y, bw * 0.56, bh);
      ctx.fill();
      ctx.fillStyle = cssVar('--text-2'); ctx.fillText(labels[i], pad + i * bw + bw / 2, h - 8);
      if (v > 0) ctx.fillText(String(v), pad + i * bw + bw / 2, y - 6);
    });
  }
  function drawLineChart(canvas, labels, values, color) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 520, h = 190;
    canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    const pad = 30, max = 100;
    const px = i => pad + (i * (w - pad * 2)) / Math.max(1, values.length - 1);
    const py = v => h - 28 - ((h - 56) * clamp(v, 0, max)) / max;
    ctx.strokeStyle = 'rgba(123,132,153,.25)'; ctx.lineWidth = 1;
    [0, 50, 100].forEach(g => { ctx.beginPath(); ctx.moveTo(pad, py(g)); ctx.lineTo(w - pad, py(g)); ctx.stroke(); });
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.beginPath();
    values.forEach((v, i) => i === 0 ? ctx.moveTo(px(i), py(v)) : ctx.lineTo(px(i), py(v)));
    ctx.stroke();
    ctx.font = '11px Plus Jakarta Sans, sans-serif'; ctx.textAlign = 'center';
    values.forEach((v, i) => {
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px(i), py(v), 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cssVar('--text-2'); ctx.fillText(labels[i], px(i), h - 8);
    });
  }

  /* ---------------- shared card builders ---------------- */
  const diffBadge = d => '<span class="badge badge-' + esc(d) + '">' + esc(t(d)) + '</span>';
  function quizCard(q) {
    return '<article class="card quiz-card card-hover">' +
      '<div class="quiz-card-top"><span class="subject-tile" style="background:' + q.color + '1f;color:' + q.color + '">' + ic(q.icon) + '</span>' +
      diffBadge(q.difficulty) + '</div>' +
      '<h3>' + esc(q.title) + '</h3><p class="muted quiz-card-desc">' + esc(q.desc) + '</p>' +
      '<div class="quiz-meta"><span>' + q.questions + ' ' + t('questions') + '</span><span>' + q.durationMin + ' ' + t('minutes') + '</span><span>' + q.rating + '</span></div>' +
      '<div class="quiz-card-actions"><button class="btn btn-secondary btn-sm" data-quiz-details="' + q.id + '">Details</button>' +
      '<button class="btn btn-primary btn-sm" data-quiz-start="' + q.id + '">' + t('start_quiz') + '</button></div></article>';
  }
  function emptyState(icon, title, body, btnHtml) {
    return '<div class="empty-state"><div class="empty-icon">' + ic(icon) + '</div><h3>' + esc(title) + '</h3><p class="muted">' + esc(body) + '</p>' + (btnHtml || '') + '</div>';
  }
  function skeletonCards(n) {
    return Array.from({ length: n || 6 }, () => '<div class="card skeleton-card"><div class="skeleton" style="height:44px;width:44px;border-radius:14px"></div><div class="skeleton" style="height:18px;margin-top:14px"></div><div class="skeleton" style="height:14px;margin-top:8px;width:70%"></div><div class="skeleton" style="height:36px;margin-top:16px"></div></div>').join('');
  }
  function bindQuizCardButtons(root) {
    $$('[data-quiz-start]', root).forEach(b => b.onclick = () => startQuizById(b.dataset.quizStart));
    $$('[data-quiz-details]', root).forEach(b => b.onclick = () => showQuizDetails(b.dataset.quizDetails));
  }
  function topicCardHtml() {
    return '<div class="card featured-card topic-card"><h3>Quiz on Any Topic</h3>' +
      '<p>Type any topic — Pakistan, fractions, animals, photosynthesis…</p>' +
      '<div class="topic-row"><input class="input topic-input" type="text" placeholder="e.g. Pakistan" aria-label="Quiz topic">' +
      '<div class="segmented topic-diff" role="group" aria-label="Difficulty">' +
      ['mixed','easy','medium','hard'].map(d => '<button type="button" data-diff="' + d + '"' + (d === 'mixed' ? ' class="active"' : '') + '>' + (d === 'mixed' ? 'Mixed' : t(d)) + '</button>').join('') +
      '</div><button class="btn btn-accent topic-go" type="button">Make My Quiz</button></div></div>';
  }
  function renderTopicSlots() {
    $$('.topic-slot').forEach(slot => {
      slot.innerHTML = topicCardHtml();
      let diff = 'mixed';
      $$('.topic-diff button', slot).forEach(b => b.onclick = () => {
        diff = b.dataset.diff;
        $$('.topic-diff button', slot).forEach(x => x.classList.toggle('active', x === b));
      });
      const go = () => {
        const topic = $('.topic-input', slot).value.trim();
        if (!topic) { toast('Type a topic first, e.g. Pakistan', 'error'); $('.topic-input', slot).focus(); return; }
        startTopicQuiz(topic, diff);
      };
      $('.topic-go', slot).onclick = go;
      $('.topic-input', slot).addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    });
  }

  /* ---------------- dashboard: daily challenge + level ---------------- */
  function renderDailyCard() {
    const el = $('#dashDaily'); if (!el) return;
    const key = todayKey();
    const done = state.daily.completions && state.daily.completions[key];
    const dateLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    el.innerHTML = '<div class="card daily-card">' +
      '<div class="daily-main"><div class="daily-badge">DAILY CHALLENGE</div>' +
      '<h3>Daily Challenge</h3>' +
      '<p class="muted">' + esc(dateLabel) + ' · 10 questions, the same for everyone · +100 bonus XP on first completion</p>' +
      '<div class="daily-meta"><span class="daily-streak"><span class="flame">' + ic('flame') + '</span> ' + (state.daily.streak || 0) + ' day daily streak</span>' +
      (done ? '<span class="badge badge-easy">Completed today — ' + done.percentage + '% (' + done.score + '/' + done.total + ')</span>' : '<span class="badge badge-medium">Not done yet today</span>') +
      '</div></div>' +
      '<button type="button" class="btn ' + (done ? 'btn-secondary' : 'btn-accent') + ' btn-lg daily-btn" id="btnDailyChallenge">' +
      (done ? 'Play Again (Practice)' : 'Start the Challenge') + '</button></div>';
    const b = $('#btnDailyChallenge');
    if (b) b.onclick = () => startDailyChallenge();
  }
  function renderLevelCard() {
    const el = $('#dashLevel'); if (!el) return;
    const lv = levelFor(state.xp);
    el.innerHTML = '<div class="card level-card">' +
      '<div class="level-head"><span class="level-icon">' + ic(lv.icon) + '</span><div>' +
      '<strong>Level ' + lv.level + ' — ' + esc(lv.title) + '</strong>' +
      '<small class="muted">' + state.xp.toLocaleString() + ' XP' +
      (lv.next ? ' · ' + lv.toNext.toLocaleString() + ' XP to the next level (' + esc(lv.next.title) + ')' : ' · highest level!') +
      '</small></div><span class="level-flame"><span class="flame">' + ic('flame') + '</span> ' + state.streak + '</span></div>' +
      '<div class="progress level-progress"><div class="progress-fill" id="levelBarFill" style="width:0%"></div></div></div>';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const fill = $('#levelBarFill'); if (fill) fill.style.width = lv.pct + '%';
    }));
  }

  /* ---------------- dashboard ---------------- */
  function renderDashboard() {
    const name = state.profile && state.profile.name ? state.profile.name : 'Student';
    const s = stats();
    $('#dashWelcome').innerHTML = '<div class="card featured-card welcome-card"><div class="welcome-main"><h2>Welcome, ' + esc(name) + '</h2>' +
      '<p>' + (state.taken ? 'You have completed ' + state.taken + ' quizzes. Keep the streak going!' : 'Ready for your first quiz? Pick a subject or type any topic below.') + '</p>' +
      mascotHtml('idle', mascotLine('daily', hashCode(todayKey()))) + '</div>' +
      '<div class="welcome-xp"><span>' + state.xp.toLocaleString() + '</span><small>Total XP</small></div></div>';
    renderDailyCard();
    renderLevelCard();
    renderGamesCard();
    renderTopicSlots();
    $('#dashStats').innerHTML = [
      ['<span class="flame">' + ic('flame') + '</span>', state.streak, 'Day streak'], [ic('check'), s.completed, 'Quizzes completed'],
      [ic('target'), s.avg + '%', 'Average score'], [ic('target'), s.accuracy + '%', 'Overall accuracy']
    ].map(([icon, val, label]) => '<div class="card stat-card"><span class="stat-icon">' + icon + '</span><div><strong>' + val + '</strong><small>' + label + '</small></div></div>').join('');

    const preferred = (state.profile && state.profile.subjects && state.profile.subjects.length)
      ? state.catalog.filter(q => state.profile.subjects.includes(q.subjectId) && q.difficulty === 'mixed')
      : [];
    const recommended = (preferred.length ? preferred : state.catalog.filter(q => q.id.startsWith('sub-') && q.difficulty === 'mixed')).slice(0, 3);
    $('#dashRecommended').innerHTML = '<div class="quiz-grid">' + recommended.map(quizCard).join('') + '</div>';
    bindQuizCardButtons($('#dashRecommended'));

    const last = state.history[0];
    $('#dashContinue').innerHTML = last
      ? '<div class="card continue-card"><div><h3>' + esc(last.title) + '</h3><p class="muted">Last score ' + last.percentage + '% · ' + new Date(last.date).toLocaleDateString() + '</p>' +
        '<div class="progress"><div class="progress-fill" style="width:' + last.percentage + '%"></div></div></div>' +
        '<button class="btn btn-primary" id="btnContinue">Play Again</button></div>'
      : emptyState('rocket', 'Start Learning', 'Your continue-learning card will appear after your first quiz.',
          '<button class="btn btn-primary" data-nav-go="explore">Explore Quizzes</button>');
    const bc = $('#btnContinue');
    if (bc) bc.onclick = () => last.quizId && quizById(last.quizId) ? startQuizById(last.quizId) : navigate('explore');
    $$('[data-nav-go]').forEach(b => b.onclick = () => navigate(b.dataset.navGo));

    const days = last7Days();
    requestAnimationFrame(() => drawBarChart($('#dashWeeklyChart'), days.map(d => d.label), days.map(d => d.quizzes), cssVar('--primary') || '#4965F5'));

    const unlocked = ACHIEVEMENTS.filter(a => state.unlocked.includes(a.id)).slice(0, 4);
    $('#dashAchievements').innerHTML = unlocked.length
      ? unlocked.map(a => '<div class="mini-achievement"><span>' + ic(a.icon) + '</span><div><strong>' + esc(a.name) + '</strong><small>' + esc(a.desc) + '</small></div></div>').join('') +
        '<button class="btn btn-ghost btn-sm" data-nav-go="achievements">View All</button>'
      : '<p class="muted">No badges yet — finish a quiz to earn your first one.</p><button class="btn btn-ghost btn-sm" data-nav-go="achievements">See badges</button>';
    $$('#dashAchievements [data-nav-go]').forEach(b => b.onclick = () => navigate(b.dataset.navGo));

    $('#dashRecent').innerHTML = state.history.length
      ? '<div class="card">' + state.history.slice(0, 5).map(historyRow).join('') + '</div>'
      : emptyState('history', 'No quizzes yet', 'Your recent quizzes will show up here.');
  }
  function historyRow(x) {
    return '<div class="history-item"><span class="subject-tile">' + ic(x.icon) + '</span><div class="history-main"><strong>' + esc(x.title) + '</strong>' +
      '<small>' + esc(x.subjectName || '') + ' · ' + new Date(x.date).toLocaleString() + '</small></div>' +
      '<span class="badge ' + (x.percentage >= 60 ? 'badge-easy' : 'badge-hard') + '">' + x.percentage + '%</span></div>';
  }

  /* ---------------- explore ---------------- */
  function renderExplore() {
    renderTopicSlots();
    const sel = $('#exploreSubjectFilter');
    if (sel && sel.options.length <= 1) {
      SUBJECTS.forEach(s => { const o = document.createElement('option'); o.value = s.id; o.textContent = s.name; sel.appendChild(o); });
    }
    const grid = $('#exploreGrid');
    const q = state.explore.query.trim().toLowerCase();
    let items = state.catalog.filter(item =>
      (state.explore.subject === 'all' || item.subjectId === state.explore.subject) &&
      (state.explore.difficulty === 'mixed' || item.difficulty === state.explore.difficulty) &&
      (!q || (item.title + ' ' + item.subjectName + ' ' + item.desc).toLowerCase().includes(q)));
    grid.className = 'quiz-grid' + (state.explore.listView ? ' list-view' : '');
    grid.innerHTML = items.length ? items.map(quizCard).join('')
      : emptyState('search', 'No quizzes found', 'Try a different search or filter — or make a quiz on any topic above.');
    bindQuizCardButtons(grid);
  }

  /* ---------------- subjects ---------------- */
  function renderSubjects() {
    $('#subjectsGrid').innerHTML = SUBJECTS.map(sub => {
      const p = subjectProgress(sub.id);
      return '<article class="card subject-card card-hover"><span class="subject-tile big" style="background:' + sub.color + '1f;color:' + sub.color + '">' + ic(sub.icon) + '</span>' +
        '<h3>' + esc(sub.name) + '</h3><p class="muted">' + esc(sub.desc) + '</p>' +
        '<div class="progress"><div class="progress-fill" style="width:' + p + '%"></div></div>' +
        '<small class="muted">' + subjectQuestionCount(sub) + ' questions in the bank · ' + p + '% average</small>' +
        '<button class="btn btn-secondary btn-sm" data-subject-open="' + sub.id + '">Open Subject</button></article>';
    }).join('');
    $$('[data-subject-open]').forEach(b => b.onclick = () => showSubject(b.dataset.subjectOpen));
  }
  function showSubject(subjectId) {
    const sub = subjectById(subjectId); if (!sub) return;
    const cat = sub.categoryId ? categoryById(sub.categoryId) : null;
    const quizzes = state.catalog.filter(q => q.subjectId === subjectId);
    const attempts = state.history.filter(x => x.subjectId === subjectId);
    const chapters = cat && !sub.chapterId ? (cat.chapters || []) : [];
    $('#subjectDetail').innerHTML =
      '<button class="btn btn-ghost btn-sm" id="btnBackSubjects">← All subjects</button>' +
      '<div class="card featured-card subject-hero"><span class="subject-tile big">' + sub.icon + '</span><div><h2>' + esc(sub.name) + '</h2><p>' + esc(sub.desc) + '</p>' +
      '<small>' + subjectQuestionCount(sub) + ' questions · ' + attempts.length + ' attempts · ' + subjectProgress(subjectId) + '% average score</small></div></div>' +
      (chapters.length ? '<h3 class="section-title">Topics</h3><div class="chip-row">' + chapters.map(ch =>
        '<button class="chip" data-quiz-start="ch-' + ch.id + '">' + esc(ch.name) + '</button>').join('') + '</div>' : '') +
      '<h3 class="section-title">Quizzes</h3><div class="quiz-grid">' + quizzes.map(quizCard).join('') + '</div>' +
      '<h3 class="section-title">Recommended path</h3><div class="card"><ol class="path-list"><li>Start with the Easy quiz to warm up.</li><li>Try the ' + esc(sub.name) + 'Challenge (mixed).</li><li>Finish with Hard, then review your answers.</li></ol></div>';
    navigate('subject-detail');
    $('#btnBackSubjects').onclick = () => navigate('subjects');
    bindQuizCardButtons($('#subjectDetail'));
    $$('#subjectDetail [data-quiz-start]').forEach(b => b.onclick = () => startQuizById(b.dataset.quizStart));
  }

  /* ---------------- quiz details ---------------- */
  function showQuizDetails(quizId) {
    const q = quizById(quizId); if (!q) return;
    $('#quizDetails').innerHTML =
      '<button class="btn btn-ghost btn-sm" id="btnBackExplore">← Back</button>' +
      '<div class="card quiz-details-card"><span class="subject-tile big" style="background:' + q.color + '1f;color:' + q.color + '">' + ic(q.icon) + '</span>' +
      '<h2>' + esc(q.title) + '</h2><p class="muted">' + esc(q.desc) + '</p>' +
      '<div class="details-grid">' +
      '<div><small>Subject</small><strong>' + esc(q.subjectName) + '</strong></div>' +
      '<div><small>Difficulty</small><strong>' + esc(t(q.difficulty)) + '</strong></div>' +
      '<div><small>Questions</small><strong>' + q.questions + '</strong></div>' +
      '<div><small>Time per question</small><strong>35 seconds</strong></div>' +
      '<div><small>Estimated duration</small><strong>~' + q.durationMin + ' minutes</strong></div>' +
      '<div><small>Passing score</small><strong>60%</strong></div>' +
      '<div><small>Attempts</small><strong>Unlimited</strong></div>' +
      '<div><small>Rating</small><strong> ' + q.rating + '</strong></div></div>' +
      '<h3>Instructions</h3><ul class="instructions"><li>Every quiz has 10 questions.</li><li>You get 35 seconds for each question — the timer moves you on when it ends.</li>' +
      '<li>Tap an answer to check it instantly — the next question appears by itself.</li><li>Your result shows automatically after the last question.</li><li>Save any question with the Save button to revise it later.</li></ul>' +
      '<button class="btn btn-primary btn-lg" id="btnStartFromDetails">' + t('start_quiz') + '</button></div>';
    navigate('quiz-details');
    $('#btnBackExplore').onclick = () => navigate('explore');
    $('#btnStartFromDetails').onclick = () => startQuizById(quizId);
  }

  /* ---------------- quiz engine ---------------- */
  const QUESTION_SECONDS = 35;
  const FEEDBACK_MS = 1200; // green/red feedback stays this long, then auto-advance
  let timerId = null;
  let autoAdvanceId = null;
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }
  function stopAutoAdvance() { if (autoAdvanceId) { clearTimeout(autoAdvanceId); autoAdvanceId = null; } }

  async function fetchQuestionsFor(source) {
    if (source.type === 'topic') {
      const res = await QuizAPI.generateTopicQuiz(source.topic, source.difficulty || 'mixed', 10);
      if (!res.success) throw new Error(res.message || 'Could not make that quiz.');
      return res;
    }
    const params = { count: 10 };
    if (source.categoryId) params.categoryId = source.categoryId;
    if (source.chapterId) params.chapterId = source.chapterId;
    if (source.difficulty && source.difficulty !== 'mixed') params.difficulty = source.difficulty;
    const res = await QuizAPI.fetchQuiz(params);
    if (!res.success) throw new Error(res.message || 'Could not load questions.');
    return res;
  }

  async function startQuiz(meta, source) {
    stopTimer(); stopAutoAdvance();
    const retryBtn = $('#btnRetryResult'); if (retryBtn) retryBtn.remove();
    navigate('quiz');
    $('#quizTitle').textContent = meta.title;
    $('#quizQuestion').innerHTML = '<span class="spinner"></span> Loading questions…';
    $('#quizOptions').innerHTML = skeletonCards(2);
    $('#quizFeedback').hidden = true;
    $('#quizNavigator').innerHTML = '';
    try {
      const res = await fetchQuestionsFor(source);
      const questions = (res.questions || []).slice(0, 10);
      if (!questions.length) {
        $('#quizQuestion').textContent = 'No questions found for this quiz yet.';
        $('#quizOptions').innerHTML = emptyState('inbox', 'Nothing here yet', 'Try another subject or topic.',
          '<button class="btn btn-primary" id="btnEmptyBack">Explore Quizzes</button>');
        const b = $('#btnEmptyBack'); if (b) b.onclick = () => { state.currentQuiz = null; navigate('explore'); };
        return;
      }
      state.currentQuiz = {
        meta, source, questions, index: 0, finished: false,
        answers: questions.map(() => ({ selectedIndex: null, selectedOptionText: null, locked: false, correct: null, correctOptionText: null, explanation: null, timedOut: false, eliminated: [], hintShown: false, secondsLeftAtLock: 0 })),
        lifelines: { fifty: false, hint: false },
        startedAt: Date.now(), secondsLeft: QUESTION_SECONDS
      };
      if (res.matchedAs && String(res.matchedAs).startsWith('mixed')) toast('No exact topic match — here is a general quiz instead.');
      renderQuestion();
    } catch (err) {
      $('#quizQuestion').textContent = 'Something went wrong.';
      $('#quizOptions').innerHTML = emptyState('alert', 'Could not load quiz', err.message,
        '<button class="btn btn-primary" id="btnErrBack">Back to Explore</button>');
      const b = $('#btnErrBack'); if (b) b.onclick = () => { state.currentQuiz = null; navigate('explore'); };
    }
  }
  function startQuizById(quizId) {
    const q = quizById(quizId); if (!q) return;
    startQuiz({ quizId: q.id, title: q.title, subjectId: q.subjectId, subjectName: q.subjectName, icon: q.icon }, q.source);
  }
  function startTopicQuiz(topic, difficulty) {
    startQuiz({ quizId: null, title: 'Quiz: ' + topic, subjectId: 'general-knowledge', subjectName: 'Topic Quiz', icon: 'bolt' },
      { type: 'topic', topic, difficulty });
  }

  function renderQuestion() {
    const quiz = state.currentQuiz; if (!quiz) return;
    const i = quiz.index, q = quiz.questions[i], a = quiz.answers[i];
    $('#quizTitle').textContent = quiz.meta.title;
    $('#quizQNum').textContent = 'Question ' + (i + 1) + ' of ' + quiz.questions.length +
      ' · ' + (q.difficulty || 'medium');
    $('#quizQuestion').textContent = q.question;
    $('#quizProgressBar').style.width = ((i) / quiz.questions.length * 100) + '%';
    $('#quizSaveStatus').textContent = 'Auto-saved ';
    const mood = a.locked ? (a.timedOut ? 'sad' : a.correct ? 'happy' : 'sad') : 'idle';
    const lineKind = a.locked ? (a.timedOut ? 'timeout' : a.correct ? 'correct' : 'wrong') : 'idle';
    const mascotEl = $('#quizMascot');
    if (mascotEl) mascotEl.innerHTML = mascotHtml(mood, mascotLine(lineKind, i + (a.correct ? 1 : 0)));
    const fiftyBtn = $('#btnFifty'), hintBtn = $('#btnHint'), hintBox = $('#quizHint');
    if (fiftyBtn) {
      fiftyBtn.disabled = a.locked || quiz.lifelines.fifty;
      fiftyBtn.innerHTML = quiz.lifelines.fifty ? '50:50 <small>used</small>' : '50:50 <small>1 per quiz</small>';
      fiftyBtn.classList.toggle('lifeline-used', quiz.lifelines.fifty);
    }
    if (hintBtn) {
      hintBtn.disabled = a.locked || quiz.lifelines.hint;
      hintBtn.innerHTML = quiz.lifelines.hint ? 'Hint <small>used</small>' : 'Hint <small>1 per quiz</small>';
      hintBtn.classList.toggle('lifeline-used', quiz.lifelines.hint);
    }
    if (hintBox) {
      if (a.hintShown && a.hintText) { hintBox.hidden = false; hintBox.textContent = ' ' + a.hintText; }
      else hintBox.hidden = true;
    }
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    $('#quizOptions').innerHTML = q.options.map((opt, oi) => {
      let cls = 'option-card';
      const eliminated = (a.eliminated || []).includes(oi);
      if (eliminated) cls += ' eliminated';
      if (a.locked) {
        cls += ' disabled';
        if (opt === a.correctOptionText) cls += ' correct';
        else if (oi === a.selectedIndex) cls += ' wrong';
      } else if (oi === a.selectedIndex) cls += ' selected';
      return '<button type="button" class="' + cls + '" data-option="' + oi + '" ' + ((a.locked || eliminated) ? 'disabled' : '') + '>' +
        '<span class="option-letter">' + letters[oi] + '</span><span>' + esc(opt) + '</span>' +
        (eliminated ? '<span class="eliminated-tag">removed</span>' : '') + '</button>';
    }).join('');
    $$('#quizOptions .option-card').forEach(btn => btn.onclick = () => selectOption(parseInt(btn.dataset.option, 10)));
    const fb = $('#quizFeedback');
    if (a.locked) {
      fb.hidden = false;
      fb.className = 'feedback ' + (a.correct ? 'success' : 'error');
      fb.innerHTML = a.timedOut ? "Time's up! Correct answer: <strong>" + esc(a.correctOptionText || '') + '</strong>'
        : (a.correct ? 'Correct! ' : 'Not quite. Correct answer: <strong>' + esc(a.correctOptionText || '') + '</strong> ') +
          esc(a.explanation || '');
    } else fb.hidden = true;
    const saved = state.bookmarks.some(b => b.id === q.id);
    $('#btnBookmarkQ').textContent = saved ? 'Saved' : 'Save';
    renderNavigator();
    startTimer();
  }
  function renderNavigator() {
    // Status display only: the quiz moves forward by itself after each answer.
    const quiz = state.currentQuiz; if (!quiz) return;
    $('#quizNavigator').innerHTML = quiz.questions.map((q, i) => {
      const a = quiz.answers[i];
      let cls = 'navigator-btn';
      if (a.locked) cls += ' answered';
      if (i === quiz.index) cls += ' current';
      return '<span class="' + cls + '" aria-label="Question ' + (i + 1) + (a.locked ? ', answered' : '') + '">' + (i + 1) + '</span>';
    }).join('');
  }
  function startTimer() {
    stopTimer();
    const quiz = state.currentQuiz; if (!quiz) return;
    const a = quiz.answers[quiz.index];
    const el = $('#quizTimer');
    if (a.locked) { el.textContent = ' —'; el.classList.remove('low'); return; }
    quiz.secondsLeft = QUESTION_SECONDS;
    const tick = () => {
      el.textContent = ' ' + quiz.secondsLeft + 's';
      el.classList.toggle('low', quiz.secondsLeft <= 5);
    };
    tick();
    timerId = setInterval(() => {
      quiz.secondsLeft--;
      if (quiz.secondsLeft <= 0) { stopTimer(); onTimeout(); return; }
      tick();
    }, 1000);
  }
  async function lockAnswer(selectedIndex, timedOut) {
    const quiz = state.currentQuiz; if (!quiz || quiz.finished) return;
    const i = quiz.index, q = quiz.questions[i], a = quiz.answers[i];
    if (a.locked) return;
    a.selectedIndex = selectedIndex;
    a.selectedOptionText = selectedIndex == null ? null : q.options[selectedIndex];
    a.timedOut = !!timedOut;
    a.secondsLeftAtLock = Math.max(0, quiz.secondsLeft || 0);
    a.locked = true;
    stopTimer();
    // Lock the UI at once so a second tap cannot change the answer
    // while the correct/incorrect check is still loading.
    $$('#quizOptions .option-card').forEach(b => { b.disabled = true; });
    const fiftyBtn = $('#btnFifty'), hintBtn = $('#btnHint');
    if (fiftyBtn) fiftyBtn.disabled = true;
    if (hintBtn) hintBtn.disabled = true;
    try {
      const res = await QuizAPI.checkAnswer({ questionId: q.id, selectedOptionText: a.selectedOptionText });
      if (res.success) {
        a.correct = !!res.isCorrect && !timedOut;
        a.correctOptionText = res.correctOptionText;
        a.explanation = res.explanation;
      }
    } catch (e) { /* feedback is best-effort; submit still scores */ }
    if (state.currentQuiz !== quiz) return; // student left mid-check
    if (timedOut) sfx.timeout(); else if (a.correct) sfx.correct(); else sfx.wrong();
    renderQuestion();
    scheduleAutoAdvance(quiz, i);
  }
  function scheduleAutoAdvance(quiz, answeredIndex) {
    stopAutoAdvance();
    autoAdvanceId = setTimeout(() => {
      autoAdvanceId = null;
      if (state.currentQuiz !== quiz || quiz.finished || quiz.index !== answeredIndex) return;
      if (answeredIndex < quiz.questions.length - 1) {
        quiz.index = answeredIndex + 1;
        renderQuestion();
      } else {
        submitQuizFlow(); // last question done: result appears by itself
      }
    }, FEEDBACK_MS);
  }
  async function useFiftyFifty() {
    const quiz = state.currentQuiz; if (!quiz || quiz.lifelines.fifty) return;
    const q = quiz.questions[quiz.index], a = quiz.answers[quiz.index];
    if (a.locked) return;
    quiz.lifelines.fifty = true;
    try {
      // Server check reveals the correct text to the app only so two WRONG
      // options can be removed; the UI never shows which one is correct.
      const res = await QuizAPI.checkAnswer({ questionId: q.id, selectedOptionText: null });
      const correctText = res && res.success ? res.correctOptionText : null;
      const wrongIdx = q.options.map((opt, oi) => oi).filter(oi => q.options[oi] !== correctText);
      const shuffled = wrongIdx.slice();
      for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const tmp = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = tmp; }
      if (!a.locked) a.eliminated = shuffled.slice(0, Math.max(0, q.options.length - 2));
      sfx.lifeline();
      toast('50:50 — two wrong options removed!', 'success');
    } catch (e) {
      quiz.lifelines.fifty = false;
      toast('50:50 is not available right now — please try again.', 'error');
    }
    renderQuestion();
  }
  function useHint() {
    const quiz = state.currentQuiz; if (!quiz || quiz.lifelines.hint) return;
    const q = quiz.questions[quiz.index], a = quiz.answers[quiz.index];
    if (a.locked) return;
    quiz.lifelines.hint = true;
    a.hintShown = true;
    const cat = categoryById(q.categoryId);
    const chapter = cat && (cat.chapters || []).find(ch => ch.id === q.chapterId);
    const where = chapter ? chapter.name : (cat ? cat.name : 'General Knowledge');
    const diffTip = q.difficulty === 'hard'
      ? 'This is a hard question — compare each option with the question and remove the one that clearly does not fit first.'
      : q.difficulty === 'easy'
        ? 'This is an easy question — your first instinct is often right, so do not overthink it.'
        : 'Look for the key words in the question, remove two options, then choose between the remaining two.';
    a.hintText = 'This question is from "' + where + '". ' + diffTip;
    sfx.lifeline();
    renderQuestion();
  }
  function selectOption(oi) {
    const quiz = state.currentQuiz;
    if (!quiz || quiz.finished) return;
    const a = quiz.answers[quiz.index];
    if (a.locked || (a.eliminated || []).includes(oi)) return;
    lockAnswer(oi, false);
  }
  function onTimeout() {
    const quiz = state.currentQuiz; if (!quiz || quiz.finished) return;
    if (quiz.answers[quiz.index].locked) return;
    lockAnswer(null, true); // shows the correct answer, then auto-advances
  }
  async function submitQuizFlow() {
    // Called automatically after the last question — no Submit button,
    // no confirmation dialog. Only a failed request offers a retry.
    const quiz = state.currentQuiz; if (!quiz || quiz.finished || quiz.submitting) return;
    quiz.submitting = true;
    stopTimer(); stopAutoAdvance();
    const userAnswers = quiz.questions.map((q, i) => ({
      questionId: q.id,
      selectedIndex: quiz.answers[i].selectedIndex,
      selectedOptionText: quiz.answers[i].selectedOptionText,
      displayedOptions: q.options
    }));
    let res;
    try { res = await QuizAPI.submitQuiz({ userAnswers, negativeMarking: false }); }
    catch (e) { res = { success: false }; }
    if (!res.success) {
      quiz.submitting = false;
      toast('Could not load your result — check your connection and try again.', 'error');
      const actions = $('.quiz-actions');
      if (actions && !$('#btnRetryResult')) {
        const retry = document.createElement('button');
        retry.type = 'button'; retry.id = 'btnRetryResult';
        retry.className = 'btn btn-primary'; retry.textContent = 'Try Again';
        retry.onclick = () => { retry.disabled = true; submitQuizFlow(); };
        actions.appendChild(retry);
      }
      return;
    }
    quiz.finished = true;
    const timeTaken = Math.round((Date.now() - quiz.startedAt) / 1000);
    finishQuiz(quiz, res, timeTaken);
  }
  function updateStreak() {
    const today = new Date(); const key = today.toISOString().slice(0, 10);
    const last = store.getRaw('eduquiz_last_day', '');
    if (last === key) return;
    const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
    state.streak = last === yesterday.toISOString().slice(0, 10) ? state.streak + 1 : Math.max(1, state.streak || 1);
    if (!last) state.streak = Math.max(1, state.streak);
    store.setRaw('eduquiz_last_day', key);
  }
  function finishQuiz(quiz, res, timeTaken) {
    const s = res.summary;
    const levelBefore = levelFor(state.xp).level;
    // Bonus XP: harder questions and faster correct answers earn more.
    let bonusXP = 0;
    quiz.questions.forEach((q, i) => {
      const a = quiz.answers[i];
      if (a.correct) {
        bonusXP += q.difficulty === 'hard' ? 50 : q.difficulty === 'medium' ? 25 : 10;
        bonusXP += Math.min(25, a.secondsLeftAtLock || 0);
      }
    });
    let dailyBonus = 0, dailyFirstToday = false;
    if (quiz.meta.daily) {
      const key = quiz.meta.dateKey || todayKey();
      if (!state.daily.completions) state.daily.completions = {};
      dailyFirstToday = !state.daily.completions[key];
      if (dailyFirstToday) {
        dailyBonus = 100;
        const y = new Date(); y.setDate(y.getDate() - 1);
        const yKey = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
        state.daily.streak = state.daily.lastDate === yKey ? (state.daily.streak || 0) + 1 : 1;
        state.daily.lastDate = key;
      }
      state.daily.completions[key] = { score: s.correctCount, total: s.total, percentage: s.percentage, date: new Date().toISOString() };
      saveDaily();
    }
    const earnedXP = (s.totalXP || 0) + bonusXP + dailyBonus;
    state.taken += 1;
    state.correctTotal += s.correctCount;
    state.questionsTotal += s.total;
    state.xp += earnedXP;
    updateStreak();
    const levelAfter = levelFor(state.xp);
    const record = {
      date: new Date().toISOString(), quizId: quiz.meta.quizId, title: quiz.meta.title,
      subjectId: quiz.meta.subjectId, subjectName: quiz.meta.subjectName, icon: quiz.meta.icon,
      score: s.correctCount, total: s.total, percentage: s.percentage, correct: s.correctCount,
      timeTaken, xp: earnedXP, daily: !!quiz.meta.daily
    };
    state.history.unshift(record);
    state.lastResult = { quiz, res, timeTaken, record, earnedXP, bonusXP, dailyBonus, dailyFirstToday,
      levelUp: levelAfter.level > levelBefore ? levelAfter : null, celebrated: false };
    saveProgress();
    checkAchievements(record);
    state.currentQuiz = null;
    renderResults();
    navigate('results');
  }

  /* ---------------- results & review ---------------- */
  function renderResults() {
    const wrap = $('#resultsWrap');
    if (!state.lastResult) {
      wrap.innerHTML = emptyState('flag', 'No result yet', 'Finish a quiz and your result will appear here.',
        '<button class="btn btn-primary" data-nav-go="explore">Explore Quizzes</button>');
      $$('[data-nav-go]', wrap).forEach(b => b.onclick = () => navigate(b.dataset.navGo));
      return;
    }
    const { res, timeTaken, record } = state.lastResult;
    const earnedXP = state.lastResult.earnedXP != null ? state.lastResult.earnedXP : (res.summary.totalXP || 0);
    const s = res.summary;
    const passed = s.percentage >= 60;
    const mins = Math.floor(timeTaken / 60), secs = timeTaken % 60;
    wrap.innerHTML =
      '<div class="card results-hero">' + mascotHtml(s.percentage >= 70 ? 'celebrate' : s.percentage >= 40 ? 'happy' : 'idle',
        mascotLine(s.percentage >= 70 ? 'celebrate' : 'idle', s.percentage)) +
      '<div class="score-ring" style="--pct:' + s.percentage + '"><div><strong>' + s.percentage + '%</strong><small>' + esc(s.grade) + '</small></div></div>' +
      '<h2>' + esc(String(s.badge || '').replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, '').trim()) + '</h2>' +
      '<p class="muted">' + esc(record.title) + ' · ' + (passed ? 'You passed!' : 'Keep practising — you will get there.') + '</p>' +
      '<div class="stats-grid results-stats">' +
      [[ic('check'), s.correctCount, 'Correct'], [ic('x'), s.incorrectCount, 'Incorrect'], [ic('skip'), s.unattemptedCount, 'Unanswered'],
       [ic('clock'), mins + 'm ' + secs + 's', 'Time taken'], [ic('star'), '+' + earnedXP, 'XP earned' + (state.lastResult.bonusXP ? ' (bonus +' + state.lastResult.bonusXP + ')' : '')], ['<span class="flame">' + ic('flame') + '</span>', state.streak, 'Day streak']]
        .map(([i, v, l]) => '<div class="stat-card"><span class="stat-icon">' + i + '</span><div><strong>' + v + '</strong><small>' + l + '</small></div></div>').join('') +
      '</div><p class="muted">' + feedbackLine(s.percentage) + '</p>' +
      (state.lastResult.dailyBonus ? '<p class="daily-bonus">Daily Challenge bonus: +' + state.lastResult.dailyBonus + ' XP · ' + state.daily.streak + ' day daily streak</p>' : '') +
      '<div class="results-actions"><button class="btn btn-secondary" id="btnReview">Review Answers</button>' +
      '<button class="btn btn-primary" id="btnRetry">Retry Quiz</button>' +
      '<button class="btn btn-accent" id="btnCertificate">Download Certificate</button>' +
      '<button class="btn btn-ghost" id="btnShare">Share Results</button>' +
      '<button class="btn btn-ghost" id="btnDash">Back to Dashboard</button></div></div>';
    const certBtn = $('#btnCertificate');
    if (certBtn) certBtn.onclick = () => downloadCertificate();
    if (!state.lastResult.celebrated) {
      state.lastResult.celebrated = true;
      const isDaily = !!(state.lastResult.quiz && state.lastResult.quiz.meta && state.lastResult.quiz.meta.daily);
      if (s.percentage >= 70 || isDaily) setTimeout(() => confettiBurst(s.percentage >= 90 || isDaily), 250);
      if (s.percentage >= 60 || isDaily) setTimeout(() => sfx.fanfare(), 200);
      if (state.lastResult.levelUp) {
        const lv = state.lastResult.levelUp;
        setTimeout(() => {
          sfx.levelUp(); confettiBurst(true);
          openModal('<div class="levelup-modal">' + mascotHtml('celebrate', mascotLine('celebrate', lv.level)) +
            '<h3>Level Up!</h3><p class="muted">You are now <strong>Level ' + lv.level + ' — ' + esc(lv.title) + '</strong>. Amazing work!</p>' +
            '<div class="modal-actions"><button class="btn btn-primary" id="modalLevelOk">Great!</button></div></div>');
          const okBtn = $('#modalLevelOk');
          if (okBtn) okBtn.onclick = () => closeModal();
          pushNotification('achievement', 'Level ' + lv.level + ' — ' + lv.title, 'You have reached a new level!');
        }, 1100);
      }
    }
    $('#btnReview').onclick = () => { renderReview(); navigate('review'); };
    $('#btnRetry').onclick = () => record.quizId && quizById(record.quizId) ? startQuizById(record.quizId) : navigate('explore');
    $('#btnDash').onclick = () => navigate('dashboard');
    $('#btnShare').onclick = async () => {
      const text = 'I scored ' + s.percentage + '% on "' + record.title + '" in Brainy! ';
      try {
        if (navigator.share) await navigator.share({ title: 'Brainy', text });
        else { await navigator.clipboard.writeText(text); toast('Result copied — paste it anywhere to share.', 'success'); }
      } catch (e) { /* user cancelled */ }
    };
  }
  function downloadCertificate() {
    if (!state.lastResult) return;
    try {
      const { res, record } = state.lastResult;
      const s = res.summary;
      const name = (state.profile && state.profile.name) || 'Guest Student';
      const lv = levelFor(state.xp);
      const canvas = document.createElement('canvas');
      canvas.width = 1200; canvas.height = 850;
      const ctx = canvas.getContext('2d');
      const grad = ctx.createLinearGradient(0, 0, 1200, 850);
      grad.addColorStop(0, '#4965F5'); grad.addColorStop(0.55, '#7856DC'); grad.addColorStop(1, '#19C997');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 1200, 850);
      ctx.fillStyle = '#FFFFFF';
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(46, 46, 1108, 758, 36); ctx.fill(); }
      else ctx.fillRect(46, 46, 1108, 758);
      ctx.strokeStyle = '#FFB547'; ctx.lineWidth = 6;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(74, 74, 1052, 702, 26); ctx.stroke(); }
      ctx.textAlign = 'center';
      ctx.fillStyle = '#4965F5'; ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Brainy', 600, 168);
      ctx.fillStyle = '#7B8499'; ctx.font = '700 27px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('CERTIFICATE OF ACHIEVEMENT', 600, 222);
      ctx.fillStyle = '#18213B'; ctx.font = '800 64px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(name, 600, 330, 980);
      ctx.strokeStyle = '#FFB547'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(360, 362); ctx.lineTo(840, 362); ctx.stroke();
      ctx.fillStyle = '#3c4666'; ctx.font = '600 31px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('has done brilliantly in "' + record.title + '"', 600, 430, 1000);
      ctx.fillStyle = '#19C997'; ctx.font = '800 92px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(s.percentage + '%', 600, 545);
      ctx.fillStyle = '#3c4666'; ctx.font = '700 29px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(s.correctCount + ' / ' + s.total + ' correct answers · Grade ' + s.grade + ' · Level ' + lv.level + ' ' + lv.title, 600, 612, 1000);
      ctx.fillStyle = '#7B8499'; ctx.font = '600 25px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(new Date(record.date).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) + ' · Brainy — Learn, play, grow', 600, 700, 1000);
      // decorative stars
      ctx.fillStyle = '#FFB547';
      [[150, 160], [1050, 160], [150, 700], [1050, 700]].forEach(([x, y]) => {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 9 : 22, a = (Math.PI / 5) * i - Math.PI / 2;
          const px = x + r * Math.cos(a), py = y + r * Math.sin(a);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill();
      });
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = 'quiz-app-certificate-' + s.percentage + 'pct.png';
      document.body.appendChild(a); a.click(); a.remove();
      sfx.fanfare();
      toast('Certificate downloaded!', 'success');
    } catch (e) {
      toast('Could not create the certificate — please try again.', 'error');
    }
  }
  function feedbackLine(p) {
    if (p >= 90) return 'Outstanding! You really know this topic.';
    if (p >= 70) return 'Great work — review the few you missed to reach the top.';
    if (p >= 60) return 'You passed. A little more practice and you will shine.';
    return 'Every expert was once a beginner. Review the answers and try again.';
  }
  function renderReview() {
    const wrap = $('#reviewWrap');
    if (!state.lastResult) {
      wrap.innerHTML = emptyState('note', 'Nothing to review', 'Finish a quiz first.');
      return;
    }
    const { res } = state.lastResult;
    wrap.innerHTML = res.review.map((r, i) =>
      '<div class="card review-item ' + (r.isCorrect ? 'correct' : 'wrong') + '">' +
      '<div class="review-head"><strong>Q' + (i + 1) + '.</strong> <span>' + esc(r.question) + '</span> ' + diffBadge(r.difficulty || 'medium') + '</div>' +
      '<p>Your answer: <strong class="' + (r.isCorrect ? 'text-accent' : 'text-error') + '">' + esc(r.isAttempted ? (r.selectedOptionText || '—') : 'Not answered') + '</strong></p>' +
      (r.isCorrect ? '' : '<p>Correct answer: <strong class="text-accent">' + esc(r.correctOptionText) + '</strong></p>') +
      (r.explanation ? '<p class="muted">' + esc(r.explanation) + '</p>' : '') + '</div>').join('') +
      '<div class="results-actions"><button class="btn btn-primary" id="btnReviewDash">Back to Dashboard</button></div>';
    $('#btnReviewDash').onclick = () => navigate('dashboard');
  }

  /* ---------------- achievements ---------------- */
  const ACHIEVEMENTS = [
    { id:'first-quiz', icon:'sprout', name:'First Steps', desc:'Complete your first quiz', test: () => state.taken >= 1, progress: () => [Math.min(state.taken, 1), 1] },
    { id:'quiz-5', icon:'target', name:'Getting Serious', desc:'Complete 5 quizzes', test: () => state.taken >= 5, progress: () => [Math.min(state.taken, 5), 5] },
    { id:'quiz-10', icon:'medal', name:'Quiz Regular', desc:'Complete 10 quizzes', test: () => state.taken >= 10, progress: () => [Math.min(state.taken, 10), 10] },
    { id:'quiz-25', icon:'trophy', name:'Quiz Champion', desc:'Complete 25 quizzes', test: () => state.taken >= 25, progress: () => [Math.min(state.taken, 25), 25] },
    { id:'perfect', icon:'check', name:'Perfect Score', desc:'Score 100% in a quiz', test: () => state.history.some(x => x.percentage === 100), progress: () => [state.history.some(x => x.percentage === 100) ? 1 : 0, 1] },
    { id:'star-80', icon:'star', name:'Star Performer', desc:'Score 80% or more', test: () => state.history.some(x => x.percentage >= 80), progress: () => [state.history.some(x => x.percentage >= 80) ? 1 : 0, 1] },
    { id:'streak-3', icon:'flame', name:'On Fire', desc:'3-day learning streak', test: () => state.streak >= 3, progress: () => [Math.min(state.streak, 3), 3] },
    { id:'streak-7', icon:'flame', name:'Unstoppable', desc:'7-day learning streak', test: () => state.streak >= 7, progress: () => [Math.min(state.streak, 7), 7] },
    { id:'q-100', icon:'book', name:'Century', desc:'Answer 100 questions', test: () => state.questionsTotal >= 100, progress: () => [Math.min(state.questionsTotal, 100), 100] },
    { id:'xp-1000', icon:'gem', name:'XP Collector', desc:'Earn 1,000 XP', test: () => state.xp >= 1000, progress: () => [Math.min(state.xp, 1000), 1000] },
    { id:'explorer', icon:'compass', name:'Explorer', desc:'Try 3 different subjects', test: () => new Set(state.history.map(x => x.subjectId)).size >= 3, progress: () => [Math.min(new Set(state.history.map(x => x.subjectId)).size, 3), 3] },
    { id:'daily-1', icon:'star', name:'Daily Hero', desc:'Complete a Daily Challenge', test: () => Object.keys(state.daily.completions || {}).length >= 1, progress: () => [Math.min(Object.keys(state.daily.completions || {}).length, 1), 1] },
    { id:'daily-7', icon:'flame', name:'Daily Streak 7', desc:'7-day Daily Challenge streak', test: () => (state.daily.streak || 0) >= 7, progress: () => [Math.min(state.daily.streak || 0, 7), 7] },
    { id:'level-5', icon:'crown', name:'Quiz Champion Level', desc:'Reach Level 5', test: () => levelFor(state.xp).level >= 5, progress: () => [Math.min(levelFor(state.xp).level, 5), 5] },
    { id:'saver', icon:'bookmark', name:'Smart Saver', desc:'Save 5 questions', test: () => state.bookmarks.length >= 5, progress: () => [Math.min(state.bookmarks.length, 5), 5] }
  ];
  function checkAchievements() {
    ACHIEVEMENTS.forEach(a => {
      if (!state.unlocked.includes(a.id) && a.test()) {
        state.unlocked.push(a.id);
        toast('Achievement unlocked: ' + a.name, 'success');
        pushNotification('achievement', 'Achievement unlocked: ' + a.name, a.desc);
      }
    });
    saveProgress();
  }
  function renderAchievements() {
    $('#achievementsWrap').innerHTML = '<div class="achievements-grid">' + ACHIEVEMENTS.map(a => {
      const unlocked = state.unlocked.includes(a.id);
      const [cur, goal] = a.progress();
      const pct = Math.round((cur / goal) * 100);
      return '<div class="card achievement-card' + (unlocked ? '' : ' locked') + '"><span class="achievement-icon">' + ic(a.icon) + '</span>' +
        '<h3>' + esc(a.name) + '</h3><p class="muted">' + esc(a.desc) + '</p>' +
        '<div class="progress"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '<small class="muted">' + (unlocked ? 'Unlocked ' : cur + ' / ' + goal) + '</small></div>';
    }).join('') + '</div>';
  }

  /* ---------------- my learning: flashcards / notes / saved ---------------- */
  function renderLearning() {
    $$('[data-learn-tab]').forEach(b => b.classList.toggle('active', b.dataset.learnTab === state.learnTab));
    const wrap = $('#learnContent');
    if (state.learnTab === 'flashcards') {
      wrap.innerHTML = state.flashcards.length
        ? '<p class="muted">Tap a card to flip it.</p><div class="flashcards-grid">' + state.flashcards.map(f =>
            '<div class="flashcard" tabindex="0" role="button" aria-label="Flashcard ' + esc(f.topic || '') + '"><div class="flashcard-inner">' +
            '<div class="flashcard-face flashcard-front"><small>' + esc((categoryById(f.categoryId) || {}).name || '') + ' · ' + esc(f.topic || '') + '</small><p>' + esc(f.front) + '</p><small class="muted">Tap to flip</small></div>' +
            '<div class="flashcard-face flashcard-back"><p>' + esc(f.back) + '</p></div></div></div>').join('') + '</div>'
        : emptyState('layers', 'No flashcards', 'Flashcards will appear here.');
      $$('.flashcard', wrap).forEach(card => {
        const flip = () => card.classList.toggle('flipped');
        card.onclick = flip;
        card.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
      });
    } else if (state.learnTab === 'notes') {
      wrap.innerHTML = state.notes.length
        ? '<div class="notes-grid">' + state.notes.map(n =>
            '<div class="card note-card"><small class="muted">' + esc((categoryById(n.categoryId) || {}).name || '') + '</small><h3>' + esc(n.title) + '</h3><p>' + esc(n.summary).replace(/\n/g, '<br>') + '</p></div>').join('') + '</div>'
        : emptyState('note', 'No notes', 'Revision notes will appear here.');
    } else {
      wrap.innerHTML = state.bookmarks.length
        ? state.bookmarks.map(b => '<div class="card saved-item"><div><strong>' + esc(b.question) + '</strong>' +
            (b.answer ? '<p class="muted">Answer: ' + esc(b.answer) + '</p>' : '') + '</div>' +
            '<button class="btn btn-ghost btn-sm" data-unsave="' + esc(b.id) + '">Remove</button></div>').join('')
        : emptyState('bookmark', 'Nothing saved yet', 'Tap Save during a quiz to keep a question here.');
      $$('[data-unsave]', wrap).forEach(btn => btn.onclick = () => {
        state.bookmarks = state.bookmarks.filter(b => b.id !== btn.dataset.unsave);
        saveProgress(); renderLearning(); toast('Removed from saved.');
      });
    }
  }

  /* ---------------- history ---------------- */
  function renderHistory() {
    const wrap = $('#historyWrap');
    if (!state.history.length) {
      wrap.innerHTML = emptyState('history', 'No quiz history yet', 'Finish your first quiz and it will be recorded here.',
        '<button class="btn btn-primary" data-nav-go="explore">Explore Quizzes</button>');
      $$('[data-nav-go]', wrap).forEach(b => b.onclick = () => navigate(b.dataset.navGo));
      return;
    }
    wrap.innerHTML = '<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Quiz</th><th>Subject</th><th>Date</th><th>Score</th><th>Result</th><th>XP</th></tr></thead><tbody>' +
      state.history.map(x => '<tr><td><span class="table-icon">' + ic(x.icon) + '</span> ' + esc(x.title) + '</td><td>' + esc(x.subjectName || '') + '</td>' +
        '<td>' + new Date(x.date).toLocaleDateString() + '</td><td>' + x.score + '/' + x.total + '</td>' +
        '<td><span class="badge ' + (x.percentage >= 60 ? 'badge-easy' : 'badge-hard') + '">' + x.percentage + '%</span></td><td>+' + (x.xp || 0) + '</td></tr>').join('') +
      '</tbody></table></div></div>';
  }

  /* ---------------- leaderboard (sample students + your real XP) ---------------- */
  const SAMPLE_STUDENTS = [
    ['Ayesha Khan', 4820], ['Bilal Ahmed', 4510], ['Fatima Noor', 4230], ['Usman Tariq', 3980],
    ['Hira Shahid', 3650], ['Ali Raza', 3320], ['Mahnoor Aslam', 3010], ['Hamza Sheikh', 2740],
    ['Zainab Tariq', 2400], ['Omar Farooq', 2050]
  ];
  function renderLeaderboard() {
    $$('[data-lb-tab]').forEach(b => b.classList.toggle('active', b.dataset.lbTab === state.lbTab));
    const factor = state.lbTab === 'weekly' ? 0.18 : state.lbTab === 'monthly' ? 0.55 : 1;
    const myName = (state.profile && state.profile.name) || 'You';
    const myPoints = state.lbTab === 'all' ? state.xp
      : state.history.filter(x => Date.now() - new Date(x.date).getTime() < (state.lbTab === 'weekly' ? 7 : 30) * 864e5)
          .reduce((a, x) => a + (x.xp || 0), 0);
    const rows = SAMPLE_STUDENTS.map(([name, pts]) => ({ name, points: Math.round(pts * factor), me: false }))
      .concat([{ name: myName + ' (You)', points: myPoints, me: true }])
      .sort((a, b) => b.points - a.points);
    const medals = ['1', '2', '3'];
    $('#leaderboardWrap').innerHTML = '<div class="card">' + rows.map((r, i) =>
      '<div class="lb-row' + (r.me ? ' me' : '') + '"><span class="lb-rank">' + (medals[i] || (i + 1)) + '</span>' +
      '<span class="avatar">' + esc(r.name.charAt(0)) + '</span><span class="lb-name">' + esc(r.name) + '</span>' +
      '<strong>' + r.points.toLocaleString() + ' pts</strong></div>').join('') +
      '<p class="muted lb-note">Sample classmates shown for motivation — your points are your real XP.</p></div>';
  }

  /* ---------------- analytics ---------------- */
  function renderAnalytics() {
    const wrap = $('#analyticsWrap');
    const s = stats();
    const days = last7Days();
    const bySubject = SUBJECTS.map(sub => ({ sub, attempts: state.history.filter(x => x.subjectId === sub.id) }))
      .filter(x => x.attempts.length)
      .map(x => ({ name: x.sub.name, avg: Math.round(x.attempts.reduce((a, y) => a + y.percentage, 0) / x.attempts.length), n: x.attempts.length }))
      .sort((a, b) => b.avg - a.avg);
    const totalMinutes = Math.round(state.history.reduce((a, x) => a + (x.timeTaken || 0), 0) / 60);
    if (!state.history.length) {
      wrap.innerHTML = emptyState('chart', 'No data yet', 'Take a quiz and your charts will come to life here.',
        '<button class="btn btn-primary" data-nav-go="explore">Explore Quizzes</button>');
      $$('[data-nav-go]', wrap).forEach(b => b.onclick = () => navigate(b.dataset.navGo));
      return;
    }
    wrap.innerHTML =
      '<div class="stats-grid">' +
      [[ic('check'), s.completed, 'Quizzes'], [ic('target'), s.accuracy + '%', 'Accuracy'], [ic('chart'), s.avg + '%', 'Average score'], [ic('clock'), totalMinutes + ' min', 'Time learning']]
        .map(([i, v, l]) => '<div class="card stat-card"><span class="stat-icon">' + i + '</span><div><strong>' + v + '</strong><small>' + l + '</small></div></div>').join('') + '</div>' +
      '<div class="grid-2"><div class="card"><h3>Weekly activity</h3><canvas id="chartActivity"></canvas></div>' +
      '<div class="card"><h3>Accuracy trend (daily average %)</h3><canvas id="chartAccuracy"></canvas></div></div>' +
      '<div class="card"><h3>Subject performance</h3>' + bySubject.map(x =>
        '<div class="subject-perf"><span>' + esc(x.name) + ' <small class="muted">(' + x.n + ' quizzes)</small></span>' +
        '<div class="progress"><div class="progress-fill" style="width:' + x.avg + '%"></div></div><strong>' + x.avg + '%</strong></div>').join('') +
      (bySubject.length > 1 ? '<p class="muted">Strongest: <strong>' + esc(bySubject[0].name) + '</strong> · Needs practice: <strong>' + esc(bySubject[bySubject.length - 1].name) + '</strong></p>' : '') +
      '</div>';
    requestAnimationFrame(() => {
      drawBarChart($('#chartActivity'), days.map(d => d.label), days.map(d => d.quizzes), cssVar('--primary') || '#4965F5');
      drawLineChart($('#chartAccuracy'), days.map(d => d.label), days.map(d => d.avg), cssVar('--accent') || '#19C997');
    });
  }

  /* ---------------- profile & settings ---------------- */
  function profileFormHtml(prefix) {
    const p = state.profile || {};
    return '<div class="field"><label for="' + prefix + 'Name">Full name</label><input class="input" id="' + prefix + 'Name" value="' + esc(p.name || '') + '" placeholder="Your name"></div>' +
      '<div class="field"><label for="' + prefix + 'Email">Email</label><input class="input" id="' + prefix + 'Email" type="email" value="' + esc(p.email || '') + '" placeholder="you@example.com"></div>' +
      '<div class="field"><label for="' + prefix + 'Level">Class / education level</label><select class="select" id="' + prefix + 'Level">' +
      ['Class 1-5', 'Class 6-8', 'Class 9-10', 'College', 'University', 'Other'].map(l =>
        '<option' + (p.level === l ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>';
  }
  function renderProfile() {
    const p = state.profile || {};
    const s = stats();
    $('#profileWrap').innerHTML =
      '<div class="card profile-card"><span class="avatar avatar-lg">' + esc((p.name || 'G').charAt(0).toUpperCase()) + '</span>' +
      '<h2>' + esc(p.name || 'Guest Student') + '</h2><p class="muted">' + esc(p.email || 'Guest mode — profile saved on this device') + ' · ' + esc(p.level || '') + '</p>' +
      '<div class="chip-row">' + (p.subjects || []).map(id => { const sub = subjectById(id); return sub ? '<span class="chip selected">' + sub.icon + ' ' + esc(sub.name) + '</span>' : ''; }).join('') + '</div>' +
      '<div class="stats-grid">' +
      [[ic('star'), state.xp.toLocaleString(), 'XP'], [ic('flame'), state.streak, 'Day streak'], [ic('check'), s.completed, 'Quizzes'], [ic('trophy'), state.unlocked.length, 'Badges']]
        .map(([i, v, l]) => '<div class="stat-card"><span class="stat-icon">' + i + '</span><div><strong>' + v + '</strong><small>' + l + '</small></div></div>').join('') + '</div></div>' +
      '<div class="card"><h3>Edit Profile</h3>' + profileFormHtml('profile') +
      '<button class="btn btn-primary" id="btnSaveProfile">Save Profile</button></div>';
    $('#btnSaveProfile').onclick = () => {
      const name = $('#profileName').value.trim();
      if (!name) { toast('Please enter your name.', 'error'); return; }
      state.profile = Object.assign({}, state.profile, {
        name, email: $('#profileEmail').value.trim(), level: $('#profileLevel').value, guest: false
      });
      saveProfile(); updateChrome(); renderProfile(); toast('Profile saved', 'success');
    };
  }
  function renderSettings() {
    const dark = document.documentElement.dataset.theme === 'dark';
    $('#settingsWrap').innerHTML =
      '<div class="card"><h3>Appearance</h3>' +
      '<label class="setting-row"><span>Dark mode</span><span class="switch"><input type="checkbox" id="setDark"' + (dark ? ' checked' : '') + '><span></span></span></label>' +
      '<label class="setting-row"><span>Language / زبان</span><select class="select" id="setLang">' +
      '<option value="en"' + (lang === 'en' ? ' selected' : '') + '>English</option>' +
      '<option value="ur"' + (lang === 'ur' ? ' selected' : '') + '>اردو (Urdu)</option></select></label></div>' +
      '<div class="card"><h3>Notifications</h3>' +
      '<label class="setting-row"><span>App notifications</span><span class="switch"><input type="checkbox" id="setNotif"' + (state.prefs.notifications ? ' checked' : '') + '><span></span></span></label>' +
      '<label class="setting-row"><span>Daily learning reminder</span><span class="switch"><input type="checkbox" id="setReminder"' + (state.prefs.reminders ? ' checked' : '') + '><span></span></span></label>' +
      '<label class="setting-row"><span>Sound effects </span><span class="switch"><input type="checkbox" id="setSound"' + (state.soundOn ? ' checked' : '') + '><span></span></span></label></div>' +
      '<div class="card"><h3>Profile (this device only)</h3>' + profileFormHtml('set') +
      '<p class="muted">No password is needed. Your profile is saved only on this device, and nothing is uploaded.</p>' +
      '<button class="btn btn-primary" id="btnSaveSettings">Save Settings</button> ' +
      '<button class="btn btn-ghost" id="btnLogout">Log out</button></div>' +
      '<div class="card danger-card"><h3>Reset progress</h3><p class="muted">Clear XP, streak, history and badges stored on this device.</p>' +
      '<button class="btn btn-danger" id="btnReset">Reset Everything</button></div>';
    $('#setDark').onchange = e => setTheme(e.target.checked ? 'dark' : 'light');
    const setSoundEl = $('#setSound'); if (setSoundEl) setSoundEl.onchange = e => setSound(e.target.checked);
    $('#setLang').onchange = e => { lang = e.target.value; store.setRaw('eduquiz_lang', lang); applyLanguage(); navigate('settings'); toast(lang === 'ur' ? 'زبان اردو ہو گئی' : 'Language set to English', 'success'); };
    $('#btnSaveSettings').onclick = () => {
      state.prefs.notifications = $('#setNotif').checked;
      state.prefs.reminders = $('#setReminder').checked;
      savePrefs();
      const name = $('#setName').value.trim();
      if (name) {
        state.profile = Object.assign({}, state.profile, { name, email: $('#setEmail').value.trim(), level: $('#setLevel').value });
        saveProfile();
      }
      updateChrome(); toast('Settings saved', 'success');
    };
    $('#btnLogout').onclick = logout;
    $('#btnReset').onclick = async () => {
      if (!await confirmDialog('Reset Everything?', 'XP, streak, history and badges on this device will be cleared.', 'Reset')) return;
      ['eduquiz_streak','eduquiz_xp','eduquiz_taken','eduquiz_correct','eduquiz_total_q','eduquiz_bookmarks','eduquiz_history','eduquiz_unlocked','eduquiz_last_day','eduquiz_daily']
        .forEach(k => localStorage.removeItem(k));
      state.streak = state.xp = state.taken = state.correctTotal = state.questionsTotal = 0;
      state.history = []; state.bookmarks = []; state.unlocked = [];
      state.daily = { lastDate: '', streak: 0, completions: {} };
      updateChrome(); navigate('dashboard'); toast('Progress reset.');
    };
  }

  /* ---------------- notifications ---------------- */
  function pushNotification(kind, title, body) {
    if (!state.notifications) state.notifications = [];
    state.notifications.unshift({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), kind, title, body, date: new Date().toISOString(), read: false });
    state.notifications = state.notifications.slice(0, 30);
    saveNotifications(); updateChrome();
  }
  function seedNotifications() {
    if (state.notifications) return;
    state.notifications = [
      { id:'n1', kind:'welcome', title:'Welcome to Brainy', body:'Take a quiz every day to build your streak.', date:new Date().toISOString(), read:false },
      { id:'n2', kind:'tip', title:'Try a Topic Quiz', body:'Type any topic on the Dashboard — Pakistan, fractions, animals…', date:new Date().toISOString(), read:false },
      { id:'n3', kind:'reminder', title:'Daily Goal', body:'One 10-question quiz a day keeps the streak alive.', date:new Date().toISOString(), read:false }
    ];
    saveNotifications();
  }
  function renderNotifications() {
    const icons = { welcome:'star', tip:'bulb', reminder:'clock', achievement:'trophy', system:'bell' };
    $('#notifList').innerHTML = (state.notifications || []).length
      ? state.notifications.map(n => '<div class="notif-item' + (n.read ? '' : ' unread') + '"><span>' + ic(icons[n.kind] || 'bell') + '</span>' +
          '<div><strong>' + esc(n.title) + '</strong><p class="muted">' + esc(n.body) + '</p><small class="muted">' + new Date(n.date).toLocaleString() + '</small></div>' +
          (n.read ? '' : '<span class="unread-dot"></span>') + '</div>').join('')
      : '<p class="muted" style="padding:16px">No notifications.</p>';
  }

  /* ================= Brain Games (separate section, all client-side) =================
     Six short focus games. No server calls, no data collection: best scores
     live in localStorage (eduquiz_games) and XP goes into the same
     eduquiz_xp total as quizzes. */
  const GAME_META = [
    { id: 'memory', name: 'Memory Match', trains: 'Trains memory and focus', how: 'Flip two cards. Find all the matching pairs in as few moves as you can.', color: '#4965F5',
      icon: '<rect x="3.5" y="5" width="12" height="15" rx="2.5"/><rect x="8.5" y="3.5" width="12" height="15" rx="2.5"/>' },
    { id: 'pattern', name: 'Pattern Game', trains: 'Trains logic and number sense', how: 'Look at the sequence and tap what comes next. 10 rounds.', color: '#7856DC',
      icon: '<circle cx="5" cy="12" r="2.2"/><path d="M10 8.5 13.5 12 10 15.5Z"/><rect x="16.5" y="9.5" width="5" height="5" rx="1"/>' },
    { id: 'odd', name: 'Odd One Out', trains: 'Trains sharp eyes and attention', how: 'One tile is different from all the others. Tap it fast. 10 rounds.', color: '#19C997',
      icon: '<circle cx="7" cy="7" r="2.6"/><circle cx="17" cy="7" r="2.6"/><circle cx="7" cy="17" r="2.6"/><path d="m14.5 14.5 5 5M19.5 14.5l-5 5"/>' },
    { id: 'stroop', name: 'Stroop Focus', trains: 'Trains focus and self-control', how: 'Tap the colour of the ink, not the word you read. 15 rounds.', color: '#F05252',
      icon: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor" stroke="none"/>' },
    { id: 'sequence', name: 'Sequence Repeat', trains: 'Trains working memory', how: 'Watch the colours light up, then tap them back in the same order. It grows every round.', color: '#FFB547',
      icon: '<path d="M4 7h13M13.5 3.5 17 7l-3.5 3.5"/><path d="M20 17H7M10.5 13.5 7 17l3.5 3.5"/>' },
    { id: 'math', name: 'Math Sprint', trains: 'Trains fast mental maths', how: 'Answer as many maths questions as you can in 60 seconds.', color: '#12A8C9',
      icon: '<path d="M13 2.5 4.5 13.5H11L9.8 21.5 18.5 10H12l1-7.5Z"/>' }
  ];
  let gameDifficulty = 'easy';
  let gameTimers = [];
  function gameLater(fn, ms) { const id = setTimeout(fn, ms); gameTimers.push(id); return id; }
  function gameEvery(fn, ms) { const id = setInterval(fn, ms); gameTimers.push(id); return id; }
  function stopGames() {
    gameTimers.forEach(id => { clearTimeout(id); clearInterval(id); });
    gameTimers = [];
  }
  const gameBest = () => store.get('eduquiz_games', {});
  function awardGame(gameId, score, xp, headline, detail) {
    stopGames();
    const best = gameBest();
    const isBest = !best[gameId] || score > best[gameId];
    if (isBest) { best[gameId] = score; store.set('eduquiz_games', best); }
    const xpEarned = clamp(Math.round(xp), 0, 120);
    state.xp += xpEarned;
    saveProgress();
    updateChrome();
    if (xpEarned >= 60) confettiBurst(false);
    const area = $('#gameArea');
    if (!area) return;
    area.innerHTML =
      '<div class="game-result card">' +
      '<div class="game-result-badge">' + ic('trophy') + '</div>' +
      '<h3>' + esc(headline) + '</h3>' +
      '<p class="muted">' + esc(detail) + '</p>' +
      '<div class="game-result-stats">' +
      '<div><strong>' + score + '</strong><small>Score</small></div>' +
      '<div><strong>+' + xpEarned + '</strong><small>XP earned</small></div>' +
      '<div><strong>' + (best[gameId] || score) + '</strong><small>' + (isBest ? 'New best!' : 'Your best') + '</small></div>' +
      '</div>' +
      '<div class="game-result-actions">' +
      '<button type="button" class="btn btn-primary btn-lg" id="btnGameAgain">Play Again</button>' +
      '<button type="button" class="btn btn-secondary btn-lg" id="btnGameHub">Back to Games</button>' +
      '</div></div>';
    $('#btnGameAgain').onclick = () => startGame(gameId);
    $('#btnGameHub').onclick = () => renderGames();
    sfx.fanfare();
  }
  const rnd = n => Math.floor(Math.random() * n);
  const pick = arr => arr[rnd(arr.length)];
  function shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function gameShell(meta, hudHtml) {
    const wrap = $('#gamesWrap');
    wrap.innerHTML =
      '<div class="game-play">' +
      '<div class="game-play-head">' +
      '<button type="button" class="btn btn-ghost" id="btnGameBack">Back to Games</button>' +
      '<span class="badge badge-easy">' + esc(gameDifficulty.charAt(0).toUpperCase() + gameDifficulty.slice(1)) + '</span>' +
      '</div>' +
      '<h2 class="game-title"><span class="game-title-icon" style="background:' + meta.color + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + meta.icon + '</svg></span>' +
      esc(meta.name) + '</h2>' +
      '<p class="muted game-how">' + esc(meta.how) + '</p>' +
      '<div class="game-hud" id="gameHud">' + hudHtml + '</div>' +
      '<div id="gameArea"></div>' +
      '</div>';
    $('#btnGameBack').onclick = () => { stopGames(); renderGames(); };
  }
  function hudItem(label, id, value) {
    return '<div class="game-hud-item"><small>' + esc(label) + '</small><strong id="' + id + '">' + esc(String(value)) + '</strong></div>';
  }
  function setHud(id, value) { const el = document.getElementById(id); if (el) el.textContent = String(value); }

  /* --- pure generators (also used by tests) --- */
  function memoryDeck(pairs) {
    const letters = 'ABCDEFGHJK'.slice(0, pairs).split('');
    const colors = ['#4965F5', '#7856DC', '#19C997', '#F05252', '#FFB547', '#12A8C9', '#9B4DCA', '#0A8A66', '#E86A92', '#5B8C5A'];
    const cards = letters.flatMap((letter, i) => [
      { key: letter, label: letter, color: colors[i % colors.length] },
      { key: letter, label: letter, color: colors[i % colors.length] }
    ]);
    return shuffled(cards);
  }
  function genPatternRound(diff) {
    const kind = pick(diff === 'easy' ? ['add', 'add', 'shape'] : diff === 'medium' ? ['add', 'mul', 'alt', 'shape'] : ['mul', 'alt', 'square', 'add2']);
    let seq = [], answer;
    if (kind === 'shape') {
      const shapes = [['●', '#4965F5'], ['▲', '#F05252'], ['■', '#19C997'], ['◆', '#FFB547']];
      const a = pick(shapes); let b = pick(shapes); while (b === a) b = pick(shapes);
      const useThree = diff !== 'easy' && Math.random() < 0.5;
      let c = pick(shapes); while (c === a || c === b) c = pick(shapes);
      const pat = useThree ? [a, b, c] : [a, b];
      seq = [0, 1, 2, 3, 4].map(i => pat[i % pat.length]);
      answer = pat[5 % pat.length];
      const opts = shuffled(shapes.slice());
      return { seq, answer, options: opts, isShape: true };
    }
    if (kind === 'add') {
      const step = diff === 'easy' ? 1 + rnd(5) : 3 + rnd(12);
      const start = rnd(diff === 'easy' ? 10 : 40);
      seq = [0, 1, 2, 3, 4].map(i => start + step * i);
      answer = start + step * 5;
    } else if (kind === 'mul') {
      const ratio = diff === 'medium' ? 2 : pick([2, 3]);
      const start = 1 + rnd(diff === 'medium' ? 5 : 4);
      seq = [0, 1, 2, 3].map(i => start * Math.pow(ratio, i));
      answer = start * Math.pow(ratio, 4);
    } else if (kind === 'alt') {
      const a = rnd(20), b = a + 5 + rnd(20), step = 1 + rnd(6);
      seq = [a, b, a + step, b + step, a + step * 2];
      answer = b + step * 2;
    } else if (kind === 'square') {
      const start = 1 + rnd(6);
      seq = [0, 1, 2, 3].map(i => (start + i) * (start + i));
      answer = (start + 4) * (start + 4);
    } else { // add2: growing steps
      let v = rnd(10); const base = 1 + rnd(4);
      seq = [v];
      for (let i = 1; i < 5; i++) { v += base + i - 1; seq.push(v); }
      answer = v + base + 4;
    }
    const opts = new Set([answer]);
    while (opts.size < 4) {
      const d = pick([-10, -5, -2, -1, 1, 2, 5, 10]) * (diff === 'hard' ? 2 : 1);
      if (answer + d > 0) opts.add(answer + d);
    }
    return { seq, answer, options: shuffled(Array.from(opts)), isShape: false };
  }
  function genOddRound(diff) {
    const size = diff === 'easy' ? 9 : diff === 'medium' ? 12 : 16;
    const kind = pick(['letter', 'color', 'number', 'shape']);
    const oddIndex = rnd(size);
    let tiles = [];
    if (kind === 'letter') {
      const pairs = [['O', 'Q'], ['I', 'l'], ['E', 'F'], ['M', 'N'], ['b', 'd'], ['p', 'q'], ['C', 'G'], ['U', 'V']];
      const [a, b] = pick(pairs);
      const main = Math.random() < 0.5 ? a : b, odd = main === a ? b : a;
      tiles = Array.from({ length: size }, (_, i) => ({ label: i === oddIndex ? odd : main }));
    } else if (kind === 'color') {
      const colors = ['#4965F5', '#7856DC', '#19C997', '#F05252', '#FFB547', '#12A8C9'];
      const main = pick(colors); let odd = pick(colors); while (odd === main) odd = pick(colors);
      tiles = Array.from({ length: size }, (_, i) => ({ label: '●', color: i === oddIndex ? odd : main }));
    } else if (kind === 'number') {
      const oddIsOdd = Math.random() < 0.5;
      tiles = Array.from({ length: size }, (_, i) => {
        let n = 2 + rnd(48);
        const wantOdd = i === oddIndex ? oddIsOdd : !oddIsOdd;
        if ((n % 2 === 1) !== wantOdd) n += 1;
        return { label: String(n) };
      });
    } else {
      const shapes = ['●', '▲', '■', '◆', '★'];
      const main = pick(shapes); let odd = pick(shapes); while (odd === main) odd = pick(shapes);
      const color = pick(['#4965F5', '#7856DC', '#19C997', '#F05252']);
      tiles = Array.from({ length: size }, (_, i) => ({ label: i === oddIndex ? odd : main, color }));
    }
    return { tiles, oddIndex, size };
  }
  const STROOP_COLORS = [
    { name: 'RED', hex: '#F05252' }, { name: 'BLUE', hex: '#4965F5' },
    { name: 'GREEN', hex: '#12A873' }, { name: 'PURPLE', hex: '#7856DC' },
    { name: 'ORANGE', hex: '#F08A24' }, { name: 'PINK', hex: '#E86A92' }
  ];
  function genStroopRound(diff) {
    const pool = STROOP_COLORS.slice(0, diff === 'easy' ? 4 : 6);
    const ink = pick(pool);
    let word = pick(pool);
    if (diff !== 'easy' || Math.random() < 0.75) { while (word === ink) word = pick(pool); }
    return { word: word.name, ink, options: shuffled(pool.slice()) };
  }
  function genMathQuestion(diff) {
    let a, b, op, answer;
    const ops = diff === 'easy' ? ['+', '+', '-'] : diff === 'medium' ? ['+', '-', '×', '×'] : ['×', '÷', '+', '-'];
    op = pick(ops);
    if (op === '+') {
      const max = diff === 'easy' ? 20 : diff === 'medium' ? 100 : 250;
      a = rnd(max); b = rnd(max); answer = a + b;
    } else if (op === '-') {
      const max = diff === 'easy' ? 20 : diff === 'medium' ? 100 : 250;
      a = rnd(max); b = rnd(max); if (b > a) { const t = a; a = b; b = t; } answer = a - b;
    } else if (op === '×') {
      a = 2 + rnd(diff === 'medium' ? 11 : 15); b = 2 + rnd(diff === 'medium' ? 11 : 12); answer = a * b;
    } else {
      b = 2 + rnd(11); answer = 2 + rnd(12); a = b * answer;
    }
    const opts = new Set([answer]);
    while (opts.size < 4) {
      const d = pick([-10, -5, -2, -1, 1, 2, 5, 10]);
      if (answer + d >= 0) opts.add(answer + d);
    }
    return { text: a + ' ' + op + ' ' + b + ' = ?', answer, options: shuffled(Array.from(opts)) };
  }

  /* --- games hub --- */
  function renderGames() {
    stopGames();
    const best = gameBest();
    const wrap = $('#gamesWrap');
    wrap.innerHTML =
      '<div class="games-hero card">' +
      '<div><h2>Brain Games</h2><p>Six short games to make your mind sharp and focused. Play, score, and earn XP — right here, no sign-in.</p></div>' +
      '<div class="games-hero-xp"><span>' + state.xp.toLocaleString() + '</span><small>Total XP</small></div>' +
      '</div>' +
      '<div class="games-diff" role="group" aria-label="Difficulty">' +
      ['easy', 'medium', 'hard'].map(d =>
        '<button type="button" class="chip' + (gameDifficulty === d ? ' selected' : '') + '" data-game-diff="' + d + '">' +
        d.charAt(0).toUpperCase() + d.slice(1) + '</button>').join('') +
      '</div>' +
      '<div class="games-grid">' +
      GAME_META.map(g =>
        '<article class="game-card card">' +
        '<span class="game-card-icon" style="background:' + g.color + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + g.icon + '</svg></span>' +
        '<h3>' + esc(g.name) + '</h3>' +
        '<p class="game-trains">' + esc(g.trains) + '</p>' +
        '<p class="muted game-card-how">' + esc(g.how) + '</p>' +
        '<div class="game-card-foot">' +
        '<span class="game-best">' + (best[g.id] ? 'Best: ' + best[g.id] : 'Not played yet') + '</span>' +
        '<button type="button" class="btn btn-primary" data-play-game="' + g.id + '">Play</button>' +
        '</div></article>').join('') +
      '</div>';
    $$('[data-game-diff]', wrap).forEach(b => b.onclick = () => { gameDifficulty = b.dataset.gameDiff; renderGames(); });
    $$('[data-play-game]', wrap).forEach(b => b.onclick = () => startGame(b.dataset.playGame));
  }
  function renderGamesCard() {
    const el = $('#dashGames');
    if (!el) return;
    el.innerHTML =
      '<div class="card games-banner">' +
      '<div class="games-banner-main"><h3>Brain Games</h3>' +
      '<p>Six fun games for a sharp mind — Memory, Patterns, Focus and Math Sprint. Earn XP while you play.</p></div>' +
      '<div class="games-banner-dots" aria-hidden="true">' +
      GAME_META.map(g => '<span style="background:' + g.color + '"></span>').join('') +
      '</div>' +
      '<button type="button" class="btn btn-primary btn-lg" id="btnDashGames">Play Games</button>' +
      '</div>';
    $('#btnDashGames').onclick = () => navigate('games');
  }
  function startGame(id) {
    stopGames();
    const meta = GAME_META.find(g => g.id === id);
    if (!meta) return;
    ({ memory: playMemory, pattern: playPattern, odd: playOdd, stroop: playStroop, sequence: playSequence, math: playMath })[id](meta);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* --- 1. Memory Match --- */
  function playMemory(meta) {
    const pairs = gameDifficulty === 'easy' ? 6 : gameDifficulty === 'medium' ? 8 : 10;
    const deck = memoryDeck(pairs);
    gameShell(meta, hudItem('Pairs found', 'hudScore', '0 / ' + pairs) + hudItem('Moves', 'hudMoves', 0) + hudItem('Time', 'hudTime', '0s'));
    const area = $('#gameArea');
    area.innerHTML = '<div class="memory-grid cols-' + (pairs === 6 ? 3 : 4) + '">' +
      deck.map((c, i) => '<button type="button" class="memory-card" data-i="' + i + '" aria-label="Card ' + (i + 1) + '">' +
        '<span class="memory-back">?</span><span class="memory-face" style="color:' + c.color + '">' + esc(c.label) + '</span></button>').join('') +
      '</div>';
    let first = null, lock = false, moves = 0, found = 0, seconds = 0;
    gameEvery(() => { seconds++; setHud('hudTime', seconds + 's'); }, 1000);
    $$('.memory-card', area).forEach(btn => {
      btn.onclick = () => {
        if (lock || btn.classList.contains('flipped') || btn.classList.contains('matched')) return;
        btn.classList.add('flipped'); sfx.click();
        if (!first) { first = btn; return; }
        moves++; setHud('hudMoves', moves);
        const a = deck[Number(first.dataset.i)], b = deck[Number(btn.dataset.i)];
        if (a.key === b.key) {
          first.classList.add('matched'); btn.classList.add('matched');
          first = null; found++; setHud('hudScore', found + ' / ' + pairs); sfx.correct();
          if (found === pairs) {
            const score = Math.max(100, pairs * 100 - (moves - pairs) * 15 - seconds);
            awardGame('memory', score, 30 + pairs * 6,
              moves <= pairs + 3 ? 'Amazing memory!' : 'Well done, sharp mind!',
              'You found all ' + pairs + ' pairs in ' + moves + ' moves and ' + seconds + ' seconds.');
          }
        } else {
          lock = true; sfx.wrong();
          const f = first; first = null;
          gameLater(() => { f.classList.remove('flipped'); btn.classList.remove('flipped'); lock = false; }, 750);
        }
      };
    });
  }

  /* --- 2. Pattern Game --- */
  function playPattern(meta) {
    const total = 10;
    let round = 0, score = 0;
    gameShell(meta, hudItem('Round', 'hudRound', '1 / ' + total) + hudItem('Score', 'hudScore', 0));
    const area = $('#gameArea');
    function next() {
      if (round >= total) {
        awardGame('pattern', score, score / 2,
          score >= 800 ? 'Pattern master!' : score >= 500 ? 'Great thinking!' : 'Good try — patterns get easier with practice!',
          'You scored ' + score + ' out of ' + (total * 100) + ' in Pattern Game.');
        return;
      }
      const r = genPatternRound(gameDifficulty);
      setHud('hudRound', (round + 1) + ' / ' + total);
      const seqHtml = r.seq.map(v => r.isShape
        ? '<span class="pattern-tile" style="color:' + v[1] + '">' + v[0] + '</span>'
        : '<span class="pattern-tile">' + v + '</span>').join('<span class="pattern-sep">,</span>') +
        '<span class="pattern-sep">,</span><span class="pattern-tile pattern-q">?</span>';
      area.innerHTML = '<div class="card game-stage"><p class="game-prompt">What comes next?</p>' +
        '<div class="pattern-seq">' + seqHtml + '</div>' +
        '<div class="game-options">' +
        r.options.map((o, i) => r.isShape
          ? '<button type="button" class="game-option game-option-shape" data-i="' + i + '" style="color:' + o[1] + '" aria-label="Option ' + (i + 1) + '">' + o[0] + '</button>'
          : '<button type="button" class="game-option" data-i="' + i + '">' + o + '</button>').join('') +
        '</div><p class="game-feedback" id="gameFeedback" aria-live="polite"></p></div>';
      $$('.game-option', area).forEach(btn => {
        btn.onclick = () => {
          const chosen = r.options[Number(btn.dataset.i)];
          const correct = r.isShape ? chosen[0] === r.answer[0] : chosen === r.answer;
          $$('.game-option', area).forEach(b => { b.disabled = true; });
          btn.classList.add(correct ? 'correct' : 'wrong');
          if (correct) { score += 100; sfx.correct(); $('#gameFeedback').textContent = pick(['Correct! Sharp thinking.', 'Yes! You saw the pattern.', 'Brilliant!']); }
          else { sfx.wrong(); $('#gameFeedback').textContent = 'Not quite — the answer was ' + (r.isShape ? r.answer[0] : r.answer) + '.'; }
          setHud('hudScore', score);
          round++;
          gameLater(next, 1100);
        };
      });
    }
    next();
  }

  /* --- 3. Odd One Out --- */
  function playOdd(meta) {
    const total = 10;
    let round = 0, score = 0, startedAt = 0;
    gameShell(meta, hudItem('Round', 'hudRound', '1 / ' + total) + hudItem('Score', 'hudScore', 0));
    const area = $('#gameArea');
    function next() {
      if (round >= total) {
        awardGame('odd', score, score / 2,
          score >= 800 ? 'Eagle eyes!' : score >= 500 ? 'Sharp eyes!' : 'Good try — keep looking closely!',
          'You scored ' + score + ' out of ' + (total * 100) + ' in Odd One Out.');
        return;
      }
      const r = genOddRound(gameDifficulty);
      const cols = r.size === 9 ? 3 : 4;
      setHud('hudRound', (round + 1) + ' / ' + total);
      startedAt = Date.now();
      area.innerHTML = '<div class="card game-stage"><p class="game-prompt">Tap the one that is different</p>' +
        '<div class="odd-grid cols-' + cols + '">' +
        r.tiles.map((tile, i) => '<button type="button" class="odd-tile" data-i="' + i + '" aria-label="Tile ' + (i + 1) + '"' +
          (tile.color ? ' style="color:' + tile.color + '"' : '') + '>' + esc(tile.label) + '</button>').join('') +
        '</div><p class="game-feedback" id="gameFeedback" aria-live="polite"></p></div>';
      $$('.odd-tile', area).forEach(btn => {
        btn.onclick = () => {
          const i = Number(btn.dataset.i);
          $$('.odd-tile', area).forEach(b => { b.disabled = true; });
          const oddBtn = $('.odd-tile[data-i="' + r.oddIndex + '"]', area);
          if (oddBtn) oddBtn.classList.add('correct');
          if (i === r.oddIndex) {
            const fast = Date.now() - startedAt < 4000;
            score += fast ? 100 : 70; sfx.correct();
            $('#gameFeedback').textContent = fast ? 'Fast and correct!' : 'Correct!';
          } else {
            btn.classList.add('wrong'); sfx.wrong();
            $('#gameFeedback').textContent = 'That one was the same — the different tile is marked green.';
          }
          setHud('hudScore', score);
          round++;
          gameLater(next, 1100);
        };
      });
    }
    next();
  }

  /* --- 4. Stroop Focus --- */
  function playStroop(meta) {
    const total = 15;
    let round = 0, score = 0;
    gameShell(meta, hudItem('Round', 'hudRound', '1 / ' + total) + hudItem('Score', 'hudScore', 0));
    const area = $('#gameArea');
    function next() {
      if (round >= total) {
        awardGame('stroop', score, score / 2,
          score >= 1200 ? 'Super focus!' : score >= 800 ? 'Great focus!' : 'Good try — focus grows with practice!',
          'You scored ' + score + ' out of ' + (total * 100) + ' in Stroop Focus.');
        return;
      }
      const r = genStroopRound(gameDifficulty);
      setHud('hudRound', (round + 1) + ' / ' + total);
      area.innerHTML = '<div class="card game-stage"><p class="game-prompt">Tap the colour of the ink</p>' +
        '<div class="stroop-word" style="color:' + r.ink.hex + '">' + esc(r.word) + '</div>' +
        '<div class="game-options">' +
        r.options.map((o, i) => '<button type="button" class="game-option stroop-option" data-i="' + i + '">' +
          '<span class="stroop-dot" style="background:' + o.hex + '"></span>' + esc(o.name) + '</button>').join('') +
        '</div><p class="game-feedback" id="gameFeedback" aria-live="polite"></p></div>';
      $$('.game-option', area).forEach(btn => {
        btn.onclick = () => {
          const chosen = r.options[Number(btn.dataset.i)];
          const correct = chosen.name === r.ink.name;
          $$('.game-option', area).forEach(b => { b.disabled = true; });
          btn.classList.add(correct ? 'correct' : 'wrong');
          if (correct) { score += 100; sfx.correct(); $('#gameFeedback').textContent = pick(['Correct! You stayed focused.', 'Yes! Ink colour, not the word.', 'Sharp!']); }
          else { sfx.wrong(); $('#gameFeedback').textContent = 'The ink was ' + r.ink.name + '. Ignore the word!'; }
          setHud('hudScore', score);
          round++;
          gameLater(next, 1000);
        };
      });
    }
    next();
  }

  /* --- 5. Sequence Repeat --- */
  function playSequence(meta) {
    const pads = [
      { name: 'Blue', hex: '#4965F5', freq: 392 },
      { name: 'Green', hex: '#19C997', freq: 494 },
      { name: 'Yellow', hex: '#FFB547', freq: 587 },
      { name: 'Red', hex: '#F05252', freq: 330 }
    ];
    const startLen = gameDifficulty === 'easy' ? 3 : gameDifficulty === 'medium' ? 4 : 5;
    const flashMs = gameDifficulty === 'hard' ? 420 : 560;
    let sequence = [], input = [], round = 0, accepting = false;
    gameShell(meta, hudItem('Round', 'hudRound', 1) + hudItem('Sequence', 'hudScore', startLen) + hudItem('Status', 'hudStatus', 'Watch'));
    const area = $('#gameArea');
    area.innerHTML = '<div class="card game-stage"><p class="game-prompt" id="seqPrompt">Watch the colours...</p>' +
      '<div class="seq-grid">' +
      pads.map((pad, i) => '<button type="button" class="seq-pad" data-i="' + i + '" style="background:' + pad.hex + '" aria-label="' + pad.name + ' pad">' + pad.name + '</button>').join('') +
      '</div></div>';
    const padEls = $$('.seq-pad', area);
    function flash(i, ms) {
      const el = padEls[i];
      el.classList.add('lit');
      tone(pads[i].freq, 0, 0.25, 'sine', 0.08);
      gameLater(() => el.classList.remove('lit'), ms || 340);
    }
    function playBack() {
      accepting = false;
      setHud('hudStatus', 'Watch');
      $('#seqPrompt').textContent = 'Watch the colours...';
      sequence.forEach((padIdx, i) => gameLater(() => flash(padIdx), 500 + i * flashMs));
      gameLater(() => {
        accepting = true; input = [];
        setHud('hudStatus', 'Your turn');
        $('#seqPrompt').textContent = 'Your turn — tap the colours in order';
      }, 500 + sequence.length * flashMs + 200);
    }
    function nextRound() {
      round++;
      sequence.push(rnd(4));
      setHud('hudRound', round);
      setHud('hudScore', sequence.length);
      playBack();
    }
    padEls.forEach(btn => {
      btn.onclick = () => {
        if (!accepting) return;
        const i = Number(btn.dataset.i);
        flash(i, 260);
        input.push(i);
        const pos = input.length - 1;
        if (input[pos] !== sequence[pos]) {
          accepting = false; sfx.wrong();
          const done = round - 1;
          const score = done * 100 + Math.max(0, sequence.length - startLen) * 20;
          gameLater(() => awardGame('sequence', score, 20 + done * 12,
            done >= 6 ? 'Incredible memory!' : done >= 3 ? 'Great memory!' : 'Good try — memory grows with practice!',
            'You repeated ' + done + ' full sequence' + (done === 1 ? '' : 's') + ' and reached round ' + round + '.'), 600);
          return;
        }
        if (input.length === sequence.length) {
          accepting = false; sfx.correct();
          $('#seqPrompt').textContent = 'Perfect! Get ready for a longer sequence...';
          gameLater(nextRound, 1000);
        }
      };
    });
    for (let i = 0; i < startLen - 1; i++) sequence.push(rnd(4));
    nextRound();
  }

  /* --- 6. Math Sprint --- */
  function playMath(meta) {
    let score = 0, correct = 0, answered = 0, streak = 0, timeLeft = 60, finished = false;
    gameShell(meta, hudItem('Time', 'hudTime', '60s') + hudItem('Score', 'hudScore', 0) + hudItem('Correct', 'hudCorrect', 0));
    const area = $('#gameArea');
    gameEvery(() => {
      timeLeft--;
      setHud('hudTime', Math.max(0, timeLeft) + 's');
      if (timeLeft <= 0 && !finished) {
        finished = true;
        awardGame('math', score, score / 4,
          correct >= 25 ? 'Math sprinter!' : correct >= 15 ? 'Fast maths!' : 'Good sprint — speed comes with practice!',
          'You answered ' + correct + ' correctly out of ' + answered + ' in 60 seconds.');
      }
    }, 1000);
    function next() {
      if (finished) return;
      const q = genMathQuestion(gameDifficulty);
      area.innerHTML = '<div class="card game-stage"><p class="game-prompt">Solve it fast</p>' +
        '<div class="math-question">' + esc(q.text) + '</div>' +
        '<div class="game-options">' +
        q.options.map((o, i) => '<button type="button" class="game-option" data-i="' + i + '">' + o + '</button>').join('') +
        '</div><p class="game-feedback" id="gameFeedback" aria-live="polite"></p></div>';
      $$('.game-option', area).forEach(btn => {
        btn.onclick = () => {
          if (finished) return;
          answered++;
          const chosen = q.options[Number(btn.dataset.i)];
          if (chosen === q.answer) {
            correct++; streak++;
            score += 10 + Math.min(10, streak);
            sfx.correct();
          } else {
            streak = 0; sfx.wrong();
            btn.classList.add('wrong');
          }
          setHud('hudScore', score);
          setHud('hudCorrect', correct);
          gameLater(next, chosen === q.answer ? 120 : 450);
        };
      });
    }
    next();
  }

  // Exposed for local logic tests; harmless in the browser.
  if (typeof window !== 'undefined') {
    window.BrainyGames = { GAME_META, memoryDeck, genPatternRound, genOddRound, genStroopRound, genMathQuestion };
  }


  /* ---------------- auth & onboarding (local only) ---------------- */
  let authDraft = {};
  function showAuth(step) {
    document.body.classList.add('auth-mode');
    const card = $('#authCard');
    if (step === 'welcome') {
      card.innerHTML = '<h2>Learn. Play. Grow. </h2><p class="muted">Quizzes for Classes 1–10 — every quiz is 10 questions, 35 seconds each.</p>' +
        '<button class="btn btn-primary btn-lg btn-block" id="authGetStarted">Get Started</button>' +
        '<button class="btn btn-secondary btn-block" id="authHaveAccount">I already have a profile</button>' +
        '<button class="btn btn-ghost btn-block" id="authGuest">Continue as Guest</button>';
      $('#authGetStarted').onclick = () => showAuth('register');
      $('#authHaveAccount').onclick = () => showAuth('login');
      $('#authGuest').onclick = () => {
        state.profile = { name:'Guest Student', email:'', level:'Class 6-8', subjects:[], goals:[], guest:true };
        saveProfile(); enterApp();
      };
    } else if (step === 'login') {
      card.innerHTML = '<h2>Welcome back</h2>' +
        '<p class="muted">Your profile is saved only on this device. No password is needed.</p>' +
        '<div class="field"><label>Email</label><input class="input" id="loginEmail" type="email" placeholder="you@example.com"><small class="field-error" id="loginEmailErr"></small></div>' +
        '<button class="btn btn-primary btn-lg btn-block" id="btnLogin">Continue</button>' +
        '<div class="auth-links"><button class="link-btn" id="goRegister">Create profile</button></div>';
      $('#goRegister').onclick = () => showAuth('register');
      $('#btnLogin').onclick = () => {
        const email = $('#loginEmail').value.trim();
        $('#loginEmailErr').textContent = validEmail(email) ? '' : 'Enter a valid email address.';
        if (!validEmail(email)) return;
        if (!state.profile || state.profile.guest) {
          state.profile = { name: email.split('@')[0].replace(/[._-]+/g, ' '), email, level:'Class 6-8', subjects:[], goals:[], guest:false };
          saveProfile(); showAuth('setup');
        } else enterApp();
      };
    } else if (step === 'register') {
      card.innerHTML = '<h2>Create your profile</h2>' +
        '<p class="muted">Your profile is saved only on this device. No password is needed.</p>' +
        '<div class="field"><label>Full name</label><input class="input" id="regName" placeholder="Your name"><small class="field-error" id="regNameErr"></small></div>' +
        '<div class="field"><label>Email</label><input class="input" id="regEmail" type="email" placeholder="you@example.com"><small class="field-error" id="regEmailErr"></small></div>' +
        '<button class="btn btn-primary btn-lg btn-block" id="btnRegister">Continue</button>' +
        '<div class="auth-links"><button class="link-btn" id="goLogin">Already have a profile?</button></div>';
      $('#goLogin').onclick = () => showAuth('login');
      $('#btnRegister').onclick = () => {
        const name = $('#regName').value.trim(), email = $('#regEmail').value.trim();
        let ok = true;
        $('#regNameErr').textContent = name ? '' : 'Please enter your name.'; if (!name) ok = false;
        $('#regEmailErr').textContent = validEmail(email) ? '' : 'Enter a valid email address.'; if (!validEmail(email)) ok = false;
        if (!ok) return;
        authDraft = { name, email };
        showAuth('setup');
      };
    } else if (step === 'setup') {
      const goals = ['Improve grades', 'Exam preparation', 'Daily practice', 'Learn new topics', 'Beat my friends'];
      card.innerHTML = '<h2>Set up your learning</h2>' +
        '<div class="field"><label>Class / education level</label><select class="select" id="setupLevel">' +
        ['Class 1-5','Class 6-8','Class 9-10','College','University','Other'].map(l => '<option>' + l + '</option>').join('') + '</select></div>' +
        '<div class="field"><label>Your subjects (pick any)</label><div class="chip-row" id="setupSubjects">' +
        SUBJECTS.map(s => '<button type="button" class="chip" data-subject-chip="' + s.id + '">' + s.icon + ' ' + esc(s.name) + '</button>').join('') + '</div></div>' +
        '<div class="field"><label>Learning goals</label><div class="chip-row" id="setupGoals">' +
        goals.map(g => '<button type="button" class="chip" data-goal-chip="' + esc(g) + '">' + esc(g) + '</button>').join('') + '</div></div>' +
        '<button class="btn btn-primary btn-lg btn-block" id="btnSetupDone">Start Learning</button>' +
        '<button class="btn btn-ghost btn-block" id="btnSetupSkip">Skip for now</button>';
      $$('#setupSubjects .chip, #setupGoals .chip').forEach(c => c.onclick = () => c.classList.toggle('selected'));
      const finish = skip => {
        const base = state.profile && !state.profile.guest ? state.profile : {};
        state.profile = Object.assign({}, base, authDraft, {
          name: authDraft.name || base.name || 'Student',
          email: authDraft.email || base.email || '',
          level: $('#setupLevel').value,
          subjects: skip ? (base.subjects || []) : $$('#setupSubjects .chip.selected').map(c => c.dataset.subjectChip),
          goals: skip ? (base.goals || []) : $$('#setupGoals .chip.selected').map(c => c.dataset.goalChip),
          guest: false
        });
        saveProfile(); enterApp();
        toast('Welcome, ' + state.profile.name + '!', 'success');
      };
      $('#btnSetupDone').onclick = () => finish(false);
      $('#btnSetupSkip').onclick = () => finish(true);
    }
  }
  const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  function enterApp() {
    document.body.classList.remove('auth-mode');
    navigate('dashboard');
  }
  function logout() {
    stopTimer(); state.currentQuiz = null;
    state.profile = { name: 'Guest Student', email: '', level: 'Class 6-8', subjects: [], goals: [], guest: true };
    saveProfile(); updateChrome(); navigate('dashboard');
    toast('Profile reset to Guest. Your progress stays saved on this device.');
  }

  /* ---------------- theme ---------------- */
  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    store.setRaw('eduquiz-theme', theme);
  }

  /* ---------------- init & bindings ---------------- */
  async function init() {
    applyLanguage();
    seedNotifications();
    // static bindings
    $$('.nav-item, .bottom-nav-item').forEach(b => b.onclick = () => navigate(b.dataset.nav));
    $('#btnSidebar').onclick = () => {
      if (window.innerWidth <= 768) document.body.classList.toggle('sidebar-open');
      else document.body.classList.toggle('sidebar-collapsed');
    };
    $('#btnTheme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    const soundBtn = $('#btnSound');
    if (soundBtn) { soundBtn.classList.toggle('sound-off', !state.soundOn); soundBtn.setAttribute('aria-pressed', String(state.soundOn));
      soundBtn.onclick = () => { setSound(!state.soundOn); toast(state.soundOn ? 'Sound on' : 'Sound off'); }; }
    document.addEventListener('pointerdown', () => ensureAudio(), { once: true });
    document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.classList.contains('option-card') && b.id !== 'btnSound') sfx.click(); });
    $('#btnNotifications').onclick = e => {
      e.stopPropagation();
      const panel = $('#notifPanel');
      panel.hidden = !panel.hidden;
      panel.classList.toggle('open', !panel.hidden);
      if (!panel.hidden) renderNotifications();
    };
    $('#btnMarkAllRead').onclick = () => {
      (state.notifications || []).forEach(n => n.read = true);
      saveNotifications(); renderNotifications(); updateChrome();
    };
    $('#profileMenuBtn').onclick = e => {
      e.stopPropagation();
      const dd = $('#profileDropdown');
      dd.hidden = !dd.hidden;
      dd.classList.toggle('open', !dd.hidden);
    };
    $$('[data-profile-action]').forEach(b => b.onclick = () => {
      const a = b.dataset.profileAction;
      if (a === 'logout') logout(); else navigate(a);
    });
    document.addEventListener('click', e => {
      if (!e.target.closest('#notifPanel') && !e.target.closest('#btnNotifications')) { $('#notifPanel').hidden = true; $('#notifPanel').classList.remove('open'); }
      if (!e.target.closest('#profileDropdown') && !e.target.closest('#profileMenuBtn')) { $('#profileDropdown').hidden = true; $('#profileDropdown').classList.remove('open'); }
      if (e.target.id === 'modalOverlay') closeModal();
    });
    $('#globalSearch').addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        state.explore.query = e.target.value;
        const es = $('#exploreSearch'); if (es) es.value = e.target.value;
        navigate('explore');
      }
    });
    const es = $('#exploreSearch');
    if (es) es.addEventListener('input', () => { state.explore.query = es.value; renderExplore(); });
    const esf = $('#exploreSubjectFilter');
    if (esf) esf.onchange = () => { state.explore.subject = esf.value; renderExplore(); };
    const edf = $('#exploreDiffFilter');
    if (edf) edf.onchange = () => { state.explore.difficulty = edf.value; renderExplore(); };
    const bgl = $('#btnGridList');
    if (bgl) bgl.onclick = () => { state.explore.listView = !state.explore.listView; renderExplore(); };
    $$('[data-learn-tab]').forEach(b => b.onclick = () => { state.learnTab = b.dataset.learnTab; renderLearning(); });
    $$('[data-lb-tab]').forEach(b => b.onclick = () => { state.lbTab = b.dataset.lbTab; renderLeaderboard(); });
    $('#btnBookmarkQ').onclick = () => {
      const q = state.currentQuiz; if (!q) return;
      const question = q.questions[q.index], a = q.answers[q.index];
      if (state.bookmarks.some(b => b.id === question.id)) {
        state.bookmarks = state.bookmarks.filter(b => b.id !== question.id);
        toast('Removed from saved.');
      } else {
        state.bookmarks.unshift({ id: question.id, question: question.question, answer: a.correctOptionText || null, savedAt: new Date().toISOString() });
        toast('Saved for revision', 'success');
        checkAchievements();
      }
      saveProgress(); renderQuestion();
    };
    const fiftyBtn = $('#btnFifty'); if (fiftyBtn) fiftyBtn.onclick = useFiftyFifty;
    const hintBtn = $('#btnHint'); if (hintBtn) hintBtn.onclick = useHint;
    const helpBtn = $('#btnHelpContact');
    if (helpBtn) helpBtn.onclick = () => toast('Thanks! Ask your teacher for help, or try the FAQ above.', 'success');
    document.addEventListener('keydown', e => {
      if (currentView !== 'quiz' || !state.currentQuiz) return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= 4) {
        const a = state.currentQuiz.answers[state.currentQuiz.index];
        if (!a.locked) selectOption(n - 1);
      }
      if (e.key.toLowerCase() === 'f') useFiftyFifty();
      if (e.key.toLowerCase() === 'h') useHint();
    });

    // data
    $('#dashStats').innerHTML = skeletonCards(4);
    try {
      const [cats, cards, notes] = await Promise.all([
        QuizAPI.fetchCategories(), QuizAPI.fetchFlashcards(), QuizAPI.fetchNotes()
      ]);
      if (cats.success) state.categories = cats.categories;
      if (cards.success) state.flashcards = cards.flashcards;
      if (notes.success) state.notes = notes.notes;
    } catch (e) { toast('Could not load data — check your connection.', 'error'); }
    buildCatalog();
    if (!state.profile) {
      state.profile = { name: 'Guest Student', email: '', level: 'Class 6-8', subjects: [], goals: [], guest: true };
      saveProfile();
    }
    updateChrome();
    enterApp();
  }
  document.addEventListener('DOMContentLoaded', init);
})();
