// 原創背景音樂，與操作音效各自控制；只在使用者啟動遊戲後播放。
export class SpaceMusic {
  constructor(url, onChange = () => {}, player = new Audio(url), storage = globalThis.localStorage) {
    this.player = player;
    this.track = url;
    this.trackVersion = 0;
    this.storage = storage;
    this.onChange = onChange;
    this.enabled = true;
    this.volume = .36;
    this.started = false;
    this.visible = true;
    this.pending = false;
    this.blocked = false;
    this.failed = false;
    this.key = "spaceMusicV61";
    try {
      const prefs = JSON.parse(this.storage.getItem(this.key) || "{}");
      if (typeof prefs.enabled === "boolean") this.enabled = prefs.enabled;
      if (Number.isFinite(prefs.volume)) this.volume = Math.max(0, Math.min(1, prefs.volume));
    } catch {}
    this.player.preload = "auto";
    this.player.loop = true;
    this.player.volume = this.volume;
    this.player.addEventListener("error", () => {
      this.failed = true;
      this.onChange();
    });
  }
  save() {
    try {
      this.storage.setItem(this.key, JSON.stringify({ enabled: this.enabled, volume: this.volume }));
    } catch {}
  }
  start() {
    this.started = true;
    return this.sync();
  }
  setTrack(url) {
    if (url === this.track) return;
    this.track = url;
    this.trackVersion++;
    this.player.pause();
    this.failed = false;
    this.blocked = false;
    this.player.src = url;
    this.player.load?.();
    return this.sync();
  }
  stop() { this.started=false; return this.sync(); }
  setEnabled(flag) {
    this.enabled = Boolean(flag);
    this.save();
    this.onChange();
    return this.sync();
  }
  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, Number(value) || 0));
    this.player.volume = this.volume;
    this.save();
    this.onChange();
  }
  setVisible(flag) {
    this.visible = Boolean(flag);
    return this.sync();
  }
  async sync() {
    const shouldPlay = this.started && this.enabled && this.visible;
    if (!shouldPlay) {
      this.player.pause();
      this.blocked = false;
      this.onChange();
      return;
    }
    if (!this.player.paused || this.pending || this.failed) return;
    this.pending = true;
    const version = this.trackVersion;
    let interrupted = false;
    try {
      await this.player.play();
      this.blocked = false;
    } catch (error) {
      this.blocked = error?.name === "NotAllowedError";
      interrupted = error?.name === "AbortError";
    } finally {
      this.pending = false;
      // If music was turned off or the tab was hidden during the asynchronous start,
      // honor the latest setting rather than playing unexpectedly.
      if (!this.enabled || !this.visible || !this.started) this.player.pause();
      this.onChange();
      if (version !== this.trackVersion) { this.sync(); return; }
      if (interrupted && this.enabled && this.visible && this.started && this.player.paused) {
        this.blocked = true; // Next user gesture may safely retry an interrupted start.
      }
    }
  }
}
