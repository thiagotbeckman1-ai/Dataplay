FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core unzip && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# Modelos baixados ANTES do código: assim ficam em cache e não são baixados de novo a cada publicação.
# Detector de pessoas: YOLOX-s (Apache-2.0, uso comercial permitido), ~34 MB.
# Se o download falhar, a imagem sobe sem o modelo e o mapa de calor fica "indisponível" (a análise continua funcionando).
ENV PERSON_MODEL_PATH=/models/person.onnx PERSON_MODEL_FORMAT=yolox
RUN mkdir -p /models && node -e "fetch('https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_s.onnx').then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()}).then(b=>{if(b.byteLength<1e7)throw new Error('arquivo pequeno');require('fs').writeFileSync('/models/person.onnx',Buffer.from(b));console.log('modelo ok',b.byteLength)}).catch(e=>console.log('modelo NAO baixado',e.message))"

# Pose do corpo: RTMPose-m (OpenMMLab; código Apache-2.0), ~50 MB. VERSÃO FIXA: o nome do arquivo traz o hash do checkpoint
# e nada atualiza sozinho. Para trocar de modelo, mude POSE_MODEL_PATH. Sem o modelo, a pose fica "indisponível" e o resto funciona.
ENV POSE_MODEL_PATH=/models/pose.onnx
RUN cd /tmp && node -e "fetch('https://download.openmmlab.com/mmpose/v1/projects/rtmposev1/onnx_sdk/rtmpose-m_simcc-body7_pt-body7_420e-256x192-e48f03d0_20230504.zip').then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()}).then(b=>{if(b.byteLength<3e7)throw new Error('arquivo pequeno');require('fs').writeFileSync('/tmp/pose.zip',Buffer.from(b));console.log('pose zip ok',b.byteLength)}).catch(e=>console.log('pose NAO baixado',e.message))" \
 && (unzip -j -o /tmp/pose.zip '*end2end.onnx' -d /tmp/pose && mv /tmp/pose/end2end.onnx /models/pose.onnx && echo 'pose ok' || echo 'pose NAO extraido'); rm -rf /tmp/pose.zip /tmp/pose

COPY package*.json ./
RUN npm install --omit=dev
COPY tsconfig.json ./
COPY src ./src
COPY assets ./assets
CMD ["npx", "tsx", "src/index.ts"]
