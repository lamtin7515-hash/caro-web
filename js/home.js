(function () {
  const { Config, Storage } = window.CaroApp;

  const modal = document.getElementById("setup-modal");
  const modalTitle = document.getElementById("modal-title");
  const setupForm = document.getElementById("setup-form");
  const formPvp = document.getElementById("form-pvp");
  const formPve = document.getElementById("form-pve");
  const formTournament = document.getElementById("form-tournament");
  const tourPlayersList = document.getElementById("tour-players-list");
  const resumeTourBtn = document.getElementById("btn-resume-tournament");

  let selectedMode = "pve";

  function getCurrentLevel() {
    const stats = Storage.getStats();
    return Math.min(Config.MAX_LEVEL, Math.floor(stats.win / Config.WINS_PER_LEVEL) + 1);
  }

  // Hiển thị tiến trình 10 cấp độ & Thắng / Thua / Hòa
  function renderProgress() {
    const stats = Storage.getStats();
    const level = getCurrentLevel();
    const isMax = level >= Config.MAX_LEVEL;
    const remainder = stats.win % Config.WINS_PER_LEVEL;
    const percent = isMax ? 100 : Math.max(12, Math.round((remainder / Config.WINS_PER_LEVEL) * 100));

    document.getElementById("level-text").textContent = `Cấp độ (${level}/${Config.MAX_LEVEL})`;
    document.getElementById("level-badge").textContent = level;
    document.getElementById("level-fill").style.width = `${percent}%`;
    document.getElementById("stat-win").textContent = stats.win;
    document.getElementById("stat-loss").textContent = stats.loss;
    document.getElementById("stat-draw").textContent = stats.draw;

    const existingTour = Storage.getTournament();
    if (existingTour && !existingTour.finished) {
      resumeTourBtn.classList.remove("hidden");
    } else {
      resumeTourBtn.classList.add("hidden");
    }
  }

  function addTournamentPlayerInput(defaultValue = "") {
    const count = tourPlayersList.children.length;
    if (count >= 8) return;

    const row = document.createElement("div");
    row.className = "tour-player-row";

    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 20;
    input.required = true;
    input.placeholder = `Tên người chơi ${count + 1}`;
    input.value = defaultValue;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn-remove-player";
    removeBtn.textContent = "×";
    removeBtn.title = "Xóa người chơi này";
    removeBtn.addEventListener("click", () => {
      if (tourPlayersList.children.length > 3) {
        row.remove();
      }
    });

    row.appendChild(input);
    row.appendChild(removeBtn);
    tourPlayersList.appendChild(row);
  }

  function initTournamentInputs() {
    tourPlayersList.innerHTML = "";
    ["Tín", "Nhi", "Người chơi 3", "Người chơi 4"].forEach((name) =>
      addTournamentPlayerInput(name)
    );
  }

  function openSetupModal(mode) {
    selectedMode = mode;
    formPvp.classList.add("hidden");
    formPve.classList.add("hidden");
    formTournament.classList.add("hidden");

    setupForm.querySelectorAll("input").forEach((inp) => (inp.disabled = true));

    if (mode === "pvp") {
      modalTitle.textContent = "Chơi với một người bạn";
      formPvp.classList.remove("hidden");
      formPvp.querySelectorAll("input").forEach((inp) => (inp.disabled = false));
    } else if (mode === "pve") {
      modalTitle.textContent = "Chơi với robot";
      formPve.classList.remove("hidden");
      formPve.querySelectorAll("input").forEach((inp) => (inp.disabled = false));
      // Tự động chọn độ khó tương ứng cấp độ tiến trình hiện tại (1..10)
      document.getElementById("pve-difficulty").value = String(getCurrentLevel());
    } else if (mode === "tournament") {
      modalTitle.textContent = "Tạo giải đấu mới";
      formTournament.classList.remove("hidden");
      if (tourPlayersList.children.length === 0) initTournamentInputs();
      formTournament.querySelectorAll("input").forEach((inp) => (inp.disabled = false));
    }

    modal.classList.remove("hidden");
  }

  function closeModal() {
    modal.classList.add("hidden");
  }

  function buildTournament(name, format, playerNames) {
    const players = playerNames.map((pName) => ({
      name: pName,
      played: 0,
      win: 0,
      draw: 0,
      loss: 0,
      points: 0
    }));

    const matches = [];
    if (format === "round_robin") {
      for (let i = 0; i < playerNames.length; i++) {
        for (let j = i + 1; j < playerNames.length; j++) {
          matches.push({ playerX: playerNames[i], playerO: playerNames[j], winner: null });
        }
      }
    } else {
      for (let i = 0; i < playerNames.length; i += 2) {
        if (i + 1 < playerNames.length) {
          matches.push({ playerX: playerNames[i], playerO: playerNames[i + 1], winner: null });
        }
      }
    }

    return {
      name,
      format,
      players,
      matches,
      currentMatchIndex: 0,
      finished: false,
      champion: null
    };
  }

  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      openSetupModal(btn.dataset.mode);
    });
  });

  document.getElementById("btn-close-modal").addEventListener("click", closeModal);
  document.getElementById("btn-cancel-modal").addEventListener("click", closeModal);
  document.getElementById("btn-add-player").addEventListener("click", () => addTournamentPlayerInput(""));

  resumeTourBtn.addEventListener("click", () => {
    const tour = Storage.getTournament();
    if (!tour || tour.finished) return;
    const match = tour.matches[tour.currentMatchIndex];
    Storage.saveSession({
      mode: "tournament",
      playerX: match.playerX,
      playerO: match.playerO,
      scores: { X: 0, O: 0 }
    });
    window.location.href = "game.html";
  });

  document.getElementById("btn-reset-stats").addEventListener("click", () => {
    Storage.saveStats({ win: 0, loss: 0, draw: 0 });
    renderProgress();
  });

  setupForm.addEventListener("submit", (e) => {
    e.preventDefault();

    if (selectedMode === "pvp") {
      const pX = document.getElementById("pvp-player-x").value.trim() || "Tín";
      const pO = document.getElementById("pvp-player-o").value.trim() || "Nhi";
      Storage.saveSession({
        mode: "pvp",
        playerX: pX,
        playerO: pO,
        randomSide: document.getElementById("pvp-side").value === "random",
        scores: { X: 0, O: 0 }
      });
      window.location.href = "game.html";
    } else if (selectedMode === "pve") {
      const pName = document.getElementById("pve-player-name").value.trim() || "Tín";
      const diff = Storage.normalizeDifficulty(document.getElementById("pve-difficulty").value);
      const side = document.getElementById("pve-side").value; // random | X | O
      const robotName = `Robot (Cấp ${diff})`;
      const humanIsO = side === "O";
      Storage.saveSession({
        mode: "pve",
        playerX: humanIsO ? robotName : pName,
        playerO: humanIsO ? pName : robotName,
        aiPlayer: humanIsO ? "X" : "O",
        randomSide: side === "random",
        difficulty: diff,
        scores: { X: 0, O: 0 }
      });
      window.location.href = "game.html";
    } else if (selectedMode === "tournament") {
      const tourName = document.getElementById("tour-name").value.trim() || "Giải Caro 20×20";
      const format = document.getElementById("tour-format").value;
      const inputs = Array.from(tourPlayersList.querySelectorAll("input"));
      const names = inputs.map((inp, idx) => inp.value.trim() || `Người chơi ${idx + 1}`);

      const tournament = buildTournament(tourName, format, names);
      Storage.saveTournament(tournament);

      const firstMatch = tournament.matches[0];
      Storage.saveSession({
        mode: "tournament",
        playerX: firstMatch.playerX,
        playerO: firstMatch.playerO,
        scores: { X: 0, O: 0 }
      });
      window.location.href = "game.html";
    }
  });

  renderProgress();
})();