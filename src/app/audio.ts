/**
 * §15 audio service. System speech now; the interface lets recorded voice
 * assets replace it later without touching games. speak() resolves when the
 * instruction has finished, because response timing must only start after
 * spoken instructions end (§6).
 */
export interface AudioService {
  speak(text: string): Promise<void>;
  stop(): void;
  setEnabled(enabled: boolean): void;
}

class SpeechSynthesisAudio implements AudioService {
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stop();
  }

  speak(text: string): Promise<void> {
    if (!this.enabled || typeof speechSynthesis === "undefined") return Promise.resolve();
    return new Promise((resolve) => {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.85; // gentle pace for young children
      u.onend = () => resolve();
      u.onerror = () => resolve();
      speechSynthesis.speak(u);
      // safety: never leave the child stuck if speech events are dropped
      setTimeout(resolve, Math.max(2500, text.length * 120));
    });
  }

  stop(): void {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }
}

export const audio: AudioService = new SpeechSynthesisAudio();
