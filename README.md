# J.A.R.V.I.S. — Personal Autonomous AI System

A local-first Windows desktop assistant foundation. The desktop app, local data, and future automation tools run on the user's PC. Cloud AI is an optional capability and is not required to launch the shell.

## Current status

This repository contains the Phase 01 desktop foundation and a Windows GitHub Actions build pipeline. It is not yet a finished autonomous assistant: Gemini, voice, persistent memory, browser automation, and guarded desktop tools are planned integration stages.

## Stack

- Tauri 2 + Rust
- React + TypeScript + Vite
- Lightweight CSS HUD (no heavy 3D engine in the initial build)
- Windows NSIS installer via GitHub Actions

## Build locally

Requirements: Node.js LTS, Rust stable with the MSVC toolchain, Microsoft C++ Build Tools, and WebView2 Runtime.

```bash
npm install
npm run tauri dev
npm run tauri build
```

## AI model and voice

- Model: `gemini-3.5-flash-lite` through the Gemini Interactions API (falls back to `gemini-flash-lite-latest` if the model name is not found). Change `GEMINI_MODELS` in `src-tauri/src/lib.rs` to use another model.
- Startup: a synthesized power-up sound and a spoken greeting using the best British male Windows voice available. Replies are spoken too; use the speaker button next to the input to mute.
- Custom startup sound: put your own `startup.mp3` in `public/` and rebuild. It plays instead of the synthesized sound.
- Arabic replies use an Arabic Windows voice if one is installed (Settings > Time & language > Speech).

## Cloud build

Push to `main` or manually run **Build Windows Installer** from the Actions tab. Download the `jarvis-windows-installer` artifact from the completed workflow run.

## Security

Never commit API keys, credentials, personal data, or local database files. Gemini credentials will be configured locally in a future settings screen. Destructive or externally visible actions must require explicit user approval.

## Roadmap

1. Desktop foundation and HUD
2. Local SQLite memory and settings
3. Gemini API integration
4. Voice input/output and wake-word flow
5. Permissioned desktop tools
6. Browser agent
7. Task planner and autonomous execution
8. Security hardening, audit logs, and packaging
