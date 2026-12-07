import { useEffect, useState, type CSSProperties } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity, AudioLines, Cpu, Database, HardDrive, ShieldCheck,
  Signal, Wifi, Zap, CircleDot, Send, Mic, X
} from "lucide-react";

type BackendStatus = { app: string; platform: string; ready: boolean };
type LogItem = { time: string; text: string; tone?: "good" | "muted" };

function timeLabel(date: Date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export default function App() {
  const [backend, setBackend] = useState<BackendStatus | null>(null);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [clock, setClock] = useState(() => new Date());
  const [logs, setLogs] = useState<LogItem[]>([
    { time: "SYSTEM", text: "JARVIS interface initialized.", tone: "good" },
    { time: "SYSTEM", text: "Local runtime check completed.", tone: "good" },
    { time: "SYSTEM", text: "AI provider is not configured.", tone: "muted" },
  ]);

  useEffect(() => {
    invoke<BackendStatus>("get_backend_status")
      .then(setBackend)
      .catch(() => setBackend(null));
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const submit = () => {
    const value = input.trim();
    if (!value) return;
    setMessage(value);
    setLogs(current => [{ time: timeLabel(new Date()), text: "Demo command received (not executed).", tone: "good" }, ...current].slice(0, 5));
    setInput("");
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
      <header className="topbar">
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
      </header>

      <div className="section-kicker"><span>01</span> SYSTEM OVERVIEW <i /> SECURE LOCAL SESSION</div>

      <section className="main-grid">
        <aside className="side-panel left-panel">
          <div className="panel-heading"><Activity size={14} /> <span>SYSTEM TELEMETRY</span><b>LIVE</b></div>
          <div className="metric"><div><span>CORE ENGINE</span><small>Desktop runtime</small></div><b className="good">READY</b></div>
          <div className="metric"><div><span>LOCAL STORAGE</span><small>Database layer</small></div><b className="muted">PENDING</b></div>
          <div className="metric"><div><span>AI CONNECTION</span><small>Provider gateway</small></div><b className="muted">NOT SET</b></div>
          <div className="metric"><div><span>VOICE SYSTEM</span><small>Input / output</small></div><b className="muted">OFFLINE</b></div>
          <div className="panel-divider" />
          <div className="panel-heading"><Cpu size={14} /><span>DEVICE STATUS</span></div>
          <div className="device-line"><HardDrive size={14}/><span>PLATFORM</span><b>{backend?.platform?.toUpperCase() ?? "WINDOWS"}</b></div>
          <div className="device-line"><Wifi size={14}/><span>NETWORK</span><b className="muted">UNVERIFIED</b></div>
          <div className="device-line"><Database size={14}/><span>MEMORY DB</span><b className="muted">NOT CREATED</b></div>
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
          <div className="core-footnote"><AudioLines size={13}/> AUDIO INTERFACE NOT YET CONFIGURED</div>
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

      <form className="command-dock" onSubmit={event => { event.preventDefault(); submit(); }}>
        <button className="mic-button" type="button" title="Voice input will be added in a later phase" disabled><Mic size={17}/></button>
        <div className="command-input"><span className="prompt-mark">›</span><input value={input} onChange={event => setInput(event.target.value)} placeholder="Type a command... (demo only)" aria-label="Command input"/><span className="input-state">LOCAL</span></div>
        <button className="send-button" type="submit" disabled={!input.trim()} aria-label="Submit demo command"><Send size={17}/></button>
      </form>
      {message && <div className="toast"><b>DEMO COMMAND RECEIVED</b><span>{message}</span><small>This is a visual test only. JARVIS has not executed the command.</small><button type="button" onClick={() => setMessage("")}><X size={13}/> CLOSE</button></div>}
      <footer className="bottom-bar">
        <div className="bottom-left"><span className="bottom-led" /> ALL LOCAL SYSTEMS NOMINAL</div>
        <div className="bottom-center">J.A.R.V.I.S. <span>—</span> PERSONAL AI</div>
        <div className="bottom-right">BUILD 0.1.0 <i /> WINDOWS DESKTOP</div>
      </footer>
    </main>
  );
}
