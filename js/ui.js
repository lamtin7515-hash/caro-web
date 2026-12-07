window.CaroApp = window.CaroApp || {};

window.CaroApp.UI = (function () {
  const Config = window.CaroApp.Config;
  const GameLogic = window.CaroApp.GameLogic;

  const topPanelEl = document.getElementById("top-panel");
  const viewportEl = document.getElementById("board-viewport");
  const boardEl = document.getElementById("board");
  const turnIndicatorEl = document.getElementById("turn-indicator");
  const scoreXEl = document.getElementById("score-x");
  const scoreOEl = document.getElementById("score-o");
  const nameXEl = document.getElementById("name-x");
  const nameOEl = document.getElementById("name-o");
  const undoBtn = document.getElementById("btn-undo");
  const resultBannerEl = document.getElementById("result-banner");
  const resultTextEl = document.getElementById("result-text");

  let cellElements = [];
  let cellSize = window.innerWidth <= 768
    ? Config.DEFAULT_CELL_SIZE_MOBILE
    : Config.DEFAULT_CELL_SIZE_DESKTOP;
  let previewCell = null;
  let playerNames = { X: "Người chơi X", O: "Người chơi O" };

  function setPlayerNames(nameX, nameO) {
    playerNames = { X: nameX, O: nameO };
    nameXEl.textContent = nameX;
    nameOEl.textContent = nameO;
  }

  function initBoardDOM(onCellClick) {
    boardEl.innerHTML = "";
    cellElements = Array.from({ length: Config.BOARD_SIZE }, () => []);

    const fragment = document.createDocumentFragment();
    for (let r = 0; r < Config.BOARD_SIZE; r++) {
      for (let c = 0; c < Config.BOARD_SIZE; c++) {
        const cell = document.createElement("div");
        cell.className = "cell";
        cell.dataset.row = r;
        cell.dataset.col = c;
        cell.setAttribute("role", "gridcell");
        cell.addEventListener("click", () => onCellClick(r, c));

        cellElements[r][c] = cell;
        fragment.appendChild(cell);
      }
    }
    boardEl.appendChild(fragment);
    applyCellSize();
  }

  function applyCellSize() {
    document.documentElement.style.setProperty("--board-size", Config.BOARD_SIZE);
    // Đặt số cột/hàng trực tiếp bằng JS để không phụ thuộc CSS cũ bị cache
    const tpl = `repeat(${Config.BOARD_SIZE}, var(--cell-size))`;
    boardEl.style.gridTemplateColumns = tpl;
    boardEl.style.gridTemplateRows = tpl;
    document.documentElement.style.setProperty("--cell-size", `${cellSize}px`);
  }

  function zoom(delta) {
    cellSize = Math.min(Config.MAX_CELL_SIZE, Math.max(Config.MIN_CELL_SIZE, cellSize + delta));
    applyCellSize();
  }

  function centerBoard() {
    if (viewportEl) {
      const targetLeft = (boardEl.offsetWidth - viewportEl.clientWidth) / 2;
      viewportEl.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: "smooth"
      });
    }

    const boardRect = boardEl.getBoundingClientRect();
    const topPanelHeight = topPanelEl ? topPanelEl.offsetHeight : 0;
    const boardCenterY = window.scrollY + boardRect.top + boardRect.height / 2;
    const availableHeight = window.innerHeight - topPanelHeight;

    window.scrollTo({
      top: Math.max(0, boardCenterY - (topPanelHeight + availableHeight / 2)),
      behavior: "smooth"
    });
  }

  function scrollToCellIfNeeded(row, col) {
    const cell = cellElements[row]?.[col];
    if (!cell) return;

    const cellRect = cell.getBoundingClientRect();
    const boardRect = boardEl.getBoundingClientRect();
    const topPanelHeight = topPanelEl ? topPanelEl.offsetHeight : 0;
    const padding = 40;

    if (viewportEl && (cellRect.left < padding || cellRect.right > window.innerWidth - padding)) {
      const cellCenterRelX = (cellRect.left - boardRect.left) + cellRect.width / 2;
      const targetLeft = (boardEl.offsetLeft + cellCenterRelX) - viewportEl.clientWidth / 2;
      viewportEl.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: "smooth"
      });
    }

    if (cellRect.top < topPanelHeight + padding || cellRect.bottom > window.innerHeight - padding) {
      const cellCenterY = window.scrollY + cellRect.top + cellRect.height / 2;
      const availableHeight = window.innerHeight - topPanelHeight;

      window.scrollTo({
        top: Math.max(0, cellCenterY - (topPanelHeight + availableHeight / 2)),
        behavior: "smooth"
      });
    }
  }

  function clearPreview() {
    if (previewCell) {
      const el = cellElements[previewCell.r]?.[previewCell.c];
      if (el) el.classList.remove("preview", "preview-x", "preview-o");
      previewCell = null;
    }
  }

  function setPreview(row, col, player) {
    clearPreview();
    const el = cellElements[row]?.[col];
    if (!el) return;
    previewCell = { r: row, c: col };
    el.classList.add("preview", player === "X" ? "preview-x" : "preview-o");
  }

  function render() {
    clearPreview();
    const board = GameLogic.getBoard();
    const lastMove = GameLogic.getLastMove();
    const winCells = GameLogic.getWinningCells();
    const winSet = new Set(winCells.map((item) => `${item.r},${item.c}`));

    for (let r = 0; r < Config.BOARD_SIZE; r++) {
      for (let c = 0; c < Config.BOARD_SIZE; c++) {
        const cell = cellElements[r][c];
        const val = board[r][c];

        cell.className = "cell";
        cell.textContent = val || "";

        if (val) cell.classList.add("occupied", val.toLowerCase());
        if (lastMove && lastMove.r === r && lastMove.c === c) cell.classList.add("last-move");
        if (winSet.has(`${r},${c}`)) cell.classList.add("win");
      }
    }

    const current = GameLogic.getCurrentPlayer();
    const currentName = playerNames[current] || current;
    turnIndicatorEl.className = `turn-pill turn-${current.toLowerCase()}`;
    turnIndicatorEl.innerHTML = `Lượt: <strong>${currentName}</strong> (${current})`;
    undoBtn.disabled = GameLogic.getMoveHistory().length === 0;
  }

  function updateScores(scores) {
    scoreXEl.textContent = scores.X;
    scoreOEl.textContent = scores.O;
  }

  function showResult(message, nextButtonText = "Chơi ván mới") {
    resultTextEl.textContent = message;
    document.getElementById("btn-next-action").textContent = nextButtonText;
    resultBannerEl.classList.remove("hidden");
  }

  function hideResult() {
    resultBannerEl.classList.add("hidden");
  }

  return {
    setPlayerNames,
    initBoardDOM,
    render,
    zoom,
    centerBoard,
    scrollToCellIfNeeded,
    setPreview,
    clearPreview,
    getPreview: () => previewCell,
    updateScores,
    showResult,
    hideResult
  };
})();