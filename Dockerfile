# Playwright image already contains Chromium + fonts needed to render slides and Reels.
FROM mcr.microsoft.com/playwright:v1.50.0-noble
WORKDIR /app
# Free offline narration voice (Piper, female "lessac") for Reels. Kept outside the data volume.
ENV VOICES_DIR=/opt/voices
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv curl && rm -rf /var/lib/apt/lists/*
COPY scripts/setup-voice.sh scripts/
RUN bash scripts/setup-voice.sh
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
ENV DATA_DIR=/app/data
VOLUME ["/app/data"]
EXPOSE 3000
CMD ["node", "--no-warnings", "src/server.js"]
