"use client";

import { useEffect, useRef, useState } from "react";
import { displayValue, fields, schemes } from "../lib/schemes";
import type { ProfileKey, SchemeId } from "../lib/schemes";
import type { ConversationResult } from "../lib/conversation";
import type { Session } from "../lib/validation";

const greeting =
  "नमस्ते। आप किस राज्य में रहते हैं, आपकी उम्र क्या है, और किस तरह की मदद चाहते हैं? आप हिंदी या हिंग्लिश में बोल सकते हैं।";
const initial: Session = {
  profile: {},
  selected: null,
  checklistIndex: 0,
  questionKey: null,
  confirmationPending: false,
  lastReply: greeting,
};
type Phase = "idle" | "requesting" | "recording" | "processing" | "speaking";
type Message = { role: "user" | "assistant"; text: string };
type Input = { text: string } | { audio: Blob };

export default function Sahayak() {
  const [session, setSession] = useState<Session>(initial);
  const [result, setResult] = useState<ConversationResult | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [textOpen, setTextOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [speechNotice, setSpeechNotice] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const recordingTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const playback = useRef<HTMLAudioElement | null>(null);
  const playbackUrl = useRef<string | null>(null);
  const speechAbort = useRef<AbortController | null>(null);
  const requestAbort = useRef<AbortController | null>(null);
  const downloadAbort = useRef<AbortController | null>(null);
  const pendingInput = useRef<Input | null>(null);
  const epoch = useRef(0);
  const speechEpoch = useRef(0);
  const busy = useRef(false);
  const speechCache = useRef(new Map<string, Blob>());
  const bottom = useRef<HTMLDivElement | null>(null);
  const voices = useRef<SpeechSynthesisVoice[]>([]);
  const audioRecording = phase === "recording";
  const waiting = phase === "processing" || phase === "requesting";
  const profileKeys = Object.keys(session.profile) as ProfileKey[];
  const selectedScheme = schemes.find(
    (scheme) => scheme.id === session.selected,
  );
  const ready = Boolean(result?.ready && !session.confirmationPending);

  function stopSpeech() {
    speechEpoch.current += 1;
    window.speechSynthesis?.cancel();
    speechAbort.current?.abort();
    playback.current?.pause();
    playback.current = null;
    if (playbackUrl.current) URL.revokeObjectURL(playbackUrl.current);
    playbackUrl.current = null;
  }

  function releaseMicrophone() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (recordingTimer.current) clearInterval(recordingTimer.current);
    recordingTimer.current = null;
  }

  useEffect(() => {
    const updateVoices = () => {
      voices.current = window.speechSynthesis?.getVoices() || [];
    };
    updateVoices();
    window.speechSynthesis?.addEventListener("voiceschanged", updateVoices);
    return () => {
      epoch.current += 1;
      requestAbort.current?.abort();
      downloadAbort.current?.abort();
      window.speechSynthesis?.removeEventListener(
        "voiceschanged",
        updateVoices,
      );
      stopSpeech();
      if (recorder.current?.state === "recording") recorder.current.stop();
      releaseMicrophone();
    };
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "instant", block: "nearest" });
  }, [messages, error]);

  async function speak(reply: string) {
    stopSpeech();
    const speechId = speechEpoch.current;
    setSpeechNotice("");
    setPhase("speaking");
    const hindiVoice = voices.current.find((voice) =>
      /^hi(?:-|_)/i.test(voice.lang),
    );
    if (hindiVoice) {
      const utterance = new SpeechSynthesisUtterance(reply);
      utterance.voice = hindiVoice;
      utterance.lang = "hi-IN";
      utterance.rate = 0.92;
      utterance.onend = () => {
        if (speechId === speechEpoch.current) setPhase("idle");
      };
      utterance.onerror = () => {
        if (speechId !== speechEpoch.current) return;
        setPhase("idle");
        setSpeechNotice("आवाज़ नहीं चल सकी। जवाब पढ़ें या फिर सुनें दबाएँ।");
      };
      window.speechSynthesis.speak(utterance);
      return;
    }
    try {
      let blob = speechCache.current.get(reply);
      if (!blob) {
        const controller = new AbortController();
        speechAbort.current = controller;
        const response = await fetch("/api/speech", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: reply }),
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(50000),
          ]),
        });
        if (!response.ok) {
          const body = await response.json();
          throw new Error(body.error || "आवाज़ नहीं चल सकी।");
        }
        blob = await response.blob();
        if (speechCache.current.size >= 4)
          speechCache.current.delete(speechCache.current.keys().next().value!);
        speechCache.current.set(reply, blob);
      }
      if (speechId !== speechEpoch.current) return;
      const url = URL.createObjectURL(blob);
      playbackUrl.current = url;
      const audio = new Audio(url);
      playback.current = audio;
      audio.onended = () => {
        if (speechId !== speechEpoch.current) return;
        setPhase("idle");
        URL.revokeObjectURL(url);
        playbackUrl.current = null;
      };
      await audio.play();
    } catch (cause) {
      if (speechId !== speechEpoch.current) return;
      setPhase("idle");
      setSpeechNotice(
        cause instanceof Error
          ? cause.message
          : "आवाज़ नहीं चल सकी। जवाब स्क्रीन पर है।",
      );
    }
  }

  async function send(input: Input) {
    if (busy.current) return;
    busy.current = true;
    stopSpeech();
    const requestId = ++epoch.current;
    downloadAbort.current?.abort();
    setDownloading(false);
    pendingInput.current = input;
    setPhase("processing");
    setError("");
    setSpeechNotice("");
    const controller = new AbortController();
    requestAbort.current = controller;
    const form = new FormData();
    form.append("session", JSON.stringify(session));
    if ("text" in input) form.append("text", input.text);
    else form.append("audio", input.audio, "voice-turn.webm");
    try {
      const response = await fetch("/api/turn", {
        method: "POST",
        body: form,
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(60000),
        ]),
      });
      const body = await response.json();
      if (requestId !== epoch.current) return;
      if (!response.ok)
        throw new Error(body.error || "जवाब नहीं मिल सका। दोबारा कोशिश करें।");
      const next = body as ConversationResult;
      setSession({
        profile: next.profile,
        selected: next.selected,
        checklistIndex: next.checklistIndex,
        questionKey: next.questionKey,
        confirmationPending: next.confirmationPending,
        lastReply: next.reply,
      });
      setResult(next);
      setMessages((previous) => [
        ...previous,
        { role: "user", text: next.transcript },
        { role: "assistant", text: next.reply },
      ]);
      pendingInput.current = null;
      setText("");
      setTextOpen(false);
      busy.current = false;
      void speak(next.reply);
    } catch (cause) {
      if (requestId !== epoch.current) return;
      setError(
        cause instanceof Error &&
          cause.name !== "TimeoutError" &&
          !(cause instanceof TypeError)
          ? cause.message
          : "जवाब आने में देर हो रही है। आपकी बातचीत यहीं है। फिर कोशिश करें।",
      );
      setPhase("idle");
    } finally {
      if (requestId === epoch.current) busy.current = false;
    }
  }

  async function startRecording() {
    if (busy.current || recorder.current?.state === "recording") return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError(
        "इस ब्राउज़र में रिकॉर्डिंग उपलब्ध नहीं है। Chrome या Edge में localhost खोलें, या संदेश लिखें।",
      );
      setTextOpen(true);
      return;
    }
    busy.current = true;
    stopSpeech();
    setError("");
    setSpeechNotice("");
    setPhase("requesting");
    const recordingId = ++epoch.current;
    downloadAbort.current?.abort();
    setDownloading(false);
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (recordingId !== epoch.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const nextRecorder = new MediaRecorder(
        media,
        mimeType ? { mimeType } : undefined,
      );
      const chunks: BlobPart[] = [];
      let failed = false;
      nextRecorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      nextRecorder.onerror = () => {
        failed = true;
        if (recordingId !== epoch.current || recorder.current !== nextRecorder)
          return;
        releaseMicrophone();
        busy.current = false;
        setPhase("idle");
        setError("रिकॉर्डिंग रुक गई। दोबारा बोलें या लिखें।");
      };
      nextRecorder.onstop = () => {
        if (recordingId !== epoch.current || recorder.current !== nextRecorder)
          return;
        releaseMicrophone();
        if (failed) return;
        busy.current = false;
        const blob = new Blob(chunks, { type: nextRecorder.mimeType });
        if (blob.size < 100) {
          setPhase("idle");
          setError("रिकॉर्डिंग खाली है। फिर बोलें।");
          return;
        }
        void send({ audio: blob });
      };
      recorder.current = nextRecorder;
      nextRecorder.start(250);
      setSeconds(0);
      setPhase("recording");
      let elapsed = 0;
      recordingTimer.current = setInterval(() => {
        elapsed += 1;
        setSeconds(elapsed);
        if (elapsed >= 45 && nextRecorder.state === "recording")
          nextRecorder.stop();
      }, 1000);
    } catch (cause) {
      if (recordingId !== epoch.current) return;
      releaseMicrophone();
      busy.current = false;
      setPhase("idle");
      setTextOpen(true);
      const denied =
        cause instanceof DOMException && cause.name === "NotAllowedError";
      setError(
        denied
          ? "माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र के साइट सेटिंग में माइक्रोफ़ोन चालू करें, फिर कोशिश करें। नीचे लिख भी सकते हैं।"
          : "माइक्रोफ़ोन नहीं खुल सका। डिवाइस की सेटिंग जाँचें या संदेश लिखें।",
      );
    }
  }

  function clearConversation() {
    if (!window.confirm("बातचीत और आपकी बताई जानकारी मिटाएँ?")) return;
    epoch.current += 1;
    requestAbort.current?.abort();
    downloadAbort.current?.abort();
    setDownloading(false);
    stopSpeech();
    if (recorder.current?.state === "recording") recorder.current.stop();
    releaseMicrophone();
    busy.current = false;
    pendingInput.current = null;
    speechCache.current.clear();
    setSession(initial);
    setMessages([]);
    setResult(null);
    setError("");
    setSpeechNotice("");
    setDownloadError("");
    setText("");
    setPhase("idle");
    setTextOpen(false);
  }

  async function downloadSummary(share = false) {
    if (
      !session.selected ||
      !ready ||
      downloading ||
      audioRecording ||
      waiting ||
      busy.current
    )
      return;
    const downloadId = epoch.current;
    const controller = new AbortController();
    downloadAbort.current = controller;
    setDownloading(true);
    setDownloadError("");
    try {
      const response = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile: session.profile,
          selected: session.selected,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error);
      }
      const blob = await response.blob();
      if (downloadId !== epoch.current || controller.signal.aborted) return;
      const file = new File([blob], "sahayak-preparation.pdf", {
        type: "application/pdf",
      });
      if (share && navigator.canShare?.({ files: [file] }))
        await navigator.share({ files: [file], title: "Sahayak · तैयारी सूची" });
      else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
    } catch (cause) {
      if (downloadId !== epoch.current) return;
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setDownloadError(
        cause instanceof Error
          ? cause.message
          : "डाउनलोड नहीं हो सका। फिर कोशिश करें।",
      );
    } finally {
      if (downloadId === epoch.current) setDownloading(false);
    }
  }

  const phaseText = {
    idle: "अपनी गति से बात करें",
    requesting: "माइक्रोफ़ोन खुल रहा है…",
    recording: `सुन रहा हूँ · ${seconds}s / 45s`,
    processing: "आपकी बात समझ रहा हूँ…",
    speaking: "जवाब सुनिए · बीच में बोल सकते हैं",
  }[phase];

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="/" aria-label="Sahayak होम">
          <span className="brand-mark" aria-hidden="true">
            स
          </span>
          <span>
            sahayak<span className="brand-dot">.</span>
          </span>
        </a>
        <div className="header-context">
          <span className="live-dot" />
          मध्य प्रदेश <span className="context-divider">/</span> हिंदी + Hinglish
        </div>
        <button
          className="text-button clear-button"
          onClick={clearConversation}
          disabled={!messages.length && !profileKeys.length && phase === "idle"}
        >
          नई बातचीत <span aria-hidden="true">↗</span>
        </button>
      </header>

      <main>
        <div className="page-intro">
          <p className="eyebrow">आपकी बात से, आपकी मदद तक</p>
          <h1>
            अपनी बात कहिए।
            <br />
            <span>अगला कदम जानिए।</span>
          </h1>
          <p className="intro-description">
            सरकारी योजनाओं की शर्तें और तैयारी समझें।
            <br className="mobile-break" /> एक आसान बातचीत में, हिंदी में।
          </p>
        </div>

        <div className="workspace">
          <section
            className="conversation-panel"
            aria-label="योजना सहायक से बातचीत"
          >
            <div className="panel-heading">
              <div className="assistant-identity">
                <span className="assistant-avatar" aria-hidden="true">
                  स
                </span>
                <div>
                  <h2>आपका सहायक</h2>
                  <p>बोलें, पूछें, और कभी भी सुधारें</p>
                </div>
              </div>
              <span className="private-note">बातचीत इस सत्र तक</span>
            </div>
            <div
              className={`conversation ${messages.length ? "has-messages" : ""}`}
              role="log"
              aria-label="बातचीत के संदेश"
              aria-live="polite"
              aria-relevant="additions"
            >
              {!messages.length ? (
                <div className="welcome-message">
                  <div className="welcome-symbol" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                  <h3>नमस्ते, मैं सुन रहा हूँ।</h3>
                  <p>{greeting}</p>
                  <button
                    className="text-button listen-button"
                    onClick={() => void speak(greeting)}
                    disabled={waiting || audioRecording}
                  >
                    नमस्ते सुनें <span aria-hidden="true">↗</span>
                  </button>
                </div>
              ) : (
                messages.map((message, index) => (
                  <article
                    key={index}
                    className={`message message-${message.role}`}
                  >
                    <p className="message-author">
                      {message.role === "user" ? "आपने कहा" : "सहायक"}
                    </p>
                    <p>{message.text}</p>
                  </article>
                ))
              )}
              <div ref={bottom} />
            </div>

            <div className="composer">
              <p
                className={`phase-label ${audioRecording ? "is-recording" : ""}`}
                role="status"
              >
                <span className={waiting ? "spinner" : "status-dot"} />
                {phaseText}
              </p>
              {error && (
                <div className="error-message" role="alert">
                  <p>{error}</p>
                  {pendingInput.current && (
                    <button
                      className="text-button"
                      onClick={() =>
                        pendingInput.current && void send(pendingInput.current)
                      }
                      disabled={waiting || audioRecording}
                    >
                      फिर कोशिश करें ↗
                    </button>
                  )}
                </div>
              )}
              {speechNotice && (
                <p className="speech-notice" role="status">
                  {speechNotice}
                </p>
              )}
              <div className="composer-actions">
                <button
                  className={`mic-button ${audioRecording ? "recording" : ""}`}
                  onClick={() =>
                    audioRecording
                      ? recorder.current?.stop()
                      : void startRecording()
                  }
                  disabled={waiting}
                  aria-label={
                    audioRecording ? "रिकॉर्डिंग रोकें और भेजें" : "बोलना शुरू करें"
                  }
                >
                  <span
                    className={audioRecording ? "stop-icon" : "microphone-icon"}
                    aria-hidden="true"
                  />
                  {audioRecording
                    ? "बात पूरी · भेजें"
                    : waiting
                      ? "थोड़ा रुकिए…"
                      : "बोलना शुरू करें"}
                </button>
                <button
                  className="secondary-button type-toggle"
                  onClick={() => setTextOpen(!textOpen)}
                  disabled={waiting || audioRecording}
                  aria-expanded={textOpen}
                >
                  {textOpen ? "लिखना बंद करें" : "लिखकर बताएँ"}
                </button>
              </div>
              {textOpen && (
                <form
                  className="text-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (text.trim()) void send({ text });
                  }}
                >
                  <label htmlFor="message-input">आपका संदेश</label>
                  <textarea
                    id="message-input"
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    placeholder="जैसे — मेरी उम्र 65 साल है, मैं मध्य प्रदेश से हूँ…"
                    maxLength={4000}
                    rows={2}
                    autoFocus
                    disabled={waiting || audioRecording}
                  />
                  <button
                    type="submit"
                    className="send-button"
                    disabled={!text.trim() || waiting || audioRecording}
                  >
                    संदेश भेजें <span aria-hidden="true">↑</span>
                  </button>
                </form>
              )}
              <div className="playback-actions">
                {phase === "speaking" ? (
                  <button
                    className="text-button"
                    onClick={() => {
                      stopSpeech();
                      setPhase("idle");
                    }}
                  >
                    आवाज़ रोकें
                  </button>
                ) : (
                  messages.length > 0 && (
                    <button
                      className="text-button"
                      disabled={waiting || audioRecording}
                      onClick={() => void speak(session.lastReply)}
                    >
                      जवाब फिर सुनें
                    </button>
                  )
                )}
                <span>“दोबारा बोलो” या “पता नहीं” कह सकते हैं</span>
              </div>
            </div>
          </section>

          <aside className="details-panel" aria-label="आपकी जानकारी और योजनाएँ">
            <section className="profile-section">
              <div className="section-heading">
                <h2>आपकी जानकारी</h2>
                {profileKeys.length > 0 && (
                  <span className="detail-count">{profileKeys.length} बातें</span>
                )}
              </div>
              {profileKeys.length ? (
                <>
                  <dl className="profile-list">
                    {profileKeys.map((key) => (
                      <div key={key}>
                        <dt>{fields[key].label}</dt>
                        <dd>{displayValue(session.profile[key]!)}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="profile-hint">
                    {session.confirmationPending
                      ? "सही है तो “हाँ” कहें। गलत है तो बोलकर सुधारें।"
                      : "सुधारने के लिए कहें — “उम्र 62 नहीं, 65 है।”"}
                  </p>
                </>
              ) : (
                <p className="empty-profile">
                  आप जो बताएँगे, वह यहाँ दिखेगा।
                  <br />
                  हर बात बोलकर सुधार सकते हैं।
                </p>
              )}
            </section>

            <section className="schemes-section">
              <div className="section-heading">
                <h2>इन योजनाओं से शुरू करें</h2>
              </div>
              <div className="scheme-list">
                {schemes.map((scheme) => {
                  const assessment = result?.assessments.find(
                    (item) => item.id === scheme.id,
                  );
                  const status = assessment?.status;
                  const label =
                    status === "potential"
                      ? "संभावित मेल"
                      : status === "unmet"
                        ? "एक शर्त पूरी नहीं"
                        : status === "outside"
                          ? "राज्य की जानकारी चाहिए"
                          : "जानकारी चाहिए";
                  return (
                    <article
                      className={`scheme-card ${scheme.id === session.selected ? "selected" : ""}`}
                      key={scheme.id}
                    >
                      <div className="scheme-card-top">
                        <span className="scheme-category">
                          {scheme.category}
                        </span>
                        <span className="scheme-benefit">{scheme.benefit}</span>
                      </div>
                      <h3>{scheme.name}</h3>
                      <p className="scheme-description">{scheme.description}</p>
                      <div
                        className={`scheme-status status-${status || "unknown"}`}
                      >
                        <span />
                        {label}
                      </div>
                      {assessment?.reasons.map((reason) => (
                        <p className="unmet-reason" key={reason}>
                          {reason}
                        </p>
                      ))}
                      <div className="scheme-bottom">
                        <button
                          className="text-button"
                          disabled={
                            waiting ||
                            audioRecording ||
                            status === "unmet" ||
                            status === "outside"
                          }
                          onClick={() =>
                            void send({
                              text:
                                scheme.id === "pension"
                                  ? "मुझे वृद्धावस्था पेंशन की तैयारी समझाइए"
                                  : "मुझे पीएम किसान की तैयारी समझाइए",
                            })
                          }
                        >
                          इसकी जानकारी लें <span aria-hidden="true">↗</span>
                        </button>
                        <a
                          className="source-link"
                          href={scheme.source}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`${scheme.name} का सरकारी स्रोत`}
                        >
                          स्रोत ↗
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {ready && selectedScheme && (
              <section className="summary-section">
                <span className="summary-check" aria-hidden="true">
                  ✓
                </span>
                <h2>आपका अगला कदम तैयार है।</h2>
                <p>
                  {selectedScheme.name} की दस्तावेज़ सूची और आधिकारिक निर्देश साथ ले
                  जाएँ।
                </p>
                <button
                  className="download-button"
                  onClick={() => void downloadSummary()}
                  disabled={downloading || audioRecording || waiting}
                >
                  {downloading ? "सूची बन रही है…" : "तैयारी सूची डाउनलोड करें"}{" "}
                  <span aria-hidden="true">↓</span>
                </button>
                {typeof navigator !== "undefined" &&
                  typeof navigator.share === "function" && (
                    <button
                      className="text-button"
                      disabled={downloading || audioRecording || waiting}
                      onClick={() => void downloadSummary(true)}
                    >
                      सूची शेयर करें ↗
                    </button>
                  )}
                {downloadError && (
                  <p className="error-message" role="alert">
                    {downloadError}
                  </p>
                )}
              </section>
            )}
            <p className="verification-note">
              यह तैयारी में मदद है। अंतिम पात्रता और लाभ की स्वीकृति संबंधित सरकारी विभाग
              करता है। स्रोत जाँच — 27 नवम्बर 2026।
            </p>
          </aside>
        </div>
      </main>
      <footer className="site-footer">
        <p>आधार या बैंक खाता नंबर यहाँ साझा न करें।</p>
        <p>
          Team Augment <span aria-hidden="true">·</span> Build for Bharat
        </p>
      </footer>
    </div>
  );
}
