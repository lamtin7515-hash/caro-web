
(function () {
  const { Config, Storage, Audio, GameLogic, AI, UI } = window.CaroApp;

  const twoTapToggle = document.getElementById("two-tap-toggle");
  const soundToggle = document.getElementById("sound-toggle");
  const tournamentBar = document.getElementById("tournament-bar");
  const tourMatchInfo = document.getElementById("tour-match-info");
  const standingsModal = document.getElementById("standings-modal");

  let session = Storage.getSession();
  if (session.mode === "online") return;

  let isAiThinking = false;
  let gameToken = 0;

  function aiSymbol() {
    return session.aiPlayer === Config.PLAYER_X ? Config.PLAYER_X : Config.PLAYER_O;
  }

  function humanSymbol() {
    return aiSymbol() === Config.PLAYER_X ? Config.PLAYER_O : Config.PLAYER_X;
  }

  // Swap player names, scores, and sides.
  function swapSides() {
    const sc = session.scores || { X: 0, O: 0 };
    [session.playerX, session.playerO] = [session.playerO, session.playerX];
    session.scores = { X: sc.O, O: sc.X };
    if (session.mode === "pve") session.aiPlayer = humanSymbol();
    Storage.saveSession(session);
  }

  if (window.innerWidth <= 768) {
    twoTapToggle.checked = true;
  }

  function syncHeaderInfo() {
    UI.setPlayerNames(session.playerX, session.playerO);
    UI.updateScores(session.scores || { X: 0, O: 0 });

    if (session.mode === "tournament") {
      const tour = Storage.getTournament();
      if (tour) {
        tournamentBar.classList.remove("hidden");
        const total = tour.matches.length;
        const currentNum = Math.min(tour.currentMatchIndex + 1, total);
        tourMatchInfo.textContent = `🏆 ${tour.name} • Trận ${currentNum}/${total}`;
      }
    } else {
      tournamentBar.classList.add("hidden");
    }
  }

  function resetScores() {
    session.scores = { X: 0, O: 0 };
    Storage.saveSession(session);
    UI.updateScores(session.scores);
  }

  function startNewGame() {
    gameToken++;
    isAiThinking = false;
    GameLogic.reset();
    UI.hideResult();

    if (
      session.randomSide &&
      (session.mode === "pvp" || session.mode === "pve") &&
      Math.random() < 0.5
    ) {
      swapSides();
    }

    syncHeaderInfo();
    UI.render();
    UI.centerBoard();
    scheduleAiMove();
  }

  function updateHomeStats(result) {
    if (session.mode !== "pve") return;

    const stats = Storage.getStats();

    if (result.status === "DRAW") {
      stats.draw += 1;
    } else if (result.status === "WIN") {
      if (result.player === humanSymbol()) stats.win += 1;
      else stats.loss += 1;
    }

    Storage.saveStats(stats);
  }

  function recordTournamentMatch(result) {
    const tour = Storage.getTournament();
    if (!tour || tour.finished) return null;

    const match = tour.matches[tour.currentMatchIndex];
    const pX = tour.players.find((p) => p.name === match.playerX);
    const pO = tour.players.find((p) => p.name === match.playerO);

    if (pX) pX.played += 1;
    if (pO) pO.played += 1;

    if (result.status === "WIN") {
      const winnerName = result.player === "X" ? match.playerX : match.playerO;
      match.winner = winnerName;

      if (result.player === "X" && pX) {
        pX.win += 1;
        pX.points += 3;
        if (pO) pO.loss += 1;
      } else if (result.player === "O" && pO) {
        pO.win += 1;
        pO.points += 3;
        if (pX) pX.loss += 1;
      }
    } else {
      match.winner = "DRAW";

      if (pX) {
        pX.draw += 1;
        pX.points += 1;
      }

      if (pO) {
        pO.draw += 1;
        pO.points += 1;
      }
    }

    if (
      tour.format === "knockout" &&
      tour.currentMatchIndex === tour.matches.length - 1
    ) {
      const roundWinners = tour.matches
        .slice(Math.max(0, tour.matches.length - Math.ceil(tour.players.length / 2)))
        .map((m) => (m.winner === "DRAW" ? m.playerX : m.winner));

      if (roundWinners.length >= 2) {
        for (let i = 0; i < roundWinners.length; i += 2) {
          if (i + 1 < roundWinners.length) {
            tour.matches.push({
              playerX: roundWinners[i],
              playerO: roundWinners[i + 1],
              winner: null
            });
          }
        }
      }
    }

    tour.currentMatchIndex += 1;

    if (tour.currentMatchIndex >= tour.matches.length) {
      tour.finished = true;
      const sorted = [...tour.players].sort(
        (a, b) => b.points - a.points || b.win - a.win
      );
      tour.champion = sorted[0]?.name || "";
    }

    Storage.saveTournament(tour);
    return tour;
  }

  function handleWinOrDraw(result) {
    updateHomeStats(result);

    if (result.status === "WIN") {
      session.scores[result.player] += 1;
      Storage.saveSession(session);
      UI.updateScores(session.scores);
      Audio.playWin();

      const winnerName =
        result.player === "X" ? session.playerX : session.playerO;

      if (session.mode === "tournament") {
        const tour = recordTournamentMatch(result);

        if (tour && tour.finished) {
          UI.showResult(
            `🏆 ${winnerName} thắng! Nhà vô địch giải: ${tour.champion}`,
            "Xem bảng xếp hạng"
          );
        } else {
          UI.showResult(`🎉 ${winnerName} thắng trận này!`, "Trận tiếp theo");
        }
      } else {
        UI.showResult(
          `🎉 ${winnerName} (${result.player}) chiến thắng!`,
          "Chơi ván mới"
        );
      }
    } else if (result.status === "DRAW") {
      if (session.mode === "tournament") {
        const tour = recordTournamentMatch(result);
        UI.showResult(
          "Hòa cờ!",
          tour && tour.finished ? "Xem bảng xếp hạng" : "Trận tiếp theo"
        );
      } else {
        UI.showResult("Hòa cờ! Bàn cờ đã kín.", "Chơi ván mới");
      }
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

    scheduleAiMove();
  }

  function scheduleAiMove() {
    if (session.mode !== "pve" || GameLogic.isGameOver()) return;
    if (GameLogic.getCurrentPlayer() !== aiSymbol()) return;

    const token = gameToken;
    isAiThinking = true;

    setTimeout(() => {
      if (token !== gameToken) return;

      const aiMove = AI.getBestMove(
        GameLogic.getBoard(),
        session.difficulty || 1,
        aiSymbol()
      );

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

  function handleCellClick(row, col) {
    if (isAiThinking || GameLogic.isGameOver()) return;
    if (GameLogic.getBoard()[row][col] !== null) return;

    if (
      session.mode === "pve" &&
      GameLogic.getCurrentPlayer() !== humanSymbol()
    ) {
      return;
    }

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

  function openStandingsModal() {
    const tour = Storage.getTournament();
    if (!tour) return;

    document.getElementById("standings-title").textContent = `🏆 ${tour.name}`;

    const sorted = [...tour.players].sort(
      (a, b) => b.points - a.points || b.win - a.win
    );

    let html = `
      <table class="standings-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Người chơi</th>
            <th>Trận</th>
            <th>Thắng</th>
            <th>Hòa</th>
            <th>Điểm</th>
          </tr>
        </thead>
        <tbody>
    `;

    sorted.forEach((p, idx) => {
      html += `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${p.name}</strong></td>
          <td>${p.played}</td>
          <td>${p.win}</td>
          <td>${p.draw}</td>
          <td><strong>${p.points}</strong></td>
        </tr>
      `;
    });

    html += "</tbody></table>";

    if (tour.finished) {
      html += `<p style="margin-top:12px;font-weight:700;color:#0d9488;">👑 Vô địch: ${tour.champion}</p>`;
    }

    document.getElementById("standings-content").innerHTML = html;
    standingsModal.classList.remove("hidden");
  }

  document.getElementById("btn-back-home").addEventListener("click", () => {
    window.location.href = "index.html";
  });

  document.getElementById("btn-reset-score").addEventListener("click", resetScores);
  document.getElementById("btn-new-game").addEventListener("click", startNewGame);
  document.getElementById("btn-close-banner").addEventListener("click", () => UI.hideResult());

  document.getElementById("btn-next-action").addEventListener("click", () => {
    if (session.mode === "tournament") {
      const tour = Storage.getTournament();

      if (tour && !tour.finished) {
        const nextMatch = tour.matches[tour.currentMatchIndex];

        session.playerX = nextMatch.playerX;
        session.playerO = nextMatch.playerO;
        session.scores = { X: 0, O: 0 };

        Storage.saveSession(session);
        syncHeaderInfo();
        startNewGame();
      } else {
        UI.hideResult();
        openStandingsModal();
      }
    } else {
      startNewGame();
    }
  });

  document.getElementById("btn-undo").addEventListener("click", () => {
    if (isAiThinking) return;

    if (session.mode === "pve") {
      const human = humanSymbol();
      const minLen = aiSymbol() === Config.PLAYER_X ? 1 : 0;

      if (GameLogic.getMoveHistory().length <= minLen) return;

      do {
        GameLogic.undo(1);
      } while (
        GameLogic.getCurrentPlayer() !== human &&
        GameLogic.getMoveHistory().length > minLen
      );
    } else if (!GameLogic.undo(1)) {
      return;
    }

    UI.hideResult();
    UI.render();
  });

  document.getElementById("btn-zoom-in").addEventListener("click", () => UI.zoom(Config.ZOOM_STEP));
  document.getElementById("btn-zoom-out").addEventListener("click", () => UI.zoom(-Config.ZOOM_STEP));
  document.getElementById("btn-center").addEventListener("click", () => UI.centerBoard());

  document.getElementById("btn-tour-standings").addEventListener("click", openStandingsModal);
  document.getElementById("btn-close-standings").addEventListener("click", () => standingsModal.classList.add("hidden"));
  document.getElementById("btn-ok-standings").addEventListener("click", () => standingsModal.classList.add("hidden"));

  twoTapToggle.addEventListener("change", () => {
    if (!twoTapToggle.checked) UI.clearPreview();
  });

  soundToggle.addEventListener("change", () => {
    Audio.setEnabled(soundToggle.checked);
  });

  syncHeaderInfo();
  UI.initBoardDOM(handleCellClick);
  startNewGame();
})();
