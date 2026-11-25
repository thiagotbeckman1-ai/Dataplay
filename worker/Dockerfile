FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY tsconfig.json ./
COPY src ./src
COPY assets ./assets
# Modelo de pessoas (opcional): copie para /models/person.onnx e defina PERSON_MODEL_PATH=/models/person.onnx
CMD ["npx", "tsx", "src/index.ts"]
