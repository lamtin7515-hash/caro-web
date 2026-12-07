window.CaroApp = window.CaroApp || {};

window.CaroApp.GameLogic = (function () {
  const { BOARD_SIZE, WIN_LENGTH, PLAYER_X, PLAYER_O } = window.CaroApp.Config;

  let board = [];
  let currentPlayer = PLAYER_X;
  let moveHistory = [];
  let gameOver = false;
  let winningCells = [];

  const DIRECTIONS = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];

  function reset() {
    board = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
    currentPlayer = PLAYER_X;
    moveHistory = [];
    gameOver = false;
    winningCells = [];
  }

  function isInside(r, c) {
    return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
  }

  function checkWin(row, col, player) {
    for (const [dr, dc] of DIRECTIONS) {
      const cells = [{ r: row, c: col }];

      let r = row + dr;
      let c = col + dc;
      while (isInside(r, c) && board[r][c] === player) {
        cells.push({ r, c });
        r += dr;
        c += dc;
      }

      r = row - dr;
      c = col - dc;
      while (isInside(r, c) && board[r][c] === player) {
        cells.push({ r, c });
        r -= dr;
        c -= dc;
      }

      if (cells.length >= WIN_LENGTH) return cells;
    }
    return null;
  }

  function makeMove(row, col) {
    if (gameOver || !isInside(row, col) || board[row][col] !== null) {
      return { valid: false };
    }

    const player = currentPlayer;
    board[row][col] = player;
    moveHistory.push({ r: row, c: col, player });

    const winLine = checkWin(row, col, player);
    if (winLine) {
      gameOver = true;
      winningCells = winLine;
      return { valid: true, player, status: "WIN", winningCells: winLine };
    }

    if (moveHistory.length === BOARD_SIZE * BOARD_SIZE) {
      gameOver = true;
      return { valid: true, player, status: "DRAW" };
    }

    currentPlayer = currentPlayer === PLAYER_X ? PLAYER_O : PLAYER_X;
    return { valid: true, player, status: "CONTINUE" };
  }

  function undo(steps = 1) {
    if (moveHistory.length === 0) return false;
    const actualSteps = Math.min(steps, moveHistory.length);

    for (let i = 0; i < actualSteps; i++) {
      const last = moveHistory.pop();
      board[last.r][last.c] = null;
      currentPlayer = last.player;
    }

    gameOver = false;
    winningCells = [];
    return true;
  }

  return {
    reset,
    makeMove,
    undo,
    isInside,
    getBoard: () => board,
    getCurrentPlayer: () => currentPlayer,
    getMoveHistory: () => moveHistory,
    getLastMove: () => (moveHistory.length > 0 ? moveHistory[moveHistory.length - 1] : null),
    isGameOver: () => gameOver,
    getWinningCells: () => winningCells
  };
})();