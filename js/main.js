(function () {
  const { Config, Audio, GameLogic, AI, UI } = window.CaroApp;

  const modeSelect = document.getElementById("mode-select");
  const difficultySelect = document.getElementById("difficulty-select");
  const difficultyWrapper = document.getElementById("difficulty-wrapper");
  const twoTapToggle = document.getElementById("two-tap-toggle");
  const soundToggle = document.getElementById("sound-toggle");

  let isAiThinking = false;
  let scores = loadScores();

  // Tự động bật chế độ xác nhận 2 chạm trên màn hình điện thoại để tránh bấm nhầm
  if (window.innerWidth <= 768) {
    twoTapToggle.checked = true;
  }

  function loadScores() {
    try {
      const saved = JSON.parse(localStorage.getItem(Config.STORAGE_SCORE_KEY));
      if (saved && typeof saved.X === "number" && typeof saved.O === "number") {
        return saved;
      }
    } catch (e) {}
    return { X: 0, O: 0 };
  }

  function saveScores() {
    try {
      localStorage.setItem(Config.STORAGE_SCORE_KEY, JSON.stringify(scores));
    } catch (e) {}
  }

  function resetScores() {
    scores = { X: 0, O: 0 };
    saveScores();
    UI.updateScores(scores);
  }

  function startNewGame() {
    isAiThinking = false;
    GameLogic.reset();
    UI.hideResult();
    UI.render();
    UI.centerBoard();
  }

  function handleWinOrDraw(result) {
    if (result.status === "WIN") {
      scores[result.player] += 1;
      saveScores();
      UI.updateScores(scores);
      Audio.playWin();
      const label =
        modeSelect.value === "pve" && result.player === "O"
          ? "Máy (O) đã chiến thắng!"
          : `Người chơi ${result.player} chiến thắng!`;
      UI.showResult(label);
    } else if (result.status === "DRAW") {
      UI.showResult("Hòa cờ! Bàn cờ đã kín.");
    }
  }

  function executeMove(row, col) {
    const result = GameLogic.makeMove(row, col);
    if (!result.valid) return;

    Audio.playMove(result.player);
    UI.render();

    if (result.status !== "CONTINUE") {
      handleWinOrDraw(result);
      return;
    }

    // Nếu đang ở chế độ Đấu với Máy và tới lượt O
    if (modeSelect.value === "pve" && GameLogic.getCurrentPlayer() === Config.PLAYER_O) {
      isAiThinking = true;
      setTimeout(() => {
        const aiMove = AI.getBestMove(GameLogic.getBoard(), difficultySelect.value);
        const aiResult = GameLogic.makeMove(aiMove.r, aiMove.c);
        isAiThinking = false;

        if (aiResult.valid) {
          Audio.playMove(aiResult.player);
          UI.render();
          UI.scrollToCellIfNeeded(aiMove.r, aiMove.c);

          if (aiResult.status !== "CONTINUE") {
            handleWinOrDraw(aiResult);
          }
        }
      }, 220);
    }
  }

  function handleCellClick(row, col) {
    if (isAiThinking || GameLogic.isGameOver()) return;
    if (GameLogic.getBoard()[row][col] !== null) return;

    // Xử lý xác nhận 2 chạm trên điện thoại
    if (twoTapToggle.checked) {
      const preview = UI.getPreview();
      if (!preview || preview.r !== row || preview.c !== col) {
        UI.setPreview(row, col, GameLogic.getCurrentPlayer());
        Audio.playPreview();
        return;
      }
    }

    executeMove(row, col);
  }

  // Gắn sự kiện các nút điều khiển
  document.getElementById("btn-new-game").addEventListener("click", startNewGame);
  document.getElementById("btn-play-again").addEventListener("click", startNewGame);
  document.getElementById("btn-close-banner").addEventListener("click", () => UI.hideResult());
  document.getElementById("btn-reset-score").addEventListener("click", resetScores);

  document.getElementById("btn-undo").addEventListener("click", () => {
    if (isAiThinking) return;
    const steps = modeSelect.value === "pve" && GameLogic.getCurrentPlayer() === Config.PLAYER_X ? 2 : 1;
    if (GameLogic.undo(steps)) {
      UI.hideResult();
      UI.render();
    }
  });

  document.getElementById("btn-zoom-in").addEventListener("click", () => UI.zoom(Config.ZOOM_STEP));
  document.getElementById("btn-zoom-out").addEventListener("click", () => UI.zoom(-Config.ZOOM_STEP));
  document.getElementById("btn-center").addEventListener("click", () => UI.centerBoard());

  modeSelect.addEventListener("change", () => {
    difficultyWrapper.style.display = modeSelect.value === "pve" ? "flex" : "none";
    resetScores();
    startNewGame();
  });

  difficultySelect.addEventListener("change", startNewGame);

  twoTapToggle.addEventListener("change", () => {
    if (!twoTapToggle.checked) UI.clearPreview();
  });

  soundToggle.addEventListener("change", () => {
    Audio.setEnabled(soundToggle.checked);
  });

  // Khởi chạy ban đầu
  UI.updateScores(scores);
  UI.initBoardDOM(handleCellClick);
  startNewGame();
})();