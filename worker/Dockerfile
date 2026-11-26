FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY tsconfig.json ./
COPY src ./src
COPY assets ./assets
# Detector de pessoas: YOLOX-s (Apache-2.0, uso comercial permitido), ~34 MB, baixado na construção da imagem.
# Se o download falhar, a imagem sobe sem o modelo e o mapa de calor fica "indisponível" (a análise continua funcionando).
ENV PERSON_MODEL_PATH=/models/person.onnx PERSON_MODEL_FORMAT=yolox
RUN mkdir -p /models && node -e "fetch('https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_s.onnx').then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()}).then(b=>{if(b.byteLength<1e7)throw new Error('arquivo pequeno');require('fs').writeFileSync('/models/person.onnx',Buffer.from(b));console.log('modelo ok',b.byteLength)}).catch(e=>console.log('modelo NAO baixado',e.message))"
CMD ["npx", "tsx", "src/index.ts"]
