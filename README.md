# ContextCaptions — Context-Aware Smart Closed Captioning

**ContextCaptions** is a low-latency, multimodal closed-captioning system designed for deaf and hard-of-hearing (DHH) users. It pairs real-time speech transcription with environmental Sound Event Detection (SED), Speech Emotion Recognition (SER), lightweight speaker turn tracking, and a 3-tier HCI visual hierarchy engineered to reduce cognitive load.

---

## Run in Google Colab (Full Capacity on T4 GPU)

No local GPU or disk space required:

- **Launch the Full Live Web App (Whisper `small.en` FP16 + AST AudioSet 527 + Wav2Vec2 SER + HTTPS Tunnel):**
  [![Open Full App in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/Vansh300901/context-captions/blob/main/notebooks/run_full_app_colab.ipynb)
- **PEFT LoRA Fine-Tuning & Quantitative Evaluation (ESC-50 + Whisper + Macro-F1 / Confusion Matrix):**
  [![Open LoRA Fine-Tuning in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/Vansh300901/context-captions/blob/main/notebooks/lora_finetuning_and_eval.ipynb)

---

## Architecture Overview

```
Browser (Mic / Video / Audio File -> Web Audio 16kHz Mono PCM16)
   │  WebSocket (/ws/stream)
   ▼
FastAPI + Single-Worker Executor (Drop-stale-frame backpressure)
   ├── Speech VAD & Utterance Accumulator
   │     ├── Faster-Whisper (base.en, int8 CPU) -> Partial & Final Text
   │     ├── Wav2Vec2 SER + Acoustic Prosody     -> Emotion / Urgent / Whispered
   │     └── Acoustic Turn Tracker               -> Speaker 1 / 2 / 3
   ├── Rolling 3.0s Audio Window
   │     └── AST AudioSet (527-class sigmoid) [+ optional PEFT LoRA adapter]
   └── SoundEventDebouncer -> Tier 1 (Hazard) / Tier 1.5 (Attention) / Tier 3 (Ambient)
   │
   ▼  JSON Events (status, sound_events, caption, telemetry)
React + TypeScript Accessible UI
   ├── Tier 1 / 1.5: Fixed-height Hazard & Attention Banner (zero layout shift)
   ├── Tier 2: Speaker-coded Caption Stream (clickable rename, WCAG AAA themes)
   ├── Tier 3: Debounced Ambient Pill Bar (hidden in Calm Mode)
   └── Pop-Out Overlay (Doc PiP / BroadcastChannel) + SRT / VTT / TXT / JSON Export
```

---

## Local Setup (Apple M2 / macOS / Linux)

### 1. Backend (Python 3.11 via `uv`)
```bash
cd /Users/vansh/context-captions/backend
uv venv --python 3.11
uv pip install -e ".[dev]"
```

### 2. Frontend (React + Vite)
```bash
cd /Users/vansh/context-captions/frontend
npm install
```

### 3. Launch Both Servers
```bash
cd /Users/vansh/context-captions
./start.sh
```
Open **http://localhost:5173** in Chrome or Safari.

> **First run note:** Hugging Face will download `faster-whisper` (`base.en`), `MIT/ast-finetuned-audioset-10-10-0.4593`, and `superb/wav2vec2-base-superb-er` (~1.1 GB total) during background warmup. The UI shows live warmup status in the top banner.
>
> **Low disk space (< 2 GB free):** If Hugging Face cannot cache the AST/Wav2Vec2 models locally, ContextCaptions automatically falls back to lightweight spectral hazard/chime detection and acoustic prosody cues so `faster-whisper` captions continue working. You can also explicitly launch in lightweight mode (`ENABLE_SED=0 ENABLE_SER=0 ./start.sh`) or point `HF_HOME=/path/to/external/hf-cache` to a drive with more free space.

---

## Features & Upgrades Implemented
- **3-Tier Cognitive-Load UI:** Separates safety-critical hazards (`Fire Alarm`, `Siren`, `Breaking Glass`), attention cues (`Doorbell`, `Door Knock`), and ambient context (`Music`, `Laughter`) so speech remains easy to read.
- **Calm Mode:** One-click toggle that mutes non-critical ambient tags and softens emotional styling.
- **WCAG AAA Accessibility Drawer:** Dark, High-Contrast (`#000`/`#FFF`/`#FFE600`), and Light themes; `Atkinson Hyperlegible`, `Inter`, and `OpenDyslexic` fonts; adjustable font size (`16–36px`), line height, and reading width (`48–72ch`).
- **Dual Input Mode:** Live microphone (`noiseSuppression: false` so sirens aren't filtered out by the browser) **and** File Demo Mode with 3 built-in synthetic WAV scenes + local `.wav`/`.mp3`/`.mp4` playback.
- **Pop-Out Overlay & Multi-Format Export:** Floating caption bar synced via `BroadcastChannel`, plus `.srt`, `.vtt`, `.txt`, and `.json` exports containing speaker labels, emotion tags, and sound events.
- **Telemetry HUD & Benchmark Script:** Live per-stage latency (`ASR`, `SED`, `SER`, `RTF`) in the UI and an offline benchmark tool:
  ```bash
  cd /Users/vansh/context-captions/backend
  .venv/bin/python scripts/benchmark.py --runs 3
  ```

---

## PEFT LoRA Fine-Tuning (Google Colab)

To fine-tune on a free T4 GPU and plug your trained adapter into the local app:
1. Open `notebooks/lora_finetuning_and_eval.ipynb` in Google Colab (Runtime -> T4 GPU).
2. Run all cells to:
   - Curate `ashraq/esc50` sound events into Hazard / Attention / Ambient classes + emotion/speech subset.
   - Fine-tune **AST** with PEFT LoRA (`r=16`, targeting `query` & `value` attention projections, ~1.5% trainable params).
   - Fine-tune **Whisper-small** with PEFT LoRA to append inline contextual metadata tags (`[urgent]`, `[laughter]`, `[alarm]`).
   - Generate Macro-F1, confusion matrix, WER comparison, and latency plots.
3. Download the exported `sed_lora_adapter/` folder to `backend/models/sed_lora/` and start the backend with:
   ```bash
   SED_LORA_PATH=/Users/vansh/context-captions/backend/models/sed_lora .venv/bin/uvicorn app.main:app --port 8000
   ```
The backend automatically loads the LoRA adapter and runs `merge_and_unload()` for zero-overhead inference.

---

## Running Automated Tests
```bash
cd /Users/vansh/context-captions/backend
MOCK_MODELS=1 .venv/bin/pytest -v
```
