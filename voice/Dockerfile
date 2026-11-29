FROM python:3.12-slim-bookworm
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HUB_DISABLE_TELEMETRY=1 HF_HUB_DOWNLOAD_TIMEOUT=120 HF_HUB_DISABLE_XET=1
RUN apt-get update && apt-get install -y --no-install-recommends espeak-ng \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir --timeout 120 --retries 5 faster-whisper==1.2.1
RUN python -c "from faster_whisper.utils import download_model; download_model('small', output_dir='/opt/whisper')"
# faster-whisper 1.2.1 uses av.open(metadata_errors=...), which PyAV 19 removed.
RUN pip install --no-cache-dir --timeout 120 --retries 5 --no-deps av==16.1.0
COPY voice/server.py ./
USER 65534:65534
EXPOSE 8000
CMD ["python", "server.py"]
