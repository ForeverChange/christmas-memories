export class LivePhotoPlayer {
  active = null;

  constructor(onChange, createTexture) {
    this.onChange = onChange;
    this.createTexture = createTexture;
  }

  sync(card, inView) {
    if (this.active && this.active.card !== card) this.stop();
    if (!card || !inView) return;
    if (!this.active) this.show(card);
    this.refreshFrame(this.active);
  }

  show(card) {
    const video = document.createElement("video");
    video.className = "live-video-source";
    video.setAttribute("aria-hidden", "true");
    video.setAttribute("webkit-playsinline", "");
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.loop = true;
    video.preload = "auto";

    const texture = this.createTexture(video);
    const listeners = new AbortController();
    const entry = { card, video, texture, listeners, frame: -1, status: null };
    this.active = entry;
    const options = { signal: listeners.signal };

    const showLoading = () => {
      if (entry.status !== "blocked" && entry.status !== "error") this.setStatus(entry, "loading");
    };
    video.addEventListener("loadstart", showLoading, options);
    video.addEventListener("waiting", showLoading, options);
    video.addEventListener("playing", () => {
      const aspect = video.videoWidth / video.videoHeight;
      texture.repeat.set(Math.min(1, card.aspect / aspect), Math.min(1, aspect / card.aspect));
      texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
      card.material.map = texture;
      card.material.needsUpdate = true;
      this.setStatus(entry, "playing");
    }, options);
    video.addEventListener("error", () => this.setStatus(entry, "error"), options);
    video.addEventListener("photo-live-replay", () => {
      this.setStatus(entry, "loading");
      if (video.error) video.load();
      else if (video.readyState >= 1) video.currentTime = 0;
      this.play(entry);
    }, options);

    document.body.append(video);
    const source = new URL(card.videoSource, document.baseURI);
    if (card.videoSource.startsWith("./media/")) source.searchParams.set("v", "live-1");
    video.src = source.href;
    this.setStatus(entry, "loading");
    this.play(entry);
  }

  play(entry) {
    entry.video.play().catch(error => {
      if (error.name === "AbortError") return;
      this.setStatus(entry, error.name === "NotAllowedError" ? "blocked" : "error");
    });
  }

  setStatus(entry, status) {
    if (this.active !== entry || entry.status === status) return;
    entry.status = status;
    this.onChange(entry.video, entry.card.hasAudio, status);
  }

  refreshFrame(entry) {
    const { card, video, texture } = entry;
    if (card.material.map !== texture || video.readyState < 2) return;
    const frame = video.getVideoPlaybackQuality?.().totalVideoFrames ||
      Math.floor(video.currentTime * 30);
    if (frame === entry.frame) return;
    entry.frame = frame;
    texture.needsUpdate = true;
  }

  stop() {
    if (!this.active) return;
    const { card, video, texture, listeners } = this.active;
    this.active = null;
    listeners.abort();
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
    card.material.map = card.poster;
    card.material.needsUpdate = true;
    texture.dispose();
    this.onChange(null);
  }
}
