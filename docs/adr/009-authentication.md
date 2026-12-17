# ADR-009 — Autenticação sem senha e login social

Status: Accepted (métodos e separação de Calendar); implementação FND-05 detalhada no [ADR-012](012-authentication-provider.md).
Data: 2026-12-16

## Contexto
Cherry precisa autenticar usuários sem obrigá-los a conceder acesso à agenda. Identidade e integração têm riscos e ciclos de vida diferentes.

## Decisão
- Foundation: Google via OpenID Connect e e-mail via magic link. Não manter senhas próprias.
- Apple e outros provedores ficam fora do MVP; avaliar Apple se houver aplicativo nativo e Microsoft se houver demanda.
- Identidade interna estável, múltiplos métodos via AuthIdentity e vinculação explícita com prova de controle. Nunca mesclar por e-mail apenas.
- Calendar é uma autorização OAuth independente, solicitada no momento da integração. Pode usar conta Google diferente. Revogação não deve interromper o login Cherry.
- Provedor, estratégia de sessão, e-mail transacional e detalhes de OAuth são decisões de FND-05; evitar criar mecanismo próprio se biblioteca/provedor confiável atender aos requisitos.

## Alternativas e consequências
Google obrigatório reduz opções; senha própria aumenta responsabilidade de segurança; provedor gerenciado reduz manutenção mas adiciona custo e dependência. Magic links exigem entregabilidade, expiração, proteção contra replay e scanners; login social exige validação server-side e tratamento de colisões. Testar escopos e revogação no POC.

## Evidência e revisão
FND-05 (#6), FND-07 (#8), T-22 a T-28; nenhuma implementação ou teste externo concluído nesta revisão.
Referências: [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [Google Identity Services](https://developers.google.com/identity/gsi/web/guides/overview), [validação server-side](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).
