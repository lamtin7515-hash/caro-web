window.CaroApp = window.CaroApp || {};

window.CaroApp.Audio = (function () {
  let audioCtx = null;
  let enabled = true;

  function initContext() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playTone(freq, duration, type = "sine", volume = 0.12) {
    if (!enabled) return;
    initContext();
    if (!audioCtx) return;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  }

  return {
    setEnabled(val) {
      enabled = Boolean(val);
    },
    playMove(player) {
      playTone(player === "X" ? 520 : 410, 0.08, "triangle", 0.15);
    },
    playPreview() {
      playTone(700, 0.04, "sine", 0.06);
    },
    playWin() {
      setTimeout(() => playTone(523.25, 0.12, "triangle", 0.15), 0);
      setTimeout(() => playTone(659.25, 0.12, "triangle", 0.15), 110);
      setTimeout(() => playTone(783.99, 0.25, "triangle", 0.18), 220);
    }
  };
})();