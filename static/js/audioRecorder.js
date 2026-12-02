/**
 * Microphone Voice Recorder (MediaRecorder) + Reusable Interactive Audio & Voice Players.
 */

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export class VoiceRecorder {
  constructor() {
    this.mediaRecorder = null;
    this.stream = null;
    this.chunks = [];
    this.startTime = 0;
    this.recording = false;
  }

  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Tu navegador no soporta grabación de micrófono en este contexto.");
    }
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeCandidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/ogg;codecs=opus",
      "audio/mp4",
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
    this.mediaRecorder = mimeType
      ? new MediaRecorder(this.stream, { mimeType })
      : new MediaRecorder(this.stream);
    this.chunks = [];
    this.startTime = Date.now();
    this.recording = true;

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };
    this.mediaRecorder.start(200);
  }

  stop() {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || !this.recording) {
        return reject(new Error("No hay una grabación activa."));
      }
      this.mediaRecorder.onstop = () => {
        const type = this.mediaRecorder.mimeType || "audio/webm";
        const ext = type.includes("ogg") ? ".ogg" : type.includes("mp4") ? ".m4a" : ".webm";
        const blob = new Blob(this.chunks, { type });
        const file = new File([blob], `nota-de-voz-${Date.now()}${ext}`, { type });
        this.cleanup();
        resolve(file);
      };
      this.mediaRecorder.onerror = (err) => {
        this.cleanup();
        reject(err);
      };
      this.mediaRecorder.stop();
    });
  }

  cleanup() {
    this.recording = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.mediaRecorder = null;
  }
}

/**
 * Bind interactive playback to an .el-audio-card or .el-voice-card DOM element.
 */
export function wireAudioCard(container, src) {
  if (!src) return;
  const playBtn = container.querySelector(".play-circle-btn");
  const progressBar = container.querySelector(".audio-progress");
  const progressFill = container.querySelector(".audio-progress-fill");
  const timeEl = container.querySelector(".audio-time");
  const vinyl = container.querySelector(".vinyl-disc");
  const waves = container.querySelector(".voice-waves");

  if (!playBtn) return;

  const audio = new Audio(src);
  audio.preload = "metadata";

  // Keep reference on DOM element so modal close can stop playback cleanly
  container._audioInstance = audio;

  const updateUI = () => {
    const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
    if (progressFill) progressFill.style.width = `${pct}%`;
    if (timeEl) {
      timeEl.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration || 0)}`;
    }
  };

  audio.addEventListener("loadedmetadata", updateUI);
  audio.addEventListener("timeupdate", updateUI);
  audio.addEventListener("ended", () => {
    playBtn.textContent = "▶";
    if (vinyl) vinyl.classList.remove("spinning");
    if (waves) waves.classList.remove("playing");
  });

  playBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (audio.paused) {
      // Pause any other playing canvas audio
      document.querySelectorAll(".el-audio-card, .el-voice-card").forEach((other) => {
        if (other !== container && other._audioInstance && !other._audioInstance.paused) {
          other._audioInstance.pause();
          const b = other.querySelector(".play-circle-btn");
          if (b) b.textContent = "▶";
          other.querySelector(".vinyl-disc")?.classList.remove("spinning");
          other.querySelector(".voice-waves")?.classList.remove("playing");
        }
      });
      audio.play().catch(() => {});
      playBtn.textContent = "❚❚";
      if (vinyl) vinyl.classList.add("spinning");
      if (waves) waves.classList.add("playing");
    } else {
      audio.pause();
      playBtn.textContent = "▶";
      if (vinyl) vinyl.classList.remove("spinning");
      if (waves) waves.classList.remove("playing");
    }
  });

  if (progressBar) {
    progressBar.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!audio.duration) return;
      const rect = progressBar.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      audio.currentTime = ratio * audio.duration;
      updateUI();
    });
  }
}

export function stopAllCanvasAudio(root = document) {
  root.querySelectorAll(".el-audio-card, .el-voice-card").forEach((el) => {
    if (el._audioInstance) {
      el._audioInstance.pause();
      el._audioInstance.currentTime = 0;
    }
  });
}
