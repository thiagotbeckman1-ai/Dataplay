/** Guia visual: os 4 cantos são da quadra INTEIRA (os dois lados da rede), na ordem 1→4. */
export default function CourtGuide() {
  const P = [[18, 92], [102, 92], [88, 18], [32, 18]]; // 1 esq. perto, 2 dir. perto, 3 dir. longe, 4 esq. longe
  return (
    <figure style={{ margin: 0, display: "grid", gap: 6 }}>
      <svg viewBox="0 0 120 112" width="100%" style={{ maxWidth: 260, margin: "0 auto" }} role="img" aria-label="Quadra vista da câmera, com os 4 cantos externos numerados">
        <polygon points={P.map((p) => p.join(",")).join(" ")} fill="#2a3347" stroke="#9aa7bb" strokeWidth={1.5} />
        <line x1={25} y1={55} x2={95} y2={55} stroke="#f1f5f9" strokeWidth={2} strokeDasharray="4 3" />
        <text x={60} y={52} fontSize={7} fill="#f1f5f9" textAnchor="middle">rede</text>
        <text x={60} y={78} fontSize={7} fill="#9aa7bb" textAnchor="middle">seu lado</text>
        <text x={60} y={36} fontSize={7} fill="#9aa7bb" textAnchor="middle">lado adversário</text>
        <text x={60} y={108} fontSize={7} fill="#9aa7bb" textAnchor="middle">câmera</text>
        {P.map(([x, y], i) => (
          <g key={i}><circle cx={x} cy={y} r={6} fill="#f59e0b" /><text x={x} y={y + 2.6} fontSize={8} fontWeight="bold" fill="#111" textAnchor="middle">{i + 1}</text></g>
        ))}
      </svg>
      <figcaption className="mu" style={{ fontSize: 13 }}>
        Marque os <b>4 cantos externos da quadra inteira</b>, dos <b>dois lados da rede</b> (o seu e o dos adversários), e não só o seu lado.
        Comece pelo canto esquerdo mais perto da câmera e siga a ordem 1 → 4. O mapa de calor mostra por onde <b>você</b> andou; a dupla e os adversários não entram.
        Se algum canto não aparece no vídeo, escolha outro quadro ou deixe sem mapa de calor.
      </figcaption>
    </figure>
  );
}
