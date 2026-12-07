window.CaroApp = window.CaroApp || {};

window.CaroApp.Storage = (function () {
  const { KEYS, MAX_LEVEL } = window.CaroApp.Config;

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  function normalizeDifficulty(diff) {
    if (diff === "easy") return 2;
    if (diff === "medium") return 5;
    if (diff === "hard") return 8;
    const num = parseInt(diff, 10);
    if (Number.isNaN(num)) return 1;
    return Math.min(MAX_LEVEL, Math.max(1, num));
  }

  return {
    normalizeDifficulty,
    getSession() {
      const session = readJSON(KEYS.SESSION, {
        mode: "pve",
        playerX: "Tín",
        playerO: "Robot (Cấp 1)",
        difficulty: 1,
        aiPlayer: "O",
        randomSide: false,
        scores: { X: 0, O: 0 }
      });
      session.difficulty = normalizeDifficulty(session.difficulty);
      session.aiPlayer = session.aiPlayer === "X" ? "X" : "O";
      session.randomSide = Boolean(session.randomSide);
      return session;
    },
    saveSession(session) {
      if (session && session.difficulty !== undefined) {
        session.difficulty = normalizeDifficulty(session.difficulty);
      }
      writeJSON(KEYS.SESSION, session);
    },
    getStats() {
      return readJSON(KEYS.STATS, { win: 0, loss: 0, draw: 0 });
    },
    saveStats(stats) {
      writeJSON(KEYS.STATS, stats);
    },
    getTournament() {
      return readJSON(KEYS.TOURNAMENT, null);
    },
    saveTournament(tournament) {
      writeJSON(KEYS.TOURNAMENT, tournament);
    },
    clearTournament() {
      try {
        localStorage.removeItem(KEYS.TOURNAMENT);
      } catch (e) {}
    }
  };
})();