window.CaroApp = window.CaroApp || {};

window.CaroApp.Config = {
  BOARD_SIZE: 25,
  WIN_LENGTH: 5,
  PLAYER_X: "X",
  PLAYER_O: "O",
  MAX_LEVEL: 10,
  WINS_PER_LEVEL: 3,
  AI_LEVEL_NAMES: {
    1: "Tập sự",
    2: "Nhập môn",
    3: "Sơ cấp",
    4: "Trung cấp I",
    5: "Trung cấp II",
    6: "Khá",
    7: "Nâng cao",
    8: "Cao thủ",
    9: "Kiện tướng",
    10: "Đại kiện tướng"
  },
  DEFAULT_CELL_SIZE_DESKTOP: 34,
  DEFAULT_CELL_SIZE_MOBILE: 32,
  MIN_CELL_SIZE: 22,
  MAX_CELL_SIZE: 48,
  ZOOM_STEP: 4,
  KEYS: {
    SESSION: "caro_25x25_session",
    STATS: "caro_25x25_stats",
    TOURNAMENT: "caro_25x25_tournament"
  }
};