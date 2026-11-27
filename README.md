# Sahayak

Hindi and Hinglish voice conversations that help older adults in Madhya Pradesh prepare for government scheme applications.

## Run on a Windows PC

Requires Node.js 20.9 or newer and Chrome or Edge. Tested with Node 24 and Edge.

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

## What works

- Recorded Hindi/Hinglish audio goes to Gemini for transcription, explicit fact extraction, corrections, and intent.
- TypeScript evaluates source-backed conditions for PM-KISAN and national IGNOAPS prerequisites. Unanswered facts stay unknown.
- Spoken read-back asks for confirmation before the preparation summary becomes available.
- Corrections reevaluate the assessment and clear a selection if its conditions no longer match.
- A native Hindi voice is used when available. Otherwise, Gemini TTS generates Hindi speech through the same server-side key.
- Repetition, explanations, one-question follow-ups, spoken checklist navigation, retry, text fallback, PDF download, and device file sharing when supported.
- Conversation details stay in browser memory. Refreshing or clearing removes the session. Audio and prompts are sent to Google for processing. Free-tier usage is subject to Google's current data-use terms.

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

With the local server running, `node tests/live-smoke.mjs` exercises the actual Gemini text and synthetic Hindi audio flow and creates the audio fixture. Then `node tests/browser-smoke.mjs` uses that fixture as a headless Edge microphone and checks the actual UI, download, correction, and connection retry. `node tests/browser-races.mjs` uses controlled fixtures to reproduce export and recorder concurrency failures without provider requests.

Unit tests exercise missing answers, exclusion rules, age boundaries, corrections, confirmation, and actual Hindi PDF generation. Browser and live checks use fictional profiles. Human microphone and ambient-noise results should be reported separately from synthetic-audio checks.

On 27 November, the user confirmed that the physical PC microphone and spoken Hindi reply both work. Ambient-noise performance has not been established.

Free-tier limits can interrupt speech or understanding. Errors retain the confirmed conversation and allow a retry. This prototype binds to localhost and has no multi-user authentication or shared-session persistence.

The bundled Geist and Noto Sans Devanagari fonts retain their SIL Open Font License notices in `public/fonts`.
