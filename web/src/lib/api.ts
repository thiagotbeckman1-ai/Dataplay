import { supabase } from "./supabase";

export const ERROR_TEXT: Record<string, string> = {
  insufficient_credits: "Você não tem créditos suficientes para esta análise.",
  unsupported_format: "Formato não aceito. Envie um vídeo MP4 ou MOV.",
  video_too_large: "O vídeo é maior que o limite do seu plano.",
  video_too_long: "O vídeo é mais longo que o limite do seu plano.",
  upload_not_found: "O envio não foi concluído. Tente novamente.",
  unauthorized: "Sua sessão expirou. Entre novamente.",
  quota_exceeded: "Você atingiu o limite diário desta função. Tente de novo amanhã.",
  ai_unavailable: "O treinador está indisponível agora. Sua mensagem não foi contada.",
  invalid_message: "Escreva uma mensagem de até 1000 caracteres.",
  unsupported_image: "Formato de imagem não aceito. Use JPG, PNG ou WebP.",
  image_too_large: "A imagem é maior que 8 MB.",
  invalid_racket: "Confira os campos: marca, modelo, formato, equilíbrio e peso (200 a 500 g, opcional).",
  identification_failed: "Não foi possível analisar a raquete agora. Tente de novo em instantes.",
  plan_unavailable: "Este plano ainda não está disponível para compra.",
  already_subscribed: "Você já tem uma assinatura ativa deste plano.",
  already_active: "Você já tem este acesso ativo.",
  no_customer: "Você ainda não tem pagamentos para gerenciar.",
  not_beach_tennis: "Esta parece ser uma raquete de outro esporte (por exemplo, tênis de quadra). Fotografe uma raquete de beach tennis.",
  not_identified: "Não consegui identificar a raquete. Tire outra foto mostrando bem a marca e o modelo, ou informe-os em \"Não é essa raquete?\".",
  invalid_tracking: "A marcação da quadra não é válida. Refaça a marcação ou envie sem ela.",
  analysis_not_ready: "A análise ainda não terminou.",
  video_expired: "O vídeo original já foi apagado (guardamos por 30 dias). Envie de novo para gerar os melhores momentos.",
  analysis_active: "Esta análise ainda está em andamento. Aguarde terminar para apagar.",
  not_found: "Não encontramos este item.",
  transcribe_unavailable: "O envio de áudio ainda não está ativado. Digite sua pergunta por enquanto.",
  transcribe_failed: "Não consegui transcrever o áudio agora. Tente de novo ou digite sua pergunta.",
  no_speech: "Não ouvi nada no áudio. Tente gravar de novo, mais perto do microfone.",
  audio_too_large: "O áudio ficou grande demais. Grave até 1 minuto.",
  invalid_audio: "Esse áudio não pôde ser usado. Tente gravar de novo.",
  style_locked: "Seu estilo já foi escolhido nesta compra. Você poderá trocar na próxima compra ou renovação.",
  internal: "Algo deu errado do nosso lado. Tente de novo em instantes.",
};

export async function callFunction<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const res = (error as { context?: Response }).context;
    const payload = res?.json ? await res.json().catch(() => null) : null;
    throw Object.assign(new Error(payload?.error ?? "internal"), { code: payload?.error ?? "internal" });
  }
  return data as T;
}

/** Upload direto ao Supabase Storage por URL assinada (multipart, como o supabase-js), com progresso e cancelamento. */
export function uploadFile(url: string, file: File, onProgress: (p: number) => void) {
  const xhr = new XMLHttpRequest();
  const done = new Promise<void>((resolve, reject) => {
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(Object.assign(new Error("upload"), { code: "upload_not_found" })));
    xhr.onerror = () => reject(Object.assign(new Error("upload"), { code: "upload_not_found" }));
    xhr.onabort = () => reject(Object.assign(new Error("cancelled"), { code: "cancelled" }));
    const form = new FormData();
    form.append("cacheControl", "3600");
    form.append("", file); // mesmo formato do uploadToSignedUrl do supabase-js
    xhr.send(form);
  });
  return { done, abort: () => xhr.abort() };
}

export function videoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); resolve(Number.isFinite(v.duration) ? v.duration : null); };
    v.onerror = () => resolve(null);
    v.src = URL.createObjectURL(file);
  });
}
