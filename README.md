# FormSaathi 🎙️

> **आपका फॉर्म भरने का साथी** — Voice-First & Photo-Guided Form Filling Assistant for Rural & Semi-Urban India

FormSaathi helps citizens who are not comfortable reading English or complex government/banking forms understand and fill **any** form simply by **speaking in Hindi** (including Bhojpuri, Awadhi, and Hinglish) or **taking a photo**.

---

## ✨ Key Capabilities

| Feature | How It Works |
|---|---|
| 🎙️ **Universal Voice Capture** | Records real audio via `MediaRecorder` and extracts clean English/digit values using Gemini multimodal AI — plus **Wispr Flow / Live Dictation** auto-submit mode |
| 🔊 **Human-Like Hindi Voice** | Speaks section guides, prompts, and confirmations in natural Indian Hindi via **Gemini Neural TTS** (`gemini-3.8-flash-lite-tts` with caching & prefetching) and automatic browser `speechSynthesis` fallback |
| 📸 **Photo & Screenshot Scan** | Snap a paper form or mobile screenshot; Gemini Vision identifies every blank box and explains *"kis jagah kya bharna hai"* in Hindi before filling |
| 🌐 **Any-URL Form Importer** | Paste any public online form URL to turn its fields into a step-by-step Hindi voice interview |
| 🧩 **Chrome Extension (Live Websites)** | Injects a floating Hindi voice assistant onto **any live website form** (Google Forms, government portals, bank sites) and fills inputs directly in the DOM |
| 📋 **Ready-to-Use Templates** | Built-in Bank Cash Deposit Slip, PAN / Sarkari Yojana Form, and Gram Panchayat Complaint (`Jan Sunwai`) |
| 📄 **PDF Export & WhatsApp Share** | Generates a clean A4 summary PDF client-side (`jsPDF`) and a one-tap WhatsApp summary |
| 📱 **Installable Mobile PWA** | Works on Android Chrome with offline shell caching (`manifest.json` + service worker) |

---

## 🚀 Quick Start

### Option 1: Docker (One-Command Startup)

Starts FormSaathi on port `3000` with a single command. **No `.env` file or secret keys are required to start and view the main screen** — built-in forms, automatic Hindi voice fallback, and PDF export work out of the box, while AI endpoints return a clear `"API key not set"` message until a key is provided.

```bash
docker compose up --build
```

Open **http://localhost:3000** in your browser.

To run Docker with AI features enabled:
```bash
GEMINI_API_KEY=your_gemini_api_key_here docker compose up --build
```

### Option 2: Local Node.js Development (Node 20+)

1. Install dependencies:
   ```bash
   npm install
   ```
2. *(Optional)* Copy `.env.example` to `.env.local` and add your [Google AI Studio](https://aistudio.google.com/app/apikey) key:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
3. Start the app:
   ```bash
   npm run dev
   ```
   Open **http://localhost:3000**.

---

## 🌍 Real-World Deployment & Usage

### 1. Mobile Users (PWA via HTTPS)
1. Deploy this repository to **Vercel** (or any Docker host behind HTTPS) and set `GEMINI_API_KEY` in environment variables.
2. Open the deployed URL in **Android Chrome** and tap **Add to Home Screen** (or the in-app install banner).
3. Users can tap **📸 फोटो खींचकर समझें / भरें** for paper forms, **🌐 वेबसाइट लिंक से फॉर्म भरें** for online forms, or choose a ready template.

### 2. CSC / Jan Seva Kendra & Desktop Operators (Chrome Extension)
1. Open Chrome → `chrome://extensions/` → enable **Developer mode**.
2. Click **Load unpacked** and select the `./extension` folder from this repository.
3. Open **any live website form**, click the **FormSaathi** extension icon, and click **🎙️ इस वेबसाइट का फॉर्म भरें**.
4. In the extension popup, you can point **FormSaathi Server URL** to your deployed URL (default: `http://localhost:3000`) or save a backup Gemini API key for direct mode.

---

## 🏗️ Project Structure

```text
├── Dockerfile                 # Multi-stage Node 20 Alpine standalone build
├── docker-compose.yml         # One-command startup on port 3000 (no .env required)
├── .env.example               # Placeholder environment variable template
├── extension/                 # Manifest V3 Chrome Extension (FormSaathi Live)
│   ├── manifest.json
│   ├── background.js          # Server + localhost/127.0.0.1 + direct Gemini fallback
│   ├── content.js             # Shadow DOM voice panel & live DOM form filler
│   ├── content.css            # Active/filled field highlights
│   ├── popup.html / popup.js  # Server URL, status check & API key settings
│   └── icons/
├── public/                    # PWA manifest, service worker (sw.js), app icons
└── src/
    ├── app/
    │   ├── page.tsx           # Main view router (Home / FormFiller / Scanner / URL)
    │   └── api/
    │       ├── process-voice/ # Gemini audio & text -> clean form value extraction
    │       ├── scan-form/     # Gemini Vision OCR -> Hindi field guide + structure
    │       ├── fetch-form/    # Fetches public form URLs -> Hindi voice fields
    │       ├── translate-fields/ # Translates live webpage fields for extension
    │       ├── tts/           # Gemini Neural Hindi TTS (WAV) with CORS
    │       └── health/        # Health check endpoint
    ├── components/
    │   ├── HomeScreen.tsx     # Auto-narrated Hindi home screen
    │   ├── FormFiller.tsx     # Voice loop, inline edit, PDF & WhatsApp export
    │   ├── FormRenderer.tsx   # Accessible field cards
    │   ├── PaperScanner.tsx   # Camera/upload + "kis jagah kya bharna hai" guide
    │   ├── UrlFormImporter.tsx
    │   ├── LiveTranscriptBar.tsx
    │   ├── VoiceButton.tsx
    │   └── PwaInstaller.tsx
    ├── hooks/
    │   ├── useVoiceAssistant.ts # MediaRecorder capture + natural Hindi TTS
    │   └── useWisprFlow.ts      # Auto-submit dictation hook
    ├── lib/gemini.ts          # Resilient Gemini Flash multi-model fallback chain
    ├── data/formTemplates.ts  # Built-in Hindi/English form templates
    ├── types/form.ts
    └── utils/
        ├── hindiTts.ts        # Neural TTS client cache, prefetch & browser fallback
        └── pdfGenerator.ts    # Client-side A4 PDF & WhatsApp summary generator
```

---

## 🛡️ API Endpoints

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/health` | `GET` | Service health check |
| `/api/process-voice` | `POST` | Converts spoken Hindi audio or text into clean formatted field values |
| `/api/scan-form` | `POST` | Analyzes a paper/screenshot form image and returns Hindi field guides |
| `/api/fetch-form` | `POST` | Parses a public form URL into voice-guided Hindi fields |
| `/api/translate-fields` | `POST` | Translates detected live webpage fields into Hindi prompts |
| `/api/tts` | `POST` | Generates natural Indian Hindi `audio/wav` speech via Gemini TTS |

---

## 🔒 Privacy & Resilience

- **Server-side API key:** `GEMINI_API_KEY` stays on the server (never bundled in client JS).
- **Ephemeral form data:** Form inputs remain in browser memory and are cleared on refresh; PDFs are generated locally on the device.
- **Graceful fallbacks:** Multi-model Gemini fallback chain on the backend + automatic on-device `speechSynthesis` fallback for TTS.

---

## 📄 License

MIT License — Free to use, modify, and deploy.
