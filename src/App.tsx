import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Activity, AudioLines, Command, Cpu, HardDrive, Mic, Power, Send, ShieldCheck, Wifi } from "lucide-react";

type BackendStatus = { app: string; platform: string; ready: boolean };

export default function App() {
  const [backend, setBackend] = useState<BackendStatus | null>(null);
  const [message, setMessage] = useState("");
  const [input, setInput] = useState("");
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    invoke<BackendStatus>("get_backend_status").then(setBackend).catch(() => setBackend(null));
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  function submit() {
    const value = input.trim();
    if (!value) return;
    setMessage(value);
    setInput("");
  }

  return (
    <main className="shell">
      <div className="grid-bg" />
      <header className="topbar">
        <div className="brand"><span className="brand-mark">J</span><div><b>J.A.R.V.I.S.</b><small>PERSONAL AUTONOMOUS AI SYSTEM</small></div></div>
        <div className="top-status"><span className="pulse-dot" /> LOCAL CORE <i /> {backend?.ready ? "BACKEND ONLINE" : "INITIALIZING"}</div>
        <div className="clock">{clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}<small>{clock.toLocaleDateString([], { weekday: "short", day: "2-digit", month: "short" }).toUpperCase()}</small></div>
      </header>

      <section className="main-grid">
        <aside className="side-panel left-panel">
          <div className="panel-heading"><Activity size={14}/> SYSTEM STATUS</div>
          <div className="metric"><span>CORE ENGINE</span><b className="good">READY</b></div>
          <div className="metric"><span>LOCAL MODE</span><b className="good">ACTIVE</b></div>
          <div className="metric"><span>AI CONNECTION</span><b className="muted">NOT CONFIGURED</b></div>
          <div className="metric"><span>VOICE INPUT</span><b className="muted">STANDBY</b></div>
          <div className="thin-rule" />
          <div className="panel-heading"><Cpu size={14}/> DEVICE</div>
          <div className="device-line"><HardDrive size={14}/><span>LOCAL STORAGE</span><b>READY</b></div>
          <div className="device-line"><Wifi size={14}/><span>NETWORK</span><b className="muted">UNVERIFIED</b></div>
          <div className="device-line"><ShieldCheck size={14}/><span>PERMISSIONS</span><b>GUARDED</b></div>
        </aside>

        <section className="core">
          <div className="core-label">JARVIS CORE INTERFACE <span>/// 01</span></div>
          <div className="reactor-wrap">
            <div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit orbit-three" />
            <div className="ticks" />
            <div className="reactor"><div className="reactor-inner"><span>J</span><small>ONLINE</small></div></div>
            <div className="orbit-point point-a" /><div className="orbit-point point-b" />
          </div>
          <div className="core-title">SYSTEM <strong>STANDBY</strong></div>
          <p className="core-subtitle">Awaiting your command. Local interface is operational.</p>
          <div className="waveform">{Array.from({ length:  forty }, (_, i) => <span key={i} style={{ height: `${8 + ((i * 17) % 27)}px` }} />)}</div>
          <div className="voice-hint"><AudioLines size={14}/> VOICE MODULE WILL BE ACTIVATED IN A FUTURE PHASE</div>
        </section>

        <aside className="side-panel right-panel">
          <div className="panel-heading"><Command size={14}/> ACTIVITY LOG</div>
          <div className="log-entry"><span className="log-time">00:00:01</span><p>JARVIS interface initialized.</p></div>
          <div className="log-entry"><span className="log-time">00:00:02</span><p>Local runtime check completed.</p></div>
          <div className="log-entry"><span className="log-time">00:00:03</span><p>Awaiting AI configuration.</p></div>
          <div className="thin-rule" />
          <div className="panel-heading"><ShieldCheck size={14}/> SECURITY</div>
          <div className="security-state"><span className="shield"><ShieldCheck size={19}/></span><div><b>PROTECTED MODE</b><small>External actions require authorization.</small></div></div>
          <div className="thin-rule" />
          <div className="panel-heading"><Power size={14}/> RUNTIME</div>
          <div className="runtime-value">{backend?.platform ?? "WINDOWS DESKTOP"}</div>
          <small className="runtime-note">{backend?.app ?? "LOCAL APPLICATION"} · {backend?.ready ? "CONNECTED" : "CONNECTING"}</small>
        </aside>
      </section>

      <footer className="command-dock">
        <button className="mic-button" title="Voice input is planned for a later phase" disabled><Mic size={18}/></button>
        <div className="command-input"><span className="prompt-mark">›</span><input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()} placeholder="Command interface is under development..." /><span className="input-state">LOCAL</span></div>
        <button className="send-button" onClick={submit} title="Submit local demo command"><Send size={17}/></button>
      </footer>
      {message && <div className="toast"><b>COMMAND RECEIVED</b><span>{message}</span><button onClick={() => setMessage("")}>DISMISS</button></div>}
      <div className="footer-meta"><span>J.A.R.V.I.S. v0.1.0</span><span>LOCAL-FIRST ARCHITECTURE</span><span>BUILD 2026.12</span></div>
    </main>
  );
}

const forty = 40;