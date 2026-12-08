
import { database, authReady } from "./firebase.js";
import {
  onValue,
  ref,
  runTransaction
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

(async function () {
  const { Config, Storage, Audio, GameLogic, UI } = window.CaroApp;
  const session = Storage.getSession();

  if (session.mode !== "online") return;

  const roomCode = String(session.onlineRoomId || "").toUpperCase();
  const role = session.onlineRole;
  const mySymbol = role === "HOST" ? "X" : "O";
  const statusElement = document.getElementById("online-game-status");
  const boardSize = Config.BOARD_SIZE;
  const nextActionButton = document.getElementById("btn-next-action");
  const newGameButton = document.getElementById("btn-new-game");
  const twoTapToggle = document.getElementById("two-tap-toggle");
  const soundToggle = document.getElementById("sound-toggle");

  let currentUser = null;
  let latestRoom = null;
  let latestGame = null;
  let isSubmittingMove = false;
  let isRequestingRematch = false;
  let previousMoveCount = null;
  let displayedFinishedKey = "";
  let unsubscribeRoom = null;

  function setStatus(message, isError = false) {
    statusElement.classList.remove("hidden");
    statusElement.textContent = message;
    statusElement.classList.toggle("is-error", isError);
  }

  function safeDisplayName(value) {
    return String(value || "Người chơi").replace(/[<>&]/g, "").trim().slice(0, 20);
  }

  function moveEntries(game) {
    return Object.entries(game?.moves || {}).sort((a, b) => Number(a[0]) - Number(b[0]));
  }

  function createBoardFromMoves(moves) {
    const board = Array.from({ length: boardSize }, () => Array(boardSize).fill(null));

    for (const [, move] of moves) {
      const row = Number(move.row);
      const col = Number(move.col);
      const player = move.player;

      if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= boardSize || col >= boardSize) {
        throw new Error("Dữ liệu nước đi trong phòng không hợp lệ.");
      }
      if (player !== "X" && player !== "O") throw new Error("Dữ liệu quân cờ không hợp lệ.");
      if (board[row][col] !== null) throw new Error("Bàn cờ có hai nước đi trùng ô.");

      board[row][col] = player;
    }

    return board;
  }

  function findWinningCells(board, row, col, player) {
    const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];

    for (const [dr, dc] of directions) {
      const cells = [{ r: row, c: col }];

      for (const sign of [1, -1]) {
        let r = row + dr * sign;
        let c = col + dc * sign;

        while (r >= 0 && r < boardSize && c >= 0 && c < boardSize && board[r][c] === player) {
          cells.push({ r, c });
          r += dr * sign;
          c += dc * sign;
        }
      }

      if (cells.length >= Config.WIN_LENGTH) return cells;
    }

    return null;
  }

  function renderRoom(room) {
    latestRoom = room;
    latestGame = room.game || null;

    if (room.status !== "READY" || !room.guestUid) {
      setStatus("Đang chờ đủ hai người chơi trong phòng.");
      return;
    }

    if (room.hostUid !== currentUser.uid && room.guestUid !== currentUser.uid) {
      setStatus("Tài khoản hiện tại không thuộc phòng này.", true);
      return;
    }

    UI.setPlayerNames(safeDisplayName(room.hostName), safeDisplayName(room.guestName));
    UI.updateScores({ X: 0, O: 0 });

    if (!latestGame) {
      setStatus("Phòng chưa có dữ liệu bàn cờ. Hãy tạo phòng mới.", true);
      return;
    }

    try {
      const moves = moveEntries(latestGame);
      const moveCount = Number(latestGame.moveCount || 0);

      if (moves.length !== moveCount) {
        throw new Error("Số lượng nước đi không khớp dữ liệu phòng. Hãy tải lại trang.");
      }

      GameLogic.reset();
      let lastResult = null;

      for (const [, move] of moves) {
        lastResult = GameLogic.makeMove(Number(move.row), Number(move.col));
        if (!lastResult.valid) throw new Error("Không thể khôi phục bàn cờ từ dữ liệu phòng.");
        if (lastResult.player !== move.player) throw new Error("Thứ tự lượt đánh trong phòng không hợp lệ.");
      }

      UI.render();

      if (previousMoveCount !== null && moveCount > previousMoveCount) {
        const latestMove = moves[moves.length - 1]?.[1];
        if (latestMove) {
          Audio.playMove(latestMove.player);
          UI.scrollToCellIfNeeded(Number(latestMove.row), Number(latestMove.col));
        }
      }
      previousMoveCount = moveCount;

      if (latestGame.status === "FINISHED") {
        const finishedKey = `${moveCount}:${latestGame.winner}`;
        const winnerName = latestGame.winner === "X"
          ? room.hostName
          : latestGame.winner === "O"
            ? room.guestName
            : "";

        if (displayedFinishedKey !== finishedKey) {
          displayedFinishedKey = finishedKey;
          Audio.playWin();
          UI.showResult(
            latestGame.winner === "DRAW"
              ? "Hòa cờ! Bàn cờ đã kín."
              : `${winnerName} (${latestGame.winner}) chiến thắng!`,
            "Đồng ý chơi lại"
          );
        }

        const requested = latestGame.rematchRequests?.[currentUser.uid] === true;
        nextActionButton.textContent = requested ? "Đã đồng ý - chờ đối thủ" : "Đồng ý chơi lại";
        nextActionButton.disabled = requested || isRequestingRematch;
        newGameButton.disabled = requested || isRequestingRematch;
        setStatus(requested
          ? "Bạn đã đồng ý chơi lại. Đang chờ đối thủ xác nhận."
          : "Ván đấu kết thúc. Bạn có thể đồng ý chơi lại.");
      } else {
        displayedFinishedKey = "";
        UI.hideResult();
        nextActionButton.disabled = false;
        newGameButton.disabled = true;

        const whoseTurn = latestGame.currentTurn === "X" ? room.hostName : room.guestName;
        setStatus(latestGame.currentTurn === mySymbol
          ? `Phòng ${roomCode} · Bạn cầm ${mySymbol} · Đến lượt bạn`
          : `Phòng ${roomCode} · Bạn cầm ${mySymbol} · Đang chờ ${whoseTurn} đánh`);
      }
    } catch (error) {
      console.error("[OnlineGame] Failed to render room:", error);
      setStatus(error.message || "Không thể hiển thị bàn cờ.", true);
    }
  }

  async function submitMove(row, col) {
    if (!latestGame || latestGame.status !== "PLAYING" || isSubmittingMove) return;

    if (latestGame.currentTurn !== mySymbol) {
      const turnName = latestGame.currentTurn === "X" ? latestRoom.hostName : latestRoom.guestName;
      setStatus(`Chưa đến lượt bạn. Đang chờ ${turnName} đánh.`);
      return;
    }

    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= boardSize || col >= boardSize) return;
    if (GameLogic.getBoard()[row][col] !== null) return;

    isSubmittingMove = true;
    setStatus("Đang gửi nước đi...");

    try {
      const gameReference = ref(database, `rooms/${roomCode}/game`);
      const transaction = await runTransaction(
        gameReference,
        (currentValue) => {
          const game = currentValue ?? latestGame;
          if (!game || game.status !== "PLAYING" || game.currentTurn !== mySymbol) return;

          const existingMoves = moveEntries(game);
          const board = createBoardFromMoves(existingMoves);
          if (board[row][col] !== null) return;

          const moveCount = Number(game.moveCount || 0);
          const nextBoard = board.map((line) => [...line]);
          nextBoard[row][col] = mySymbol;

          const winningCells = findWinningCells(nextBoard, row, col, mySymbol);
          const isDraw = moveCount + 1 >= boardSize * boardSize;
          const winner = winningCells ? mySymbol : isDraw ? "DRAW" : "";
          const nextMoves = { ...(game.moves || {}) };

          nextMoves[String(moveCount)] = {
            row,
            col,
            player: mySymbol,
            uid: currentUser.uid,
            createdAt: Date.now()
          };

          return {
            ...game,
            moves: nextMoves,
            moveCount: moveCount + 1,
            currentTurn: winner ? mySymbol : mySymbol === "X" ? "O" : "X",
            status: winner ? "FINISHED" : "PLAYING",
            winner,
            updatedAt: Date.now()
          };
        },
        { applyLocally: false }
      );

      if (!transaction.committed) {
        setStatus("Nước đi chưa được chấp nhận. Có thể đối thủ vừa đánh trước.");
      }
    } catch (error) {
      console.error("[OnlineGame] Move failed:", error);
      setStatus(`Không thể gửi nước đi: ${error.message || error}`, true);
    } finally {
      isSubmittingMove = false;
    }
  }

  function handleCellClick(row, col) {
    if (!latestGame || latestGame.status !== "PLAYING" || isSubmittingMove) return;
    if (latestGame.currentTurn !== mySymbol) return;
    if (GameLogic.getBoard()[row][col] !== null) return;

    if (twoTapToggle.checked) {
      const preview = UI.getPreview();
      if (!preview || preview.r !== row || preview.c !== col) {
        UI.setPreview(row, col, mySymbol);
        Audio.playPreview();
        return;
      }
    }

    UI.clearPreview();
    submitMove(row, col);
  }

  async function requestRematch() {
    if (!latestGame || latestGame.status !== "FINISHED" || isRequestingRematch) return;
    if (latestGame.rematchRequests?.[currentUser.uid]) return;

    isRequestingRematch = true;
    nextActionButton.disabled = true;
    newGameButton.disabled = true;
    setStatus("Đang gửi yêu cầu chơi lại...");

    try {
      const gameReference = ref(database, `rooms/${roomCode}/game`);
      const transaction = await runTransaction(
        gameReference,
        (currentValue) => {
          const game = currentValue ?? latestGame;
          if (!game || game.status !== "FINISHED") return;

          const requests = { ...(game.rematchRequests || {}) };
          requests[currentUser.uid] = true;

          const hostAccepted = requests[latestRoom.hostUid] === true;
          const guestAccepted = requests[latestRoom.guestUid] === true;

          if (hostAccepted && guestAccepted) {
            return {
              moveCount: 0,
              currentTurn: "X",
              status: "PLAYING",
              winner: "",
              updatedAt: Date.now()
            };
          }

          return {
            ...game,
            rematchRequests: requests,
            updatedAt: Date.now()
          };
        },
        { applyLocally: false }
      );

      if (!transaction.committed) {
        setStatus("Không thể gửi yêu cầu chơi lại. Vui lòng thử lại.", true);
      }
    } catch (error) {
      console.error("[OnlineGame] Rematch request failed:", error);
      setStatus(`Không thể yêu cầu chơi lại: ${error.message || error}`, true);
    } finally {
      isRequestingRematch = false;
    }
  }

  function setupControls() {
    UI.initBoardDOM(handleCellClick);
    UI.setPlayerNames(session.playerX, session.playerO);
    UI.updateScores({ X: 0, O: 0 });

    if (window.innerWidth <= 768) twoTapToggle.checked = true;

    document.getElementById("btn-back-home").addEventListener("click", () => {
      window.location.href = "index.html";
    });

    document.getElementById("btn-reset-score").disabled = true;
    document.getElementById("btn-undo").disabled = true;
    newGameButton.disabled = true;

    newGameButton.addEventListener("click", requestRematch);
    nextActionButton.addEventListener("click", requestRematch);
    document.getElementById("btn-close-banner").addEventListener("click", () => UI.hideResult());
    document.getElementById("btn-zoom-in").addEventListener("click", () => UI.zoom(Config.ZOOM_STEP));
    document.getElementById("btn-zoom-out").addEventListener("click", () => UI.zoom(-Config.ZOOM_STEP));
    document.getElementById("btn-center").addEventListener("click", () => UI.centerBoard());

    twoTapToggle.addEventListener("change", () => {
      if (!twoTapToggle.checked) UI.clearPreview();
    });

    soundToggle.addEventListener("change", () => Audio.setEnabled(soundToggle.checked));

    UI.centerBoard();
  }

  try {
    if (!roomCode || !["HOST", "GUEST"].includes(role)) {
      throw new Error("Thông tin phòng không hợp lệ. Hãy tạo hoặc tham gia phòng lại.");
    }

    currentUser = await authReady;
    if (!currentUser?.uid || currentUser.uid !== session.onlineUid) {
      throw new Error("Tài khoản người chơi đã thay đổi. Hãy quay lại và tham gia phòng bằng đúng trình duyệt.");
    }

    setupControls();
    setStatus(`Đang kết nối phòng ${roomCode}...`);

    const roomReference = ref(database, `rooms/${roomCode}`);
    unsubscribeRoom = onValue(
      roomReference,
      (snapshot) => {
        if (!snapshot.exists()) {
          setStatus("Phòng không còn tồn tại.", true);
          return;
        }

        const room = snapshot.val();
        if (room.hostUid !== session.onlineUid && room.guestUid !== session.onlineUid) {
          setStatus("Bạn không còn thuộc phòng này.", true);
          return;
        }

        if (!room.guestUid || room.status !== "READY") {
          setStatus("Đang chờ người chơi thứ hai...");
          return;
        }

        renderRoom(room);
      },
      (error) => {
        console.error("[OnlineGame] Room listener failed:", error);
        setStatus("Không thể đồng bộ phòng. Hãy kiểm tra kết nối hoặc Security Rules.", true);
      }
    );
  } catch (error) {
    console.error("[OnlineGame] Initialization failed:", error);
    setStatus(error.message || "Không thể khởi tạo trận đấu online.", true);
    UI.showResult("Không thể vào trận đấu online. Hãy quay về trang chủ và tham gia lại phòng.", "Quay về trang chủ");
    nextActionButton.addEventListener("click", () => {
      window.location.href = "index.html";
    });
  }
})();
