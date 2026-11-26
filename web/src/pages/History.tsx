import { Link } from "react-router-dom";
import { useJobs } from "../lib/queries";
import DeleteAnalysis from "../components/DeleteAnalysis";
import { STATUS_LABEL } from "../lib/status";

export default function History() {
  const jobs = useJobs();
  return (
    <>
      <h1>Histórico</h1>
      {jobs.isLoading && <span className="mu">Carregando…</span>}
      {jobs.isError && <div className="card er">Não foi possível carregar o histórico. Recarregue a página.</div>}
      {jobs.data?.length === 0 && <div className="card mu">Nenhuma análise ainda. Quando você enviar um vídeo, ele aparece aqui com o status.</div>}
      {jobs.data?.map((j) => (
        <div key={j.id} className="card">
          <Link to={`/analysis/${j.id}`} style={{ display: "grid", gap: 4, color: "inherit", textDecoration: "none" }}><b>{j.title}</b><span className="mu">{STATUS_LABEL[j.status] ?? j.status} · {new Date(j.created_at).toLocaleDateString("pt-BR")}</span></Link>
          {["completed", "failed", "cancelled"].includes(j.status) && <DeleteAnalysis jobId={j.id} compact />}
        </div>
      ))}
    </>
  );
}
