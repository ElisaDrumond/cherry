# 10 — Security & Privacy

Estado: proposta técnica; não constitui auditoria nem comprovação de conformidade legal.

## Ameaças prioritárias

| Ameaça | Controles propostos |
|---|---|
| Acesso indevido a recursos de outra conta | Autorização por ownerId em todos os serviços, FK consistente e testes cross-user |
| Roubo de tokens Google | Criptografia com chave gerenciada, acesso mínimo, segredo fora do repo, rotação e revogação |
| CSRF / sequestro OAuth | state de uso único, redirect URIs exatas, cookies Secure/HttpOnly/SameSite, CSRF conforme sessão |
| Webhook forjado | Verificar canal, resource ID e token; limitar requisições; não aceitar payload como alteração autorizada |
| Injeção/XSS | Validação DTO, queries parametrizadas, escape, CSP e sanitização de conteúdo rico |
| Vazamento de dados em logs | Redação de credenciais e PII; sem notas, títulos ou tokens em logs padrão |
| Abuso da IA | Limites, dados mínimos, validação server-side e aprovação antes de escrever |
| Perda de dados | Backups, restauração testada e plano de incidentes |

## Privacidade por design

Coletar apenas dados necessários para conta e planejamento. Para agendas externas, preferir intervalos ocupados; títulos e descrições não são necessários para resolver conflitos. Dados enviados ao Google: informações essenciais da sessão, com configuração de privacidade. Não enviar notas para IA por padrão nem reutilizar dados para treinamento próprio sem base e transparência apropriadas.

Consentimento/autorização OAuth específico para integração, separado do login. Mostrar permissões, finalidade, como desconectar e consequências. Permitir uso independente da conexão Google. Não confundir consentimento OAuth com todas as bases legais de tratamento previstas na LGPD.

## Ciclo de vida de dados

Inventariar dados, finalidade, operadores, acesso e retenção. Definir base legal por finalidade e política pública antes do lançamento; validar com responsável jurídico. Exportação estruturada (JSON/CSV conforme recurso), correção de perfil e exclusão de conta autenticada. Exclusão interrompe jobs, revoga integração, remove dados ativos e observa política de backup/retenção. Informar que eventos externos podem continuar no Google quando não houver mais permissão de remoção.

Metas iniciais de retenção (a validar): logs técnicos 30 dias; backups 30 dias; tokens até desconexão/revogação; dados de planejamento até exclusão ou política explícita. Registros necessários para cumprimento legal podem ter retenção distinta; não prometer eliminação imediata de backups imutáveis.

## Operação

TLS, rate limiting, dependências atualizadas, secret scanning, revisão de permissões, separação de ambientes. Monitorar fila, erro OAuth, falhas e latência sem identificar conteúdo. Definir RPO/RTO e procedimento de incidentes, incluindo avaliação de obrigações de comunicação. Registrar acessos administrativos sensíveis. Verificar termos e políticas de dados Google, consentimento e requisitos de verificação antes de produção.

## Identidade e sessões

Google OIDC: validar assinatura/JWKS, issuer, audience, expiração e nonce quando aplicável; verificar state/PKCE nos fluxos de código conforme biblioteca/provedor. Usar subject estável; e-mail verificado não basta para mesclar contas. Magic link: token criptograficamente aleatório, digest, finalidade, expiração curta (proposta: 15 minutos), consumo único atômico, rate limit por origem e conta, resposta genérica; não consumir por simples prefetch de link; usar confirmação segura. Não aceitar redirect arbitrário nem registrar URL com token. Cookies de sessão seguros e proteção CSRF, rotação após login e reautenticação para mudanças sensíveis; política de sessão a definir no ADR. Revogar sessões e credenciais de integração de forma independente. Validar provedor, política de retenção e e-mail transacional antes de produção. Ver [ADR-009](adr/009-authentication.md).
