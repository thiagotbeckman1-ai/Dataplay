import { useRef, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";
import { VideoView, useVideoPlayer } from "expo-video";
import { Button, Card, Field, H, P } from "@/lib/ui";
import { callFunction, ERROR_TEXT } from "@/lib/api";
import { useAnalysisCost, useCredits, usePlan } from "@/lib/queries";
import { c } from "@/lib/theme";

type Picked = { uri: string; name: string; mime: string; size: number; seconds: number | null };

function Preview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri);
  return <VideoView player={player} style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 14, backgroundColor: "#000" }} nativeControls />;
}

export default function NewAnalysis() {
  const router = useRouter(); const qc = useQueryClient();
  const cost = useAnalysisCost("full"); const credits = useCredits(); const plan = usePlan();
  const [video, setVideo] = useState<Picked | null>(null);
  const [title, setTitle] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const task = useRef<FileSystem.UploadTask | null>(null);
  const cancelled = useRef(false);

  const limitMb = plan.data?.max_video_mb; const limitSec = plan.data?.max_video_seconds;
  const enough = (credits.data?.available_credits ?? 0) >= (cost.data ?? 1);

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], quality: 1 });
    if (res.canceled) return;
    const a = res.assets[0];
    const name = a.fileName ?? "video.mp4";
    const mime = a.mimeType ?? (name.toLowerCase().endsWith(".mov") ? "video/quicktime" : "video/mp4");
    const seconds = a.duration ? a.duration / 1000 : null;
    const size = a.fileSize ?? 0;
    if (!["video/mp4", "video/quicktime", "video/x-m4v"].includes(mime)) return Alert.alert("Formato não aceito", ERROR_TEXT.unsupported_format);
    if (limitMb && size > limitMb * 1024 * 1024) return Alert.alert("Vídeo grande demais", `O limite do seu plano é ${limitMb} MB.`);
    if (limitSec && seconds && seconds > limitSec) return Alert.alert("Vídeo longo demais", `O limite do seu plano é ${Math.round(limitSec / 60)} min.`);
    setVideo({ uri: a.uri, name, mime, size, seconds });
    if (!title) setTitle(name.replace(/\.[^.]+$/, "").slice(0, 60));
  };

  const run = async () => {
    if (!video) return;
    setBusy(true); setProgress(0); cancelled.current = false;
    let jobId: string | null = null;
    try {
      const created = await callFunction<{ jobId: string; uploadUrl: string }>("create-analysis", {
        idempotencyKey: Crypto.randomUUID(), title: title.trim(), analysisType: "full", filename: video.name,
        mimeType: video.mime, sizeBytes: video.size, durationSeconds: video.seconds,
      });
      jobId = created.jobId;
      task.current = FileSystem.createUploadTask(created.uploadUrl, video.uri, {
        httpMethod: "PUT", uploadType: FileSystem.FileSystemUploadType.MULTIPART, fieldName: "file", mimeType: video.mime, parameters: { cacheControl: "3600" },
      }, (p) => setProgress(p.totalBytesExpectedToSend ? p.totalBytesSent / p.totalBytesExpectedToSend : 0));
      const up = await task.current.uploadAsync();
      if (cancelled.current) throw Object.assign(new Error("cancelled"), { code: "cancelled" });
      if (!up || up.status < 200 || up.status >= 300) throw Object.assign(new Error("upload"), { code: "upload_not_found" });
      await callFunction("complete-upload", { jobId });
      qc.invalidateQueries();
      router.replace({ pathname: "/analysis/[id]", params: { id: jobId } });
    } catch (e: any) {
      if (jobId) await callFunction("cancel-analysis", { jobId }).catch(() => {}); // devolve o crédito reservado
      qc.invalidateQueries();
      if (e?.code !== "cancelled") Alert.alert("Envio não concluído", (ERROR_TEXT[e?.code] ?? ERROR_TEXT.internal) + (jobId ? " Seu crédito foi devolvido." : ""));
    } finally { setBusy(false); setProgress(null); task.current = null; }
  };

  const confirm = () => {
    if (title.trim().length < 2) return Alert.alert("Dê um nome à análise", "Use pelo menos 2 caracteres.");
    Alert.alert("Enviar para análise?", `Esta análise usa ${cost.data ?? 1} crédito(s). Você tem ${credits.data?.available_credits ?? 0}. Se houver falha técnica, o crédito volta.`, [
      { text: "Cancelar", style: "cancel" }, { text: "Enviar", onPress: run },
    ]);
  };

  const abort = () => { cancelled.current = true; task.current?.cancelAsync().catch(() => {}); };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
      <Card>
        <H>1. Escolha o vídeo</H>
        <P muted>MP4 ou MOV{limitMb ? `, até ${limitMb} MB` : ""}{limitSec ? ` e ${Math.round(limitSec / 60)} min` : ""}. Grave com o jogador inteiro em quadro e câmera parada. Só envie vídeos em que as pessoas filmadas autorizaram a gravação.</P>
        <Button label={video ? "Trocar vídeo" : "Selecionar da galeria"} variant="ghost" onPress={pick} disabled={busy} />
      </Card>

      {video && (
        <Card>
          <Preview uri={video.uri} />
          <Field label="Nome da análise" value={title} onChangeText={setTitle} maxLength={60} editable={!busy} />
        </Card>
      )}

      {video && (
        <Card>
          <H>2. Confirme</H>
          <P>Custo: {cost.data ?? "–"} crédito(s) · Saldo: {credits.data?.available_credits ?? "–"}</P>
          {!enough && <Text style={{ color: c.danger }}>Saldo insuficiente para esta análise.</Text>}
          {progress !== null && (
            <View style={{ gap: 6 }}>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: c.line, overflow: "hidden" }}>
                <View style={{ height: 8, width: `${Math.round(progress * 100)}%`, backgroundColor: c.ball }} />
              </View>
              <P muted>Enviando… {Math.round(progress * 100)}%</P>
            </View>
          )}
          {busy ? <Button label="Cancelar envio" variant="ghost" onPress={abort} /> : <Button label="Enviar para análise" onPress={confirm} disabled={!enough || !cost.data} />}
        </Card>
      )}
    </ScrollView>
  );
}
