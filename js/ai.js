window.CaroApp = window.CaroApp || {};

window.CaroApp.AI = (function () {
  const { BOARD_SIZE, WIN_LENGTH, PLAYER_X, PLAYER_O, MAX_LEVEL } = window.CaroApp.Config;
  // Máy cầm quân nào (mặc định O). Được đặt lại mỗi lần gọi getBestMove.
  let aiSide = PLAYER_O;
  let humanSide = PLAYER_X;
  const DIRECTIONS = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];

  /*
   * ===================== BẢNG 10 CẤP ĐỘ KHÓ =====================
   *
   * defenseWeight : hệ số ưu tiên phòng thủ khi chấm điểm ô
   * noise         : độ nhiễu ngẫu nhiên cộng vào điểm ô
   * forkBonus     : điểm thưởng cho thế nước đôi (tạo 2 đường nguy hiểm)
   * depth         : độ sâu tìm kiếm (1 = chỉ chấm điểm, >=2 = minimax)
   * branch        : số nước ứng viên tốt nhất được xét ở mỗi tầng minimax
   *
   * randomMove    : xác suất đi 1 nước ngẫu nhiên (đánh bừa)
   * missWin       : xác suất "không thấy" nước thắng ngay (bỏ lỡ)
   * missBlock     : xác suất "không thấy" nước phải chặn ngay (bỏ lỡ)
   * topK          : chọn ngẫu nhiên trong K nước điểm cao nhất (1 = luôn chọn tốt nhất)
   * blockFrom     : bot chỉ biết chặn khi đối thủ đã có ít nhất N quân liên tiếp
   *                 (4 = chỉ chặn khi đối thủ có 4; 3 = chặn cả ba; 2 = chặn cả hai; 0 = chặn mọi thứ)
   *
   * Cấp 1-2  : Người mới    - biết chặn ba, thỉnh thoảng đi sai hoặc bỏ lỡ
   * Cấp 3-4  : Dễ           - ít sai, bắt đầu biết chặn cả hai và tạo thế
   * Cấp 5-6  : Trung bình   - ít sai, bắt đầu biết tạo thế nước đôi
   * Cấp 7-8  : Khó         - minimax độ sâu 2
   * Cấp 9-10 : Rất khó     - minimax độ sâu 3
   */
  const LEVEL_CONFIGS = {
    1:  { defenseWeight: 0.55, noise: 260, forkBonus: 0,   depth: 1, branch: 1,  randomMove: 0.12, missWin: 0.20, missBlock: 0.40, topK: 4, blockFrom: 3 },
    2:  { defenseWeight: 0.70, noise: 180, forkBonus: 20,  depth: 1, branch: 1,  randomMove: 0.07, missWin: 0.10, missBlock: 0.25, topK: 3, blockFrom: 3 },
    3:  { defenseWeight: 0.85, noise: 110, forkBonus: 60,  depth: 1, branch: 1,  randomMove: 0.04, missWin: 0.05, missBlock: 0.14, topK: 3, blockFrom: 3 },
    4:  { defenseWeight: 0.95, noise: 60,  forkBonus: 130, depth: 1, branch: 1,  randomMove: 0.02, missWin: 0.02, missBlock: 0.08, topK: 2, blockFrom: 2 },
    5:  { defenseWeight: 1.05, noise: 22,  forkBonus: 230, depth: 1, branch: 1,  randomMove: 0,    missWin: 0,    missBlock: 0.03, topK: 2, blockFrom: 2 },
    6:  { defenseWeight: 1.12, noise: 0,   forkBonus: 350, depth: 1, branch: 1,  randomMove: 0,    missWin: 0,    missBlock: 0,    topK: 1, blockFrom: 2 },
    7:  { defenseWeight: 1.18, noise: 0,   forkBonus: 480, depth: 2, branch: 6,  randomMove: 0,    missWin: 0,    missBlock: 0,    topK: 1, blockFrom: 0 },
    8:  { defenseWeight: 1.24, noise: 0,   forkBonus: 620, depth: 2, branch: 10, randomMove: 0,    missWin: 0,    missBlock: 0,    topK: 1, blockFrom: 0 },
    9:  { defenseWeight: 1.30, noise: 0,   forkBonus: 780, depth: 3, branch: 8,  randomMove: 0,    missWin: 0,    missBlock: 0,    topK: 1, blockFrom: 0 },
    10: { defenseWeight: 1.35, noise: 0,   forkBonus: 950, depth: 3, branch: 11, randomMove: 0,    missWin: 0,    missBlock: 0,    topK: 1, blockFrom: 0 }
  };

  const ATTACK_SCORES = [0, 4, 30, 320, 4200, 150000];
  const DEFENSE_SCORES = [0, 3, 25, 290, 3800, 140000];

  function normalizeLevel(difficulty) {
    if (difficulty === "easy") return 2;
    if (difficulty === "medium") return 5;
    if (difficulty === "hard") return 8;
    const parsed = parseInt(difficulty, 10);
    if (Number.isNaN(parsed)) return 5;
    return Math.min(MAX_LEVEL, Math.max(1, parsed));
  }

  function isInside(r, c) {
    return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
  }

  function checkImmediateFive(board, row, col, player) {
    for (const [dr, dc] of DIRECTIONS) {
      let count = 1;
      let r = row + dr;
      let c = col + dc;
      while (isInside(r, c) && board[r][c] === player) {
        count++;
        r += dr;
        c += dc;
      }
      r = row - dr;
      c = col - dc;
      while (isInside(r, c) && board[r][c] === player) {
        count++;
        r -= dr;
        c -= dc;
      }
      if (count >= WIN_LENGTH) return true;
    }
    return false;
  }

  function evaluateLine(board, row, col, dr, dc, player) {
    let count = 1;
    let openEnds = 0;

    let r = row + dr;
    let c = col + dc;
    while (isInside(r, c) && board[r][c] === player) {
      count++;
      r += dr;
      c += dc;
    }
    if (isInside(r, c) && board[r][c] === null) openEnds++;

    r = row - dr;
    c = col - dc;
    while (isInside(r, c) && board[r][c] === player) {
      count++;
      r -= dr;
      c -= dc;
    }
    if (isInside(r, c) && board[r][c] === null) openEnds++;

    if (count >= WIN_LENGTH) return 5;
    if (openEnds === 0) return 0;
    return openEnds === 2 ? count + 0.45 : count;
  }

  function scoreCell(board, row, col, cfg, forPlayer = aiSide) {
    const oppPlayer = forPlayer === aiSide ? humanSide : aiSide;
    let totalScore = 0;
    let strongAttackLines = 0;
    let strongDefenseLines = 0;

    for (const [dr, dc] of DIRECTIONS) {
      const atkEval = evaluateLine(board, row, col, dr, dc, forPlayer);
      const defEval = evaluateLine(board, row, col, dr, dc, oppPlayer);

      const atkIdx = Math.min(5, Math.floor(atkEval));
      let defIdx = Math.min(5, Math.floor(defEval));

      // defIdx = (số quân đối thủ đang có trên đường) + 1.
      // Cấp thấp "không để ý" tới các đường đối thủ còn ngắn.
      if (defIdx - 1 < cfg.blockFrom) defIdx = 0;

      const atkOpen = atkEval % 1 > 0;
      const defOpen = defIdx > 0 && defEval % 1 > 0;

      if (atkIdx >= 3 && atkOpen) strongAttackLines++;
      if (defIdx >= 3 && defOpen) strongDefenseLines++;

      const atk = ATTACK_SCORES[atkIdx] * (atkOpen ? 1.55 : 1);
      const def = DEFENSE_SCORES[defIdx] * (defOpen ? 1.55 : 1);

      totalScore += atk + def * cfg.defenseWeight;
    }

    // Điểm cộng thế nước đôi (tạo 2 đường nguy hiểm hoặc vừa công vừa chặn)
    if (cfg.forkBonus > 0) {
      if (strongAttackLines >= 2) totalScore += cfg.forkBonus * 1.4;
      if (strongDefenseLines >= 2) totalScore += cfg.forkBonus * 1.25;
      if (strongAttackLines >= 1 && strongDefenseLines >= 1) totalScore += cfg.forkBonus;
    }

    const center = Math.floor(BOARD_SIZE / 2);
    const distToCenter = Math.abs(row - center) + Math.abs(col - center);
    totalScore += Math.max(0, 16 - distToCenter);

    return totalScore;
  }

  function hasNeighbor(board, row, col, radius) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = row + dr;
        const nc = col + dc;
        if (isInside(nr, nc) && board[nr][nc] !== null) return true;
      }
    }
    return false;
  }

  function getCandidates(board) {
    const candidates = [];
    let hasPieces = false;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (board[r][c] !== null) {
          hasPieces = true;
          continue;
        }
        if (hasNeighbor(board, r, c, 2)) {
          candidates.push({ r, c });
        }
      }
    }
    return { candidates, hasPieces };
  }

  function evaluateBoardState(board, cfg) {
    const { candidates } = getCandidates(board);
    let bestAi = 0;
    let bestHuman = 0;

    for (let i = 0; i < candidates.length; i++) {
      const { r, c } = candidates[i];
      const aiVal = scoreCell(board, r, c, cfg, aiSide);
      const humanVal = scoreCell(board, r, c, cfg, humanSide);
      if (aiVal > bestAi) bestAi = aiVal;
      if (humanVal > bestHuman) bestHuman = humanVal;
    }
    return bestAi - bestHuman * cfg.defenseWeight;
  }

  function minimax(board, depth, alpha, beta, isMaximizing, cfg) {
    if (depth === 0) {
      return evaluateBoardState(board, cfg);
    }

    const { candidates } = getCandidates(board);
    if (candidates.length === 0) return 0;

    const activePlayer = isMaximizing ? aiSide : humanSide;
    const scored = candidates
      .map((cell) => ({
        r: cell.r,
        c: cell.c,
        h: scoreCell(board, cell.r, cell.c, cfg, activePlayer)
      }))
      .sort((a, b) => b.h - a.h)
      .slice(0, Math.max(4, cfg.branch - 2));

    if (isMaximizing) {
      let maxEval = -Infinity;
      for (const move of scored) {
        board[move.r][move.c] = aiSide;
        let evalScore;
        if (checkImmediateFive(board, move.r, move.c, aiSide)) {
          evalScore = 1000000 + depth * 5000;
        } else {
          evalScore = minimax(board, depth - 1, alpha, beta, false, cfg);
        }
        board[move.r][move.c] = null;

        maxEval = Math.max(maxEval, evalScore);
        alpha = Math.max(alpha, evalScore);
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const move of scored) {
        board[move.r][move.c] = humanSide;
        let evalScore;
        if (checkImmediateFive(board, move.r, move.c, humanSide)) {
          evalScore = -1000000 - depth * 5000;
        } else {
          evalScore = minimax(board, depth - 1, alpha, beta, true, cfg);
        }
        board[move.r][move.c] = null;

        minEval = Math.min(minEval, evalScore);
        beta = Math.min(beta, evalScore);
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  function getBestMove(board, difficulty = 5, aiPlayer = PLAYER_O) {
    aiSide = aiPlayer;
    humanSide = aiPlayer === PLAYER_X ? PLAYER_O : PLAYER_X;
    const level = normalizeLevel(difficulty);
    const cfg = LEVEL_CONFIGS[level];
    const { candidates, hasPieces } = getCandidates(board);

    if (!hasPieces || candidates.length === 0) {
      const mid = Math.floor(BOARD_SIZE / 2);
      return { r: mid, c: mid };
    }

    const skipped = new Set(); // các ô bot "không nhìn thấy" (bỏ lỡ)
    const keyOf = (cell) => cell.r * BOARD_SIZE + cell.c;

    // 1. Nước thắng ngay lập tức (cấp thấp có thể bỏ lỡ)
    for (const cell of candidates) {
      if (checkImmediateFive(board, cell.r, cell.c, aiSide)) {
        if (Math.random() < cfg.missWin) {
          skipped.add(keyOf(cell));
          continue;
        }
        return { r: cell.r, c: cell.c };
      }
    }

    // 2. Nước chặn thua ngay lập tức (cấp thấp có thể bỏ lỡ)
    for (const cell of candidates) {
      if (checkImmediateFive(board, cell.r, cell.c, humanSide)) {
        if (Math.random() < cfg.missBlock) {
          skipped.add(keyOf(cell));
          continue;
        }
        return { r: cell.r, c: cell.c };
      }
    }

    // Loại các ô bị bỏ lỡ khỏi bước chấm điểm để bot thực sự "không thấy" chúng
    const pool = candidates.filter((cell) => !skipped.has(keyOf(cell)));
    if (pool.length === 0) {
      return { r: candidates[0].r, c: candidates[0].c };
    }

    // 3. Đánh bừa theo xác suất (cấp thấp)
    if (cfg.randomMove > 0 && Math.random() < cfg.randomMove) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      return { r: pick.r, c: pick.c };
    }

    // 4. Chấm điểm từng ô ứng viên
    const scoredCandidates = pool.map((cell) => {
      let baseScore = scoreCell(board, cell.r, cell.c, cfg, aiSide);
      if (cfg.noise > 0) {
        baseScore += (Math.random() - 0.5) * cfg.noise;
      }
      return { r: cell.r, c: cell.c, score: baseScore };
    });

    scoredCandidates.sort((a, b) => b.score - a.score);

    // Cấp 1..6: đánh theo điểm lượng giá, chọn ngẫu nhiên trong top K
    if (cfg.depth === 1) {
      const k = Math.max(1, Math.min(cfg.topK, scoredCandidates.length));
      const pick = scoredCandidates[Math.floor(Math.random() * k)];
      return { r: pick.r, c: pick.c };
    }

    // Cấp 7..10: tính sâu bằng Minimax Alpha-Beta
    const topMoves = scoredCandidates.slice(0, cfg.branch);
    let bestMove = topMoves[0];
    let bestVal = -Infinity;

    for (const move of topMoves) {
      board[move.r][move.c] = aiSide;
      const val = minimax(board, cfg.depth - 1, -Infinity, Infinity, false, cfg);
      board[move.r][move.c] = null;

      const combinedScore = val + move.score * 0.05;
      if (combinedScore > bestVal) {
        bestVal = combinedScore;
        bestMove = move;
      }
    }

    return { r: bestMove.r, c: bestMove.c };
  }

  return { getBestMove };
})();