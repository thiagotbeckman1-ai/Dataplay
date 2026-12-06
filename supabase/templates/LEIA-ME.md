# Modelos de e-mail do DataPlay (Supabase Auth)

Cole cada arquivo em **Supabase → Authentication → Emails → Templates**, no modelo indicado na primeira linha do arquivo, com o **Assunto** indicado. Os e-mails saem por `nao-responda@dataplay.ia.br` (SMTP do Resend).

| Arquivo | Modelo no Supabase |
|---|---|
| `confirmar-cadastro.html` | Confirm signup |
| `redefinir-senha.html` | Reset password |
| `trocar-email.html` | Change email address |
| `link-de-acesso.html` | Magic link |

Todos trazem o **código** (`{{ .Token }}`), que a pessoa digita no app (funciona no app instalado no iPhone), e o **botão** com o link, como alternativa.
O tamanho do código é configurado em Authentication → Providers → Email → "Email OTP Length" (o app aceita de 6 a 10 dígitos).
