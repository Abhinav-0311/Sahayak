import io
import json
import os
import struct
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import BoundedSemaphore

from faster_whisper import WhisperModel


model = WhisperModel(
    os.environ.get("WHISPER_MODEL_DIR", "/opt/whisper"),
    device="cpu",
    compute_type="int8",
    cpu_threads=min(os.cpu_count() or 2, 4),
    local_files_only=True,
)
transcription_slot = BoundedSemaphore(1)


class VoiceHandler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def send_body(self, status, content_type, body):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self.send_body(200, "text/plain", b"ok")
        else:
            self.send_error(404)

    def do_POST(self):
        limits = {"/transcribe": 10 * 1024 * 1024, "/speak": 7200}
        if self.path not in limits:
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= limits[self.path]:
                self.send_error(413)
                return
            body = self.rfile.read(length)
            if len(body) != length:
                self.send_error(400)
                return
        except (OSError, ValueError):
            self.send_error(400)
            return

        if self.path == "/speak":
            self.speak(body)
        else:
            self.transcribe(body)

    def speak(self, text):
        try:
            wave = bytearray(subprocess.run(
                ["espeak-ng", "-v", "hi", "-s", "150", "--stdout", "--stdin"],
                input=text,
                capture_output=True,
                check=True,
                timeout=12,
            ).stdout)
            # Piped eSpeak output uses placeholder lengths because stdout cannot seek.
            struct.pack_into("<I", wave, 4, len(wave) - 8)
            struct.pack_into("<I", wave, 40, len(wave) - 44)
        except (OSError, ValueError, struct.error, subprocess.SubprocessError):
            self.send_error(502)
            return
        self.send_body(200, "audio/wav", wave)

    def transcribe(self, audio):
        if not transcription_slot.acquire(blocking=False):
            self.send_error(429)
            return
        try:
            segments, _ = model.transcribe(
                io.BytesIO(audio),
                language="hi",
                beam_size=3,
                condition_on_previous_text=False,
                vad_filter=True,
            )
            transcript = " ".join(segment.text.strip() for segment in segments
                                  if segment.no_speech_prob < 0.65)
        except Exception as error:
            # Log the exception type only. Audio and transcripts stay out of logs.
            self.log_error("Transcription failed (%s)", type(error).__name__)
            self.send_error(422)
            return
        finally:
            transcription_slot.release()
        self.send_body(200, "application/json", json.dumps(
            {"transcript": transcript[:4000]}, ensure_ascii=False,
        ).encode("utf-8"))


ThreadingHTTPServer(("0.0.0.0", 8000), VoiceHandler).serve_forever()
