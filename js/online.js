
import { database, authReady } from "./firebase.js";
import {
  get,
  onValue,
  ref,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

(function () {
  const modal = document.getElementById("online-modal");
  const openButton = document.getElementById("btn-open-online");
  const title = document.getElementById("online-modal-title");
  const menuPanel = document.getElementById("online-menu-panel");
  const createPanel = document.getElementById("online-create-panel");
  const joinPanel = document.getElementById("online-join-panel");
  const resultPanel = document.getElementById("online-room-result");
  const hostNameInput = document.getElementById("online-host-name");
  const guestNameInput = document.getElementById("online-guest-name");
  const roomIdInput = document.getElementById("online-room-id");
  const roomCodeOutput = document.getElementById("online-room-code-output");
  const resultDescription = resultPanel.querySelectorAll(".online-panel-description")[0];
  const resultPlayers = resultPanel.querySelectorAll(".online-panel-description")[1];
  const resultStatus = resultPanel.querySelector(".online-note");
  const feedback = document.getElementById("online-feedback");
  const backButton = document.getElementById("btn-back-online");
  const closeButton = document.getElementById("btn-close-online-modal");
  const closeFooterButton = document.getElementById("btn-close-online-footer");
  const actionButton = document.getElementById("btn-online-action");
  const copyButton = document.getElementById("btn-copy-room-code");

  const ROOM_CODE_LENGTH = 6;
  const ROOM_CODE_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  let activePanel = "menu";
  let isProcessing = false;
  let currentRoomCode = "";
  let roomListenerUnsubscribe = null;
  let hasEnteredGame = false;

  if (!modal || !openButton || !actionButton || !resultPanel) {
    console.error("[Online] Online room elements are missing from index.html.");
    return;
  }

  function setFeedback(message, isError = false) {
    feedback.textContent = message;
    feedback.classList.toggle("is-error", isError);
    feedback.classList.toggle("is-success", !isError && Boolean(message));
  }

  function hideAllPanels() {
    menuPanel.classList.add("hidden");
    createPanel.classList.add("hidden");
    joinPanel.classList.add("hidden");
    resultPanel.classList.add("hidden");
  }

  function showPanel(panelName) {
    activePanel = panelName;
    hideAllPanels();
    setFeedback("");

    backButton.classList.toggle("hidden", panelName === "menu" || panelName === "result");
    closeFooterButton.classList.remove("hidden");
    actionButton.classList.toggle("hidden", panelName === "menu" || panelName === "result");

    if (panelName === "menu") {
      title.textContent = "Chơi online";
      menuPanel.classList.remove("hidden");
    } else if (panelName === "create") {
      title.textContent = "Tạo phòng online";
      createPanel.classList.remove("hidden");
      actionButton.textContent = "Tạo phòng";
      actionButton.disabled = false;
      hostNameInput.focus();
    } else if (panelName === "join") {
      title.textContent = "Tham gia phòng online";
      joinPanel.classList.remove("hidden");
      actionButton.textContent = "Tham gia phòng";
      actionButton.disabled = false;
      guestNameInput.focus();
    } else if (panelName === "result") {
      resultPanel.classList.remove("hidden");
    }
  }

  function openModal() {
    showPanel("menu");
    modal.classList.remove("hidden");
  }

  function closeModal() {
    if (isProcessing) return;
    modal.classList.add("hidden");
    showPanel("menu");
  }

  // Generate a random six-character room code.
  function generateRoomCode() {
    const randomValues = new Uint32Array(ROOM_CODE_LENGTH);
    crypto.getRandomValues(randomValues);

    return Array.from(randomValues, (value) =>
      ROOM_CODE_CHARACTERS[value % ROOM_CODE_CHARACTERS.length]
    ).join("");
  }

  function createOnlineSession(room, role, user) {
    const session = {
      mode: "online",
      playerX: room.hostName,
      playerO: room.guestName,
      onlineRoomId: room.roomId,
      onlineRole: role,
      onlineUid: user.uid,
      scores: { X: 0, O: 0 }
    };

    window.CaroApp.Storage.saveSession(session);
    window.location.href = "game.html";
  }

  function enterGameWhenReady(room, user) {
    if (hasEnteredGame || !room || room.hostUid !== user.uid) return;
    if (room.status !== "READY" || !room.guestUid || !room.game) return;

    hasEnteredGame = true;
    setFeedback(`${room.guestName} đã tham gia. Đang mở bàn cờ...`);
    createOnlineSession(room, "HOST", user);
  }

  function showRoomResult({ roomCode, heading, description, players, status }) {
    currentRoomCode = roomCode;
    roomCodeOutput.textContent = roomCode;
    resultDescription.textContent = description;
    resultPlayers.textContent = players;
    resultStatus.textContent = status;
    showPanel("result");
    title.textContent = heading;
  }

  function setProcessing(value, label = "") {
    isProcessing = value;
    actionButton.disabled = value || activePanel === "menu" || activePanel === "result";
    backButton.disabled = value;
    closeButton.disabled = value;
    closeFooterButton.disabled = value;

    if (label && activePanel !== "result") actionButton.textContent = label;
  }

  async function createRoomRecord(hostName, user) {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const roomCode = generateRoomCode();
      const roomReference = ref(database, `rooms/${roomCode}`);

      const roomData = {
        roomId: roomCode,
        hostUid: user.uid,
        hostName,
        status: "WAITING",
        createdAt: serverTimestamp()
      };

      const result = await runTransaction(
        roomReference,
        (currentRoom) => currentRoom === null ? roomData : undefined,
        { applyLocally: false }
      );

      if (result.committed) return roomCode;
    }

    throw new Error("Không thể tạo mã phòng duy nhất. Vui lòng thử lại.");
  }

  async function createRoom() {
    const hostName = hostNameInput.value.trim();

    if (!hostName || hostName.length > 20) {
      setFeedback("Tên hiển thị phải có từ 1 đến 20 ký tự.", true);
      hostNameInput.focus();
      return;
    }

    if (isProcessing) return;

    setProcessing(true, "Đang tạo phòng...");
    setFeedback("Đang kết nối Firebase và tạo phòng...");

    try {
      const user = await authReady;

      if (!user?.uid) {
        throw new Error("Không xác định được người chơi. Vui lòng tải lại trang.");
      }

      if (roomListenerUnsubscribe) {
        roomListenerUnsubscribe();
        roomListenerUnsubscribe = null;
      }

      const roomCode = await createRoomRecord(hostName, user);
      currentRoomCode = roomCode;

      showRoomResult({
        roomCode,
        heading: "Phòng đã được tạo",
        description: "Gửi mã phòng cho bạn bè. Khi người thứ hai tham gia, cả hai sẽ tự động chuyển đến bàn cờ.",
        players: `Người tạo phòng: ${hostName} · Quân X`,
        status: "Đang chờ người chơi thứ hai..."
      });

      const roomReference = ref(database, `rooms/${roomCode}`);

      roomListenerUnsubscribe = onValue(
        roomReference,
        (snapshot) => enterGameWhenReady(snapshot.val(), user),
        (error) => {
          console.error("[Online] Room listener failed:", error);
          setFeedback("Không thể theo dõi phòng. Hãy kiểm tra kết nối mạng.", true);
        }
      );

      setFeedback("Tạo phòng thành công. Đang chờ bạn bè tham gia.");
      console.info("[Online] Room created:", roomCode);
    } catch (error) {
      console.error("[Online] Failed to create room:", error);
      const message = String(error?.message || error);

      setFeedback(
        message.toLowerCase().includes("permission_denied")
          ? "Firebase từ chối tạo phòng. Hãy kiểm tra Realtime Database Rules."
          : `Không thể tạo phòng: ${message}`,
        true
      );
    } finally {
      setProcessing(false);

      if (activePanel === "create") {
        actionButton.textContent = "Tạo phòng";
      }
    }
  }

  async function joinRoom() {
    const guestName = guestNameInput.value.trim();
    const roomCode = roomIdInput.value.trim().toUpperCase();

    if (!guestName || guestName.length > 20) {
      setFeedback("Tên hiển thị phải có từ 1 đến 20 ký tự.", true);
      guestNameInput.focus();
      return;
    }

    if (!new RegExp(`^[${ROOM_CODE_CHARACTERS}]{${ROOM_CODE_LENGTH}}$`).test(roomCode)) {
      setFeedback("Mã phòng phải gồm đúng 6 ký tự.", true);
      roomIdInput.focus();
      return;
    }

    if (isProcessing) return;

    setProcessing(true, "Đang tham gia...");
    setFeedback("Đang kiểm tra mã phòng...");

    try {
      const user = await authReady;

      if (!user?.uid) {
        throw new Error("Không xác định được người chơi. Vui lòng tải lại trang.");
      }

      const roomReference = ref(database, `rooms/${roomCode}`);
      const roomSnapshot = await get(roomReference);

      if (!roomSnapshot.exists()) {
        throw new Error("Không tìm thấy phòng. Hãy kiểm tra lại mã phòng.");
      }

      const existingRoom = roomSnapshot.val();

      if (existingRoom.hostUid === user.uid) {
        throw new Error("Bạn không thể tham gia phòng bằng chính tài khoản đã tạo phòng.");
      }

      if (existingRoom.guestUid) {
        throw new Error(`Phòng đã có người tham gia: ${existingRoom.guestName || "người chơi thứ hai"}.`);
      }

      if (existingRoom.status !== "WAITING") {
        throw new Error(`Phòng hiện có trạng thái ${existingRoom.status || "không xác định"}, không thể tham gia.`);
      }

      const transaction = await runTransaction(
        roomReference,
        (currentRoom) => {
          const room = currentRoom ?? existingRoom;

          if (!room || room.status !== "WAITING" || room.guestUid) return;
          if (room.hostUid === user.uid) return;

          return {
            ...room,
            guestUid: user.uid,
            guestName,
            status: "READY",
            game: {
              moveCount: 0,
              currentTurn: "X",
              status: "PLAYING",
              winner: "",
              updatedAt: Date.now()
            }
          };
        },
        { applyLocally: false }
      );

      if (!transaction.committed) {
        const latestSnapshot = await get(roomReference);
        const latestRoom = latestSnapshot.val();

        if (latestRoom?.guestUid) {
          throw new Error(`Phòng vừa được ${latestRoom.guestName || "người khác"} tham gia.`);
        }

        throw new Error("Không thể tham gia phòng. Hãy thử tạo một phòng mới.");
      }

      const joinedRoom = transaction.snapshot.val();

      if (!joinedRoom.game) {
        throw new Error("Phòng chưa khởi tạo bàn cờ. Hãy tạo một phòng mới.");
      }

      setFeedback("Tham gia thành công. Đang mở bàn cờ...");
      createOnlineSession(joinedRoom, "GUEST", user);
    } catch (error) {
      console.error("[Online] Failed to join room:", error);
      const message = String(error?.message || error);

      setFeedback(
        message.toLowerCase().includes("permission_denied")
          ? "Firebase từ chối tham gia phòng. Hãy kiểm tra Security Rules mới."
          : message,
        true
      );
    } finally {
      setProcessing(false);

      if (activePanel === "join") {
        actionButton.textContent = "Tham gia phòng";
      }
    }
  }

  async function copyRoomCode() {
    if (!currentRoomCode) return;

    try {
      await navigator.clipboard.writeText(currentRoomCode);
      setFeedback("Đã sao chép mã phòng.");
    } catch (error) {
      console.error("[Online] Copy failed:", error);
      setFeedback("Không thể tự động sao chép. Bạn hãy chọn và sao chép mã phòng.", true);
    }
  }

  openButton.addEventListener("click", openModal);
  closeButton.addEventListener("click", closeModal);
  closeFooterButton.addEventListener("click", closeModal);

  backButton.addEventListener("click", () => showPanel("menu"));

  document.getElementById("btn-show-create-room").addEventListener("click", () => {
    showPanel("create");
  });

  document.getElementById("btn-show-join-room").addEventListener("click", () => {
    showPanel("join");
  });

  actionButton.addEventListener("click", () => {
    if (activePanel === "create") createRoom();
    if (activePanel === "join") joinRoom();
  });

  copyButton.addEventListener("click", copyRoomCode);

  roomIdInput.addEventListener("input", () => {
    roomIdInput.value = roomIdInput.value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, ROOM_CODE_LENGTH);
  });

  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.classList.contains("hidden")) {
      closeModal();
    }
  });
})();
