# FormSaathi 🎙️

> **आपका फॉर्म भरने का आसान साथी** — Voice-First Form Filling Assistant for Rural & Semi-Urban India

FormSaathi is a production-ready, mobile-first web application that lets users fill government and bank forms by **speaking in Hindi** (also understands Bhojpuri, Awadhi, Hinglish). No typing. No English literacy required.

---

## ✨ Features

| Feature | Details |
|---|---|
| 🎙️ Voice Input | Hindi STT via `webkitSpeechRecognition` (hi-IN) |
| 🤖 AI Extraction | Google Gemini 2.5 Flash — extracts clean values from noisy spoken input |
| 🔊 TTS | Browser `speechSynthesis` reads prompts & confirmations aloud in Hindi |
| 📋 3 Ready Forms | Bank Deposit Slip, PAN/Sarkari Yojana, Gram Panchayat Complaint |
| 📸 Scan Any Form | Camera/photo OCR via Gemini Vision — detects all fields automatically |
| 📄 PDF Export | Styled A4 PDF generated client-side with jsPDF |
| 📱 WhatsApp Share | Pre-formatted message with all filled values |
| 🔄 Easy Correction | "Dubara Bolein" + Edit button on every field |
| 📵 Offline-ready | Installs as PWA on Android Chrome |

---

## 🚀 Quick Start

### Option 1: Docker (One-Command Startup — Recommended)

Starts FormSaathi on port `3000` with a single command (no `.env` file required to boot and view the main screen; add `GEMINI_API_KEY` optionally to enable AI voice extraction & photo scan):

```bash
docker compose up --build
```

Then open **http://localhost:3000** in your browser.

To run with your Gemini API key:
```bash
GEMINI_API_KEY=your_gemini_api_key_here docker compose up --build
```

---

### Option 2: Local Node.js Setup

### 1. Prerequisites
- Node.js 18+ and pnpm (or npm)
- A [Google AI Studio](https://aistudio.google.com) API key (free tier works)

### 2. Clone & Install

```bash
git clone <your-repo-url>
cd FormSaathi
pnpm install
# or: npm install
```

### 3. Set up Environment

```bash
cp .env.example .env.local
```

Edit `.env.local`:
```
GEMINI_API_KEY=your_gemini_api_key_here
```

Get your API key free at: https://aistudio.google.com/app/apikey

### 4. Run Locally

```bash
pnpm dev
# or: npm run dev
```

Open http://localhost:3000 on your phone (use `--hostname 0.0.0.0` to expose on LAN):
```bash
pnpm dev -- --hostname 0.0.0.0
```

Then open `http://YOUR_LOCAL_IP:3000` on your Android phone.

---

## 📦 Deploy to Vercel (Recommended)

### Option A: One-click deploy
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new)

1. Import this repo to Vercel
2. Add Environment Variable: `GEMINI_API_KEY` = your key
3. Deploy — done in 2 minutes!

### Option B: Vercel CLI
```bash
npm i -g vercel
vercel
# Follow prompts, then add env var in Vercel dashboard
```

---

## 📱 Mobile Voice Setup

For best results on Android:
1. Open in **Chrome** browser
2. Allow **microphone permission** when prompted
3. For offline use: tap "Add to Home Screen" in Chrome menu

**Browser compatibility:**
- ✅ Chrome for Android (best)
- ✅ Edge for Android
- ⚠️ Safari iOS (limited SpeechRecognition support)
- ✅ Chrome for Desktop (testing)

---

## 🏗️ Project Structure

```
src/
├── app/
│   ├── layout.tsx          # Root layout, metadata, fonts
│   ├── page.tsx            # Main router (home/form/scanner)
│   ├── globals.css         # Tailwind + custom animations
│   └── api/
│       ├── process-voice/
│       │   └── route.ts    # Gemini: extract value from Hindi speech
│       └── scan-form/
│           └── route.ts    # Gemini Vision: detect form fields from photo
├── components/
│   ├── HomeScreen.tsx      # Mode selection — template or scan
│   ├── FormFiller.tsx      # Main voice conversation + form state
│   ├── FormRenderer.tsx    # Field list with active/filled styling
│   ├── VoiceButton.tsx     # Mic button with pulse rings + waveform
│   └── PaperScanner.tsx    # Camera/upload + AI form detection
├── hooks/
│   └── useVoiceAssistant.ts # STT + TTS hook
├── data/
│   └── formTemplates.ts    # 3 built-in form templates
├── types/
│   └── form.ts             # TypeScript interfaces
└── utils/
    └── pdfGenerator.ts     # jsPDF A4 export + WhatsApp share
```

---

## 🛡️ API Routes

### `POST /api/process-voice`
Extracts clean English values from Hindi/Hinglish voice input.

**Request:**
```json
{
  "transcript": "Mera naam Rameshwar Prasad Yadav hai",
  "fieldName": "Full Name",
  "fieldType": "text",
  "fieldFormat": null
}
```

**Response:**
```json
{
  "extractedValue": "Rameshwar Prasad Yadav",
  "hindiConfirmation": "Theek hai, Rameshwar Prasad Yadav likh diya hai."
}
```

### `POST /api/scan-form`
Sends a form image to Gemini Vision to detect all fields.

**Request:**
```json
{
  "imageBase64": "...(base64 image)...",
  "mimeType": "image/jpeg"
}
```

**Response:**
```json
{
  "formTitle": "Ration Card Form",
  "formTitleHindi": "राशन कार्ड फॉर्म",
  "greeting": "Namaste! Ration card form bharte hain...",
  "fields": [...]
}
```

---

## 🌐 Language Support

FormSaathi is tuned for:
- **Hindi** (primary — Devanagari & Roman script)
- **Bhojpuri** (spoken Hindi variants, number words)
- **Awadhi** (number words, regional pronunciations)
- **Hinglish** (mixed Hindi-English, common in urban settings)

Number word conversions handled:
> `ek do teen char paanch chhah saat aath nau shunya`
> `das, bees, pachaas, so, hazaar, lakh`

---

## 🔒 Privacy & Security

- API key is server-side only — never exposed to client
- Voice data is processed in real-time and not stored
- Form data lives only in browser memory — cleared on page refresh
- PDF generated client-side — no data leaves your device for PDF export

---

## 🧩 Chrome Extension (Fill ANY Live Website)

FormSaathi includes a Manifest V3 Chrome Extension in `extension/` so operators or desktop users can fill **any live website form** (PM-KISAN, Google Forms, bank portals, scholarship sites) by voice or Wispr Flow:

1. Start the FormSaathi server (`npm.cmd run dev`) or deploy it to Vercel.
2. Open Chrome → `chrome://extensions/` → enable **Developer mode** (top right).
3. Click **Load unpacked** → select `c:\Users\ASUS\Desktop\FormSaathi\extension`.
4. Open **any website with a form**, click the **FormSaathi** extension icon, and click **🎙️ इस वेबसाइट का फॉर्म भरें**.
5. If deployed on Vercel, paste your Vercel URL into the Extension popup and click **Save**.

---

## 🤝 Contributing

Pull requests welcome! Key areas:
- Add more regional languages (Marathi, Gujarati, Bengali)
- Offline AI mode using on-device models
- Persistent form drafts via IndexedDB
- More form templates (driving licence, aadhaar update, etc.)

---

## 📄 License

MIT License — Free to use, modify, and deploy.

---

*Built with ❤️ for rural India — using Next.js, Tailwind CSS, Google Gemini AI*
