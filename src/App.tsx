import { useEffect, useRef, useState, type CSSProperties } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Activity, AudioLines, Cpu, Database, HardDrive, ShieldCheck,
  Signal, Wifi, Zap, CircleDot, Send, Mic, X, Minus, Square, Settings, KeyRound, Eye, EyeOff, CheckCircle2, Volume2, VolumeX
} from "lucide-react";
import { audioAllowed, greetingText, playStartupSound, speak, stopSpeaking, unlockAudio, voiceSupported } from "./voice";

type BackendStatus = { app: string; platform: string; ready: boolean };
type LogItem = { time: string; text: string; tone?: "good" | "muted" };
type ChatMessage = { role: string; content: string; createdAt?: string };
const currentWindow = getCurrentWindow();
const VOICE_KEY = "jarvis-voice-enabled";
let startupStarted = false;

function timeLabel(date: Date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export default function App() {
  const [backend, setBackend] = useState<BackendStatus | null>(null);
  const [providerReady, setProviderReady] = useState(false);
  const [databaseReady, setDatabaseReady] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupError, setSetupError] = useState("");
  const [setupSuccess, setSetupSuccess] = useState("");
  const [input, setInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState("");
  const [clock, setClock] = useState(() => new Date());
  const [voiceOn, setVoiceOn] = useState(() => {
    try { return localStorage.getItem(VOICE_KEY) !== "false"; } catch { return true; }
  });
  const voiceOnRef = useRef(voiceOn);
  useEffect(() => { voiceOnRef.current = voiceOn; }, [voiceOn]);
  const [logs, setLogs] = useState<LogItem[]>([
    { time: "SYSTEM", text: "JARVIS interface initialized.", tone: "good" },
    { time: "SYSTEM", text: "Local runtime check completed.", tone: "good" },
    { time: "SYSTEM", text: "AI provider is not configured.", tone: "muted" },
  ]);

  useEffect(() => {
    invoke<BackendStatus>("get_backend_status")
      .then(setBackend)
      .catch(() => setBackend(null));
    invoke<ChatMessage[]>("get_chat_history").then(setChatMessages).catch(() => undefined);
    invoke<{ apiKeyConfigured: boolean; databaseReady: boolean; setupComplete: boolean }>("get_setup_status")
      .then(status => { setShowSetup(!status.setupComplete); setProviderReady(status.apiKeyConfigured); setDatabaseReady(status.databaseReady); })
      .catch(() => setShowSetup(true));
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (startupStarted || !voiceOnRef.current) return;
    startupStarted = true;
    const cancelled = false;
    const greet = async (withSound: boolean) => {
      if (withSound) await playStartupSound();
      if (cancelled || !voiceOnRef.current) return;
      const spoken = await speak(greetingText());
      if (!spoken) waitForGesture(() => { void speak(greetingText()); });
    };
    const waitForGesture = (run: () => void) => {
      const once = async () => {
        window.removeEventListener("pointerdown", once);
        window.removeEventListener("keydown", once);
        await unlockAudio();
        if (!cancelled && voiceOnRef.current) run();
      };
      window.addEventListener("pointerdown", once);
      window.addEventListener("keydown", once);
    };
    if (audioAllowed()) void greet(true);
    else waitForGesture(() => { void greet(true); });
  }, []);

  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    try { localStorage.setItem(VOICE_KEY, String(next)); } catch { /* storage unavailable */ }
    if (!next) stopSpeaking();
  };

  const handleSetup = async () => {
    setSetupError("");
    setSetupSuccess("");
    if (!apiKey.trim()) { setSetupError("Enter your Google AI Studio API key first."); return; }
    setSetupBusy(true);
    try {
      await invoke("save_gemini_api_key", { apiKey });
      setProviderReady(true);
      setSetupSuccess("Key stored securely. Testing Gemini connection...");
      const result = await invoke<string>("test_gemini_connection");
      await invoke("complete_initial_setup");
      setDatabaseReady(true);
      setProviderReady(true);
      setSetupSuccess(result);
      setApiKey("");
      window.setTimeout(() => setShowSetup(false), 900);
    } catch (error) {
      setSetupError(String(error));
    } finally {
      setSetupBusy(false);
    }
  };

  const submit = async () => {
    const value = input.trim();
    if (!value || sending) return;
    setInput("");
    setChatOpen(true);
    setChatError("");
    setSending(true);
    setChatMessages(current => [...current, { role: "user", content: value }]);
    setLogs(current => [{ time: timeLabel(new Date()), text: "Sending message to Gemini.", tone: "good" as const }, ...current].slice(0, 5));
    try {
      const reply = await invoke<ChatMessage>("send_chat_message", { message: value });
      setChatMessages(current => [...current, reply]);
      if (voiceOnRef.current) void speak(reply.content);
      setLogs(current => [{ time: timeLabel(new Date()), text: "Gemini response received.", tone: "good" as const }, ...current].slice(0, 5));
    } catch (error) {
      const detail = String(error);
      setChatError(detail);
      setLogs(current => [{ time: timeLabel(new Date()), text: "Gemini request failed.", tone: "muted" as const }, ...current].slice(0, 5));
    } finally {
      setSending(false);
    }
  };

  const addLocalLog = () => {
    const entry = { time: timeLabel(new Date()), text: "Local interface is responsive.", tone: "good" as const };
    setLogs(current => [entry, ...current].slice(0, 5));
  };

  return (
    <main className="shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="grid-bg" />
      {showSetup && <div className="setup-overlay"><section className="setup-card" role="dialog" aria-modal="true" aria-labelledby="setup-title"><div className="setup-emblem"><KeyRound size={25}/></div><div className="setup-kicker">INITIAL CONFIGURATION / 01</div><h1 id="setup-title">Initialize J.A.R.V.I.S.</h1><p className="setup-copy">Connect your Google Gemini account. Your API key is stored in Windows Credential Manager and is never written to the project files.</p><label className="setup-label" htmlFor="gemini-key">GOOGLE GEMINI API KEY</label><div className="setup-key-field"><input id="gemini-key" type={showApiKey ? "text" : "password"} value={apiKey} onChange={event => setApiKey(event.target.value)} placeholder="Paste your API key here" autoComplete="off" spellCheck={false}/><button type="button" onClick={() => setShowApiKey(value => !value)} aria-label={showApiKey ? "Hide API key" : "Show API key"}>{showApiKey ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div>{setupError && <div className="setup-error">{setupError}</div>}{setupSuccess && <div className="setup-success"><CheckCircle2 size={15}/>{setupSuccess}</div>}<button className="setup-primary" onClick={handleSetup} disabled={setupBusy}>{setupBusy ? "VERIFYING CONNECTION..." : "SAVE KEY & TEST CONNECTION"}</button><button className="setup-secondary" onClick={() => { void invoke("complete_initial_setup").then(() => setShowSetup(false)).catch(error => setSetupError(String(error))); }} disabled={setupBusy}>CONTINUE OFFLINE FOR NOW</button><div className="setup-footnote">The key stays on this Windows device. Do not share it with anyone.</div></section></div>}
      <header className="topbar" onMouseDown={event => { if (event.button === 0 && !(event.target as HTMLElement).closest("button")) void currentWindow.startDragging(); }}>
        <div className="brand">
          <div className="brand-mark"><span>J</span><i /></div>
          <div className="brand-copy"><b>J.A.R.V.I.S.</b><small>PERSONAL AUTONOMOUS AI SYSTEM</small></div>
        </div>
        <div className="top-status">
          <span className="pulse-dot" />
          <span>LOCAL CORE</span><i />
          <b className={backend?.ready ? "status-good" : "status-wait"}>{backend?.ready ? "BACKEND ONLINE" : "CONNECTING"}</b>
        </div>
        <div className="clock">{timeLabel(clock)}<small>{clock.toLocaleDateString([], { weekday: "long", day: "2-digit", month: "long" }).toUpperCase()}</small></div>
        <div className="window-actions" onMouseDown={event => event.stopPropagation()}><button className="window-action settings-action" title="AI setup" onClick={() => setShowSetup(true)}><Settings size={14}/></button><button className="window-action" title="Minimize" onClick={() => void currentWindow.minimize()}><Minus size={15}/></button><button className="window-action" title="Maximize / restore" onClick={() => void currentWindow.toggleMaximize()}><Square size={12}/></button><button className="window-action background-action" title="Send to background (system tray)" onClick={() => void invoke("hide_main_window")}><span className="background-glyph">⌄</span></button><button className="window-action close-action" title="Quit JARVIS" onClick={() => void invoke("quit_app")}><X size={16}/></button></div>
      </header>

      <div className="section-kicker"><span>01</span> SYSTEM OVERVIEW <i /> SECURE LOCAL SESSION</div>

      <section className="main-grid">
        <aside className="side-panel left-panel">
          <div className="panel-heading"><Activity size={14} /> <span>SYSTEM TELEMETRY</span><b>LIVE</b></div>
          <div className="metric"><div><span>CORE ENGINE</span><small>Desktop runtime</small></div><b className="good">READY</b></div>
          <div className="metric"><div><span>LOCAL STORAGE</span><small>SQLite database</small></div><b className={databaseReady ? "good" : "muted"}>{databaseReady ? "READY" : "INITIALIZING"}</b></div>
          <div className="metric"><div><span>AI CONNECTION</span><small>Gemini provider</small></div><b className={providerReady ? "good" : "muted"}>{providerReady ? "CONFIGURED" : "NOT SET"}</b></div>
          <div className="metric"><div><span>VOICE SYSTEM</span><small>Input / output</small></div><b className={voiceSupported && voiceOn ? "good" : "muted"}>{!voiceSupported ? "UNSUPPORTED" : voiceOn ? "ONLINE" : "MUTED"}</b></div>
          <div className="panel-divider" />
          <div className="panel-heading"><Cpu size={14} /><span>DEVICE STATUS</span></div>
          <div className="device-line"><HardDrive size={14}/><span>PLATFORM</span><b>{backend?.platform?.toUpperCase() ?? "WINDOWS"}</b></div>
          <div className="device-line"><Wifi size={14}/><span>NETWORK</span><b className="muted">UNVERIFIED</b></div>
          <div className="device-line"><Database size={14}/><span>MEMORY DB</span><b className={databaseReady ? "good" : "muted"}>{databaseReady ? "ONLINE" : "PENDING"}</b></div>
        </aside>

        <section className="core">
          <div className="core-topline"><span>JARVIS NEURAL INTERFACE</span><span>CORE / 001</span></div>
          <div className="reactor-stage">
            <div className="radar-sweep" />
            <div className="orbit orbit-outer"><i /><i /><i /><i /></div>
            <div className="orbit orbit-mid"><i /><i /></div>
            <div className="orbit orbit-inner" />
            <div className="ring-ticks" />
            <div className="core-cross horizontal" /><div className="core-cross vertical" />
            <div className="reactor">
              <div className="reactor-glass"><span>J</span><small>LOCAL CORE</small></div>
            </div>
            <div className="orbit-tag tag-top">SYS.ACTIVE</div>
            <div className="orbit-tag tag-bottom">SECURE LINK</div>
          </div>
          <div className="core-state"><span className="state-led" /> SYSTEM <strong>STANDBY</strong></div>
          <p className="core-subtitle">Awaiting initialization of intelligence modules</p>
          <div className="waveform" aria-label="Decorative idle waveform">
            {Array.from({ length: 48 }, (_, i) => <span key={i} style={{ "--bar": String(7 + ((i * 13) % 24)) } as CSSProperties} />)}
          </div>
          <div className="core-footnote"><AudioLines size={13}/> {voiceOn ? "VOICE OUTPUT ACTIVE" : "VOICE OUTPUT MUTED"}</div>
          <button className="diagnostic-button" onClick={addLocalLog}><Zap size={13}/> TEST LOCAL INTERFACE</button>
        </section>

        <aside className="side-panel right-panel">
          <div className="panel-heading"><Signal size={14}/><span>ACTIVITY STREAM</span><b>{String(logs.length).padStart(2, "0")}</b></div>
          <div className="activity-list">
            {logs.map((log, index) => (
              <div className="log-entry" key={log.time + log.text + index}>
                <span className="log-time">{log.time}</span>
                <p className={log.tone === "good" ? "log-good" : ""}>{log.text}</p>
              </div>
            ))}
          </div>
          <div className="panel-divider" />
          <div className="panel-heading"><ShieldCheck size={14}/><span>SECURITY PROTOCOL</span></div>
          <div className="security-state">
            <div className="shield-icon"><ShieldCheck size={20}/></div>
            <div><b>GUARDED MODE</b><small>External actions will require authorization.</small></div>
          </div>
          <div className="security-foot"><span className="mini-led" /> PERMISSION GATE ACTIVE</div>
          <div className="panel-divider" />
          <div className="panel-heading"><CircleDot size={14}/><span>RUNTIME</span></div>
          <div className="runtime-value">{backend?.app ?? "JARVIS DESKTOP"}</div>
          <small className="runtime-note">{backend?.ready ? "NATIVE BRIDGE CONNECTED" : "WAITING FOR NATIVE BRIDGE"}</small>
        </aside>
      </section>

      {chatOpen && <section className="chat-panel"><header className="chat-panel-header"><div><span className="chat-live-dot"/><b>J.A.R.V.I.S. CONVERSATION</b><small>GEMINI · LOCAL HISTORY</small></div><button type="button" onClick={() => setChatOpen(false)} aria-label="Close conversation"><X size={16}/></button></header><div className="chat-messages">{chatMessages.length === 0 && <p className="chat-empty">Your conversation starts here.</p>}{chatMessages.map((item, index) => <article className={item.role === "user" ? "chat-message user-message" : "chat-message assistant-message"} key={index}><span>{item.role === "user" ? "YOU" : "J.A.R.V.I.S."}</span><p>{item.content}</p></article>)}{sending && <article className="chat-message assistant-message"><span>J.A.R.V.I.S.</span><p className="typing-indicator">Thinking<span>.</span><span>.</span><span>.</span></p></article>}{chatError && <div className="chat-error">{chatError}</div>}</div></section>}
      <form className="command-dock" onSubmit={event => { event.preventDefault(); submit(); }}>
        <button className="mic-button" type="button" title="Voice input will be added in a later phase" disabled><Mic size={17}/></button>
        <button className="mic-button voice-toggle" type="button" onClick={toggleVoice} title={voiceOn ? "Mute JARVIS voice" : "Unmute JARVIS voice"} aria-label={voiceOn ? "Mute voice" : "Unmute voice"}>{voiceOn ? <Volume2 size={17}/> : <VolumeX size={17}/>}</button>
        <div className="command-input"><span className="prompt-mark">›</span><input value={input} onChange={event => setInput(event.target.value)} placeholder="Message J.A.R.V.I.S..." aria-label="Command input"/><span className="input-state">AI LINK</span></div>
        <button className="send-button" type="submit" disabled={!input.trim()} aria-label="Send message to JARVIS"><Send size={17}/></button>
      </form>

      <footer className="bottom-bar">
        <div className="bottom-left"><span className="bottom-led" /> ALL LOCAL SYSTEMS NOMINAL</div>
        <div className="bottom-center">J.A.R.V.I.S. <span>—</span> PERSONAL AI</div>
        <div className="bottom-right">BUILD 0.1.0 <i /> WINDOWS DESKTOP</div>
      </footer>
    </main>
  );
}
