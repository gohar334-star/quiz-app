/**
 * API Service Client Module
 * Handles API fetch requests between the frontend and Node.js Express backend.
 */

const API_BASE_URL = '/api';

const QuizAPI = {
  /**
   * Fetch all available quiz categories and sub-chapters
   */
  async fetchCategories() {
    try {
      const response = await fetch(`${API_BASE_URL}/categories`);
      if (!response.ok) throw new Error('Failed to fetch categories');
      return await response.json();
    } catch (error) {
      console.error('QuizAPI Error [fetchCategories]:', error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Fetch quiz questions with filtering (categoryId, chapterId, difficulty, count)
   */
  async fetchQuiz(params) {
    try {
      let queryStr = '';
      if (typeof params === 'string') {
        queryStr = `categoryId=${params}`;
      } else if (params && typeof params === 'object') {
        const query = new URLSearchParams();
        if (params.categoryId) query.append('categoryId', params.categoryId);
        if (params.chapterId) query.append('chapterId', params.chapterId);
        if (params.difficulty) query.append('difficulty', params.difficulty);
        if (params.count) query.append('count', params.count);
        queryStr = query.toString();
      }

      const response = await fetch(`${API_BASE_URL}/quizzes?${queryStr}`);
      if (!response.ok) throw new Error('Failed to fetch quiz questions');
      return await response.json();
    } catch (error) {
      console.error('QuizAPI Error [fetchQuiz]:', error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Fetch study flashcards
   */
  async fetchFlashcards(categoryId = '') {
    try {
      const response = await fetch(`${API_BASE_URL}/flashcards?categoryId=${categoryId}`);
      if (!response.ok) throw new Error('Failed to fetch flashcards');
      return await response.json();
    } catch (error) {
      console.error('QuizAPI Error [fetchFlashcards]:', error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Fetch revision notes / cheat sheets
   */
  async fetchNotes(categoryId = '') {
    try {
      const response = await fetch(`${API_BASE_URL}/notes?categoryId=${categoryId}`);
      if (!response.ok) throw new Error('Failed to fetch revision notes');
      return await response.json();
    } catch (error) {
      console.error('QuizAPI Error [fetchNotes]:', error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Submit completed quiz answers for evaluation
   */
  async submitQuiz(payload) {
    try {
      const response = await fetch(`${API_BASE_URL}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error('Failed to submit quiz');
      return await response.json();
    } catch (error) {
      console.error('QuizAPI Error [submitQuiz]:', error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Generate a topic quiz LOCALLY from the app's own question bank.
   * No external API, no API key — the server matches the topic against
   * categories, chapters and question topic tags.
   */
  async generateTopicQuiz(topic, difficulty = 'mixed', count = 10) {
    try {
      const response = await fetch(`${API_BASE_URL}/generate-quiz`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, difficulty, count })
      });
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.message || 'Failed to generate topic quiz');
      }
      return await response.json();
    } catch (error) {
      console.error('QuizAPI Error [generateTopicQuiz]:', error);
      return { success: false, message: error.message };
    }
  },

  /**
   * Check one answer on the server (instant feedback without ever
   * exposing the correct answer to the client in advance)
   */
  async checkAnswer(payload) {
    try {
      const response = await fetch(`${API_BASE_URL}/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error('Failed to check answer');
      return await response.json();
    } catch (error) {
      console.error('QuizAPI Error [checkAnswer]:', error);
      return { success: false, message: error.message };
    }
  }
};
