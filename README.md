# Sahayak

Hindi and Hinglish voice conversations that help older adults in Madhya Pradesh prepare for government scheme applications.

[Watch the Round 2 voice demo](https://youtu.be/bkGs37q-Xeo)

## Run with Docker Compose

From the repository root, with Docker Desktop or Docker Engine running:

```sh
docker compose up --build
```

Open http://127.0.0.1:3000 in Chrome or Edge and allow microphone access. The first build downloads dependencies and the multilingual Whisper small model. Once built, the default voice flow runs on CPU with no Gemini key, account, or cloud API. Use a machine with at least 4 GB available to Docker. Stop it with `docker compose down`.

If port 3000 is occupied, set `SAHAYAK_PORT` before starting and open that port instead.

Keyless mode is tuned for the Madhya Pradesh pension walkthrough below. It accepts spoken age corrections, Hindi confirmations, BPL answers, and checklist commands. Its speech and phrase matching are more limited than Gemini's. If a phrase misses, restate one fact or answer the current question with **हाँ**, **नहीं**, or **पता नहीं**.

## Optional Gemini development mode

Use Node.js 24 and Chrome or Edge.

```powershell
npm ci
```

For a fresh checkout, create `.env.local` from `.env.example` if it does not already exist, then put a Gemini API key in it. Preserve an existing key file. The key stays on the server and `.env.local` is excluded from Git.

```powershell
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

```env
GEMINI_API_KEY=your_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

```powershell
npm run dev
```

Open http://127.0.0.1:3000. Allow microphone access. Click **बोलना शुरू करें**, speak, then click **बात पूरी · भेजें**. Recording stops automatically after 45 seconds. **लिखकर बताएँ** provides text input, including input dictated with Wispr Flow.

For a production run, use `npm run build` and `npm start`.

## Try the pension voice walkthrough

Use a fictional applicant. For each spoken turn, click **बोलना शुरू करें**, speak, and click **बात पूरी · भेजें**. Wait for the Hindi reply before starting the next turn.

1. Say **“मैं मध्य प्रदेश के सीहोर से हूँ। मेरी उम्र साठ नहीं, बासठ साल है। मुझे वृद्धावस्था पेंशन की जानकारी चाहिए।”** Check that **आपकी जानकारी** shows age **62** and that the app reads back the corrected age.
2. Say **“हाँ, सही है।”** When the app asks about the BPL list, say **“हाँ, मेरे परिवार का नाम सरकारी बीपीएल सूची में है।”** Confirm the read-back with **“हाँ, सही है।”**
3. Look for **संभावित मेल** on the pension result. Listen to the first document requirement. Say **“अगला”** to hear the next one.
4. Click **तैयारी सूची डाउनलोड करें** and open `sahayak-preparation.pdf`. Check the confirmed age, the document checklist, and the official application instructions.

## What works

- Docker transcribes recordings locally with faster-whisper and extracts the supported facts and commands before evaluating the scheme rules. Optional Gemini mode uses server-side Gemini transcription and extraction.
- TypeScript evaluates source-backed conditions for PM-KISAN and national IGNOAPS prerequisites. Unanswered facts stay unknown.
- Spoken read-back asks for confirmation before the preparation summary becomes available.
- Corrections reevaluate the assessment and clear a selection if its conditions no longer match.
- A browser Hindi voice is used when available. The app falls back to local eSpeak NG in Docker or to Gemini TTS in Gemini mode.
- Repetition, explanations, one-question follow-ups, spoken checklist navigation, retry, text fallback, PDF download, and device file sharing when supported.
- Conversation details stay in browser memory and recordings are processed in memory. Refreshing or clearing removes the session. Gemini mode sends audio and prompts to Google for processing under its applicable terms.

## Scope and sources

This is a preparation assistant for two schemes. A potential match uses self-reported answers and requires official verification. The PDF is a preparation summary and does not submit an application.

PM-KISAN uses recorded cultivable land, the land-date/inheritance condition, and the institutional, employment, pension, tax, office-holder, and professional exclusions. The family definition is husband, wife, and minor children. There is no five-acre ceiling in this implementation.

IGNOAPS checks age at least 60 and membership of the official BPL household list. Local payment amounts, enrollment availability, and additional administrative documents require confirmation with the Madhya Pradesh authority. Those are not inferred from an age or income statement.

Sources checked on 27 November 2026

- [PM-KISAN revised operational guidelines](https://www.pmkisan.gov.in/Documents/Revised%20Operational%20Guidelines%20-%20PM-Kisan%20Scheme.pdf)
- [PM-KISAN official portal](https://pmkisan.gov.in/)
- [NSAP guidelines](https://nsap.nic.in/Guidelines/nsap_guidelines_oct2014.pdf)
- [Madhya Pradesh pension portal](https://socialsecurity.mp.gov.in/Home.aspx)

## Verification

```powershell
npm test
npm run typecheck
npm run build
```

The tests cover missing answers, exclusion rules, age boundaries, corrections, confirmation, and Hindi PDF generation. The recording demonstrates the same voice flow with a fictional applicant using Gemini mode.

Free-tier limits can interrupt speech or understanding. Errors retain the confirmed conversation and allow a retry. This prototype binds to localhost and has no multi-user authentication or shared-session persistence.

The bundled Geist and Noto Sans Devanagari fonts retain their SIL Open Font License notices in `public/fonts`.
