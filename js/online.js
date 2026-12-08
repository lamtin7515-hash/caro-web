
import { database, authReady } from "./firebase.js";
import {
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
  const resultHostName = document.getElementById("online-result-host-name");
  const feedback = document.getElementById("online-feedback");
  const backButton = document.getElementById("btn-back-online");
  const closeButton = document.getElementById("btn-close-online-modal");
  const closeFooterButton = document.getElementById("btn-close-online-footer");
  const actionButton = document.getElementById("btn-online-action");
  const copyButton = document.getElementById("btn-copy-room-code");

  const ROOM_CODE_LENGTH = 6;
  const ROOM_CODE_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  let activePanel = "menu";
  let isCreatingRoom = false;
  let currentRoomCode = "";

  if (!modal || !openButton || !actionButton) {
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

    backButton.classList.toggle(
      "hidden",
      panelName === "menu" || panelName === "result"
    );

    closeFooterButton.classList.remove("hidden");

    actionButton.classList.toggle(
      "hidden",
      panelName === "menu" || panelName === "result"
    );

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
      actionButton.textContent = "Chưa triển khai";
      actionButton.disabled = true;
      guestNameInput.focus();
    } else if (panelName === "result") {
      title.textContent = "Phòng đã được tạo";
      resultPanel.classList.remove("hidden");
    }
  }

  function openModal() {
    showPanel("menu");
    modal.classList.remove("hidden");
  }

  function closeModal() {
    if (isCreatingRoom) return;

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

  // Create a unique room using a Firebase transaction.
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

      if (result.committed) {
        return roomCode;
      }
    }

    throw new Error("Không thể tạo mã phòng duy nhất. Vui lòng thử lại.");
  }

  async function createRoom() {
    const hostName = hostNameInput.value.trim();

    if (!hostName) {
      setFeedback("Vui lòng nhập tên hiển thị.", true);
      hostNameInput.focus();
      return;
    }

    if (hostName.length > 20) {
      setFeedback("Tên hiển thị không được vượt quá 20 ký tự.", true);
      hostNameInput.focus();
      return;
    }

    if (isCreatingRoom) return;

    isCreatingRoom = true;
    actionButton.disabled = true;
    backButton.disabled = true;
    closeButton.disabled = true;
    closeFooterButton.disabled = true;

    actionButton.textContent = "Đang tạo phòng...";
    setFeedback("Đang kết nối Firebase và tạo phòng...");

    try {
      const user = await authReady;

      if (!user || !user.uid) {
        throw new Error(
          "Không xác định được người chơi. Vui lòng tải lại trang."
        );
      }

      currentRoomCode = await createRoomRecord(hostName, user);

      roomCodeOutput.textContent = currentRoomCode;
      resultHostName.textContent = hostName;

      showPanel("result");
      setFeedback("Tạo phòng thành công. Hãy gửi mã phòng cho bạn bè.");

      console.info("[Online] Room created:", currentRoomCode);
    } catch (error) {
      console.error("[Online] Failed to create room:", error);

      const errorMessage = String(error?.message || error);

      if (
        errorMessage.toLowerCase().includes("permission_denied") ||
        errorMessage.toLowerCase().includes("permission denied")
      ) {
        setFeedback(
          "Firebase từ chối ghi dữ liệu. Hãy kiểm tra Realtime Database Rules.",
          true
        );
      } else {
        setFeedback(`Không thể tạo phòng: ${errorMessage}`, true);
      }
    } finally {
      isCreatingRoom = false;

      actionButton.disabled = activePanel !== "create";
      backButton.disabled = false;
      closeButton.disabled = false;
      closeFooterButton.disabled = false;

      if (activePanel === "create") {
        actionButton.textContent = "Tạo phòng";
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
      setFeedback(
        "Không thể tự động sao chép. Bạn hãy chọn và sao chép mã phòng.",
        true
      );
    }
  }

  openButton.addEventListener("click", openModal);
  closeButton.addEventListener("click", closeModal);
  closeFooterButton.addEventListener("click", closeModal);

  backButton.addEventListener("click", () => showPanel("menu"));

  document
    .getElementById("btn-show-create-room")
    .addEventListener("click", () => showPanel("create"));

  document
    .getElementById("btn-show-join-room")
    .addEventListener("click", () => showPanel("join"));

  actionButton.addEventListener("click", () => {
    if (activePanel === "create") {
      createRoom();
    }
  });

  copyButton.addEventListener("click", copyRoomCode);

  roomIdInput.addEventListener("input", () => {
    roomIdInput.value = roomIdInput.value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, ROOM_CODE_LENGTH);
  });

  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      !modal.classList.contains("hidden")
    ) {
      closeModal();
    }
  });
})();
