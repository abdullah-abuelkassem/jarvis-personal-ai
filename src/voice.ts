// Startup sound + spoken replies, using only what Windows/WebView2 already provides.
// No audio from films or third parties is bundled. To use your own startup sound,
// drop a file named startup.mp3 into /public and rebuild.

let audioCtx: AudioContext | null = null;
let speakToken = 0;

export const voiceSupported = typeof window !== "undefined" && "speechSynthesis" in window;

function getCtx(): AudioContext | null {
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    return audioCtx;
  } catch {
    return null;
  }
}

/** True when the browser lets us make sound without a click. */
export function audioAllowed(): boolean {
  const ctx = getCtx();
  return !!ctx && ctx.state === "running";
}

export async function unlockAudio(): Promise<void> {
  const ctx = getCtx();
  if (ctx && ctx.state === "suspended") await ctx.resume().catch(() => undefined);
}

function synthPowerUp(): Promise<void> {
  const ctx = getCtx();
  if (!ctx || ctx.state !== "running") return Promise.resolve();
  const t0 = ctx.currentTime + 0.05;
  const master = ctx.createGain();
  master.gain.value = 0.22;
  master.connect(ctx.destination);

  // Rising "arc reactor" sweep
  const sweep = ctx.createOscillator();
  const sweepGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  sweep.type = "sawtooth";
  sweep.frequency.setValueAtTime(70, t0);
  sweep.frequency.exponentialRampToValueAtTime(900, t0 + 1.1);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(300, t0);
  filter.frequency.exponentialRampToValueAtTime(5000, t0 + 1.1);
  sweepGain.gain.setValueAtTime(0.0001, t0);
  sweepGain.gain.exponentialRampToValueAtTime(0.7, t0 + 0.9);
  sweepGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.3);
  sweep.connect(filter).connect(sweepGain).connect(master);
  sweep.start(t0);
  sweep.stop(t0 + 1.4);

  // Two soft confirmation chimes
  [[659.25, 1.15], [987.77, 1.4]].forEach(([freq, at]) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0 + at);
    g.gain.exponentialRampToValueAtTime(0.6, t0 + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.9);
    osc.connect(g).connect(master);
    osc.start(t0 + at);
    osc.stop(t0 + at + 1);
  });
  return new Promise(resolve => window.setTimeout(resolve, 1900));
}

/** Plays /startup.mp3 if you added one, otherwise a synthesized power-up sound. */
export async function playStartupSound(): Promise<void> {
  const played = await new Promise<boolean>(resolve => {
    const audio = new Audio("/startup.mp3");
    audio.volume = 0.8;
    audio.onerror = () => resolve(false);
    audio.onended = () => resolve(true);
    audio.play().catch(() => resolve(false));
  });
  if (!played) await synthPowerUp();
}

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise(resolve => {
    const now = window.speechSynthesis.getVoices();
    if (now.length) return resolve(now);
    const done = () => resolve(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    window.setTimeout(done, 1500);
  });
}

function pickVoice(voices: SpeechSynthesisVoice[], arabic: boolean): SpeechSynthesisVoice | undefined {
  const lang = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  if (arabic) {
    const ar = voices.filter(v => lang(v).startsWith("ar"));
    return ar.find(v => /naayf|shakir|hamed|salman|male/i.test(v.name)) ?? ar[0];
  }
  const gb = voices.filter(v => lang(v) === "en-gb");
  const en = voices.filter(v => lang(v).startsWith("en"));
  const male = /george|ryan|thomas|arthur|oliver|daniel|james|male/i;
  return gb.find(v => male.test(v.name)) ?? gb[0] ?? en.find(v => male.test(v.name)) ?? en[0];
}

function cleanForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_#`>~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitSentences(text: string): string[] {
  const parts = text.match(/[^.!?؟\n]+[.!?؟]?/g) ?? [text];
  const chunks: string[] = [];
  let current = "";
  for (const part of parts) {
    if ((current + part).length > 220 && current) { chunks.push(current.trim()); current = part; }
    else current += part;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export function stopSpeaking(): void {
  speakToken += 1;
  if (voiceSupported) window.speechSynthesis.cancel();
}

/** Speaks text. Resolves false if the browser blocked speech (needs a click first). */
export async function speak(text: string): Promise<boolean> {
  if (!voiceSupported) return true;
  const cleaned = cleanForSpeech(text);
  if (!cleaned) return true;
  stopSpeaking();
  const token = speakToken;
  const voices = await loadVoices();
  const arabic = /[\u0600-\u06FF]/.test(cleaned);
  const voice = pickVoice(voices, arabic);
  for (const chunk of splitSentences(cleaned)) {
    if (token !== speakToken) return true;
    const result = await new Promise<"ok" | "blocked">(resolve => {
      const u = new SpeechSynthesisUtterance(chunk);
      if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = arabic ? "ar-EG" : "en-GB"; }
      u.pitch = arabic ? 0.9 : 0.85;
      u.rate = arabic ? 1 : 0.96;
      u.onend = () => resolve("ok");
      u.onerror = e => resolve(e.error === "not-allowed" ? "blocked" : "ok");
      window.speechSynthesis.speak(u);
    });
    if (result === "blocked") return false;
  }
  return true;
}

export function greetingText(date = new Date()): string {
  const h = date.getHours();
  const part = h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  return `${part}, sir. All systems are online and at your service.`;
}
