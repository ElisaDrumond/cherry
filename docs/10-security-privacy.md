# 10 — Security & Privacy

Estado: revisão técnica Foundation (FND-10); política de retenção proposta, dependente de aprovação operacional/jurídica. Não constitui auditoria independente, pentest ou comprovação de conformidade legal.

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

Implementação FND-05: [ADR-012](adr/012-authentication-provider.md), rotas em [API](05-api-specification.md) e evidências em [Testes](09-testing-strategy.md). Better Auth executa protocolos; verificação explícita de ID token Google antecede leitura do perfil. Somente scopes de login; sem retenção de tokens Google. User é identidade canônica e AuthIdentity não pode ser transferida. E-mail coincidente não associa contas.

Sessão absoluta de 24 horas, sem refresh automático ou inatividade adicional; operações sensíveis exigem autenticação nos últimos cinco minutos. Cookies HttpOnly, SameSite=Lax e Secure em HTTPS; mutações verificam Origin exata e Fetch Metadata. Tokens não ficam no Web Storage nem nos DTOs de sessão. Valores de armazenamento secundário são cifrados pela biblioteca; lookup HMAC. Links guardam digest da biblioteca dentro do armazenamento cifrado e expiram em 15 minutos; DELETE RETURNING permite apenas um consumo. Confirmação chega por fragmento e exige POST, sem GET que consuma o token.

Respostas de solicitação de link são genéricas inclusive sob limitação e falha de entrega. Logs da biblioteca são desativados para não expor perfis/tokens; o adapter de e-mail e filtro Nest emitem falhas sanitizadas sem URL, payload ou erro bruto. Essa política exige também configurar o futuro proxy/observabilidade para omitir queries e corpos de autenticação. A resposta genérica não promete resistência a toda análise estatística de latência; limites de envio e entregabilidade precisam ser observados em produção.

O armazenamento expirado não autoriza acesso; a limpeza física por retenção/rotina operacional permanece a definir antes da produção. Rotação de AUTH_SECRET invalida sessões/links pendentes (lookup muda); preservar User/AuthIdentity e remover registros expirados conforme política aprovada. Não há rotação transparente de chaves nem mecanismo administrativo de recuperação. Não excluir dados de planejamento para revogar sessão. Login e autorização Calendar têm ciclos independentes, demonstrados na FND-07; sincronização descartável validada na FND-08.

O baseline do [ADR-009](adr/009-authentication.md) permanece: subject estável e verificado; nonce quando aplicável ao fluxo; nenhum merge automático por e-mail; revogação de login e integração independente. Produção exige confirmar entregabilidade, consentimento Google, retenção e configuração HTTPS. Os testes locais e controlados não substituem essas validações externas.

## Revisão de ameaças — FND-10 (#11), 17/12/2026

Escopo: código Foundation em main 75dad34, autenticação, banco, POC Calendar e CI. Revisão de fontes e testes existentes, não teste de invasão. Classificação qualitativa por impacto e probabilidade, sem pontuação CVSS fictícia.

| Risco | Controles observados / alteração FND-10 | Risco residual e próximo passo |
|---|---|---|
| Acesso cross-user (alto) | Guard default-deny, sessão validada, consulta por ownerId, constraints compostas, testes HTTP e SQL | Repetir autorização e testes de acesso em cada módulo Planning/Execution; UUID não substitui autorização |
| Sequestro OAuth/CSRF/replay (alto) | Origin exata, Fetch Metadata cross-site negado, state/PKCE, uso único, confirmação POST, sessão recente; cookies seguros em HTTPS | Testar proxy e HTTPS reais; state do login consumido antes de conferir sessão de linking pode permitir negação de serviço se vazar; proteger URLs e revisar vínculo/callback antes de produção |
| Vazamento por erros/referrer/cache (alto) | Filtro global sanitiza erros de framework e provider; somente códigos explicitamente permitidos, status HTTP e log fixo. API no-store, no-referrer, nosniff, DENY, CSP restritiva, Permissions-Policy e remoção de X-Powered-By. HTML com referrer no-referrer | Proxy, CDN, observabilidade, logs de acesso e CSP do HTML final ainda não configurados; omitir query, cookies, Authorization e corpos; não aplicar CSP da API diretamente ao HTML |
| Roubo de credenciais (alto) | AuthStore cifrado, HMAC para lookup, tokens Google login descartados, Calendar apenas em memória; .env ignorado; CI sem segredos reais | Chaves gerenciadas, rotação, recuperação, validação de histórico via secret scanning; não presumir ausência de segredos pelo .gitignore |
| Abuso/autenticação por e-mail (médio/alto) | Limites por origem e endereço, links 15 min, sessão absoluta 24 h, erros genéricos | Rate limiting distribuído, SMTP com TLS e entrega, validação de proxies confiáveis antes de exposição; evitar bloquear todos os clientes pela IP do proxy; revisar limites globais |
| Dependência vulnerável (alto) | Lockfile congelado, ações fixadas por SHA, auditoria de dependências high/critical no job obrigatório e Dependabot com propostas limitadas | Revisar resultado real, moderadas/baixas e aplicabilidade; atualizar com testes, não ignorar CVEs ou usar fix automático sem revisar. Dependabot não faz merge automaticamente |
| Dados do Calendar e conflito (alto) | Escopos mínimos, projeto separado, consentimento explícito, IDs de agenda criados pelo backend, tokens transitórios, estado descartável; 410/412 testados | Persistência cifrada, revogação, retries e webhooks ainda não implementados; confirmar política Google e verificação OAuth antes de lançamento |
| Retenção excessiva (médio/alto) | TTL bloqueia leitura/uso de sessão, intent e storage expirados; índices de expiração existentes | Limpeza física automatizada ainda não implementada; implementar e monitorar rotina antes de produção; não confundir expiração com eliminação |
| Perda de dados/restore indevido (alto) | Migrations e constraints testadas em PostgreSQL isolado, upgrade preserva dados | Backups cifrados, restauração testada, RPO/RTO e tombstones de exclusão ainda pendentes |
| IA/dados sensíveis (alto, futuro) | Sem IA runtime ou coleta adicional no MVP; Cleo apenas fase 04 | Avaliar operadores, finalidade, transferências, minimização e abuso antes de habilitar |

### Checklist de evidências

- Código e testes de autenticação: AuthGuard, AuthService, auth.factory, AuthStore e MagicLinkIntent; ver suite auth-http e auth-library. FND-09 CI verde comprovou testes de Foundation antes das alterações FND-10.
- Alterações FND-10: filtro global e testes de erros, headers API e teste HTTP de health/404, meta referrer no HTML. Não logar erros brutos, código OAuth ou dados de conta. A inicialização Nest/infra, logs de reverse proxy e e-mail de produção precisam de configuração e revisão específica; não alegar garantia universal de ausência de PII.
- CI: pnpm audit --audit-level high verifica dependências de produção e desenvolvimento conhecidas pelo registry; falha bloqueia o check obrigatório, inclusive erro de consulta. Não é prova de ausência de vulnerabilidades. Para triagem completa executar pnpm audit (inclui severidades inferiores). Revisar Dependabot, secret scanning e push protection pela interface do GitHub. Configuração administrativa requer mantenedora; não registrar ativação sem evidência.
- Sem operações de exclusão de dados reais, alteração de credenciais, novos escopos ou migrations nesta revisão. Validar CI do PR antes de aceitar.

## Política proposta de retenção e exclusão

Os prazos abaixo são metas de engenharia, não prazos legais universais. Controlador, bases legais por finalidade, contato de privacidade, operadores, transferências internacionais e obrigações específicas (inclusive registros de acesso quando aplicáveis) devem ser confirmados antes de lançamento. Não coletar dados sensíveis deliberadamente; texto livre de tarefas pode conter informações pessoais e exige proteção.

| Categoria | Finalidade / acesso | Retenção proposta e descarte |
|---|---|---|
| User/AuthPrincipal/AuthIdentity | Conta, autenticação e direitos; titular e serviços autorizados | Enquanto conta ativa; remover em exclusão confirmada salvo conservação legal documentada. Não reter tokens de login Google |
| AuthStore: sessões e metadados de dispositivo | Controle de acesso e revogação | Sessão 24 h; revogação imediata; eliminar linhas expiradas em até 24 h após TTL por job diário. Não geolocalizar por padrão |
| MagicLinkIntent, OAuth state, contadores de abuso, resultado POC | Segurança e prova temporária | TTL existente conforme finalidade (5–15 min em geral); limpar fisicamente em até 24 h após expiração, inclusive hashes/ciphertext, sem reativar registros |
| Planejamento, recorrência, ocorrências, sessões, histórico | Serviço solicitado pelo usuário | Enquanto conta ativa ou até exclusão solicitada; permitir exportação antes da remoção. Cancelamento de sessão preserva ocorrência durante conta ativa, não impede exclusão integral da conta |
| GoogleConnection, EventMapping, SyncCursor | Integração autorizada (futuro) | Credenciais até desconexão/revogação; descartar ao desconectar, suspender jobs/canais; remover projeção externa desnecessária e manter planejamento local. POC atual não grava tokens/cursor |
| Outbox e histórico técnico | Reconciliação e recuperação | Pendentes até resolução, falhas visíveis; expurgo proposto de concluídos após 30 dias, sem payload pessoal desnecessário |
| Logs de aplicação | Diagnóstico e segurança | 30 dias como meta, sem conteúdo de planejamento ou segredos; registros exigidos por lei tratados separadamente com acesso restrito |
| Backups | Recuperação de desastre | Ciclo proposto de 30 dias, criptografado, acesso restrito; expirar cópias e reaplicar exclusões após restauração antes de servir tráfego |
| Solicitações de direitos e incidentes | Atendimento e prestação de contas | Guardar evidência mínima pelo prazo legal/operacional validado; incidentes conforme regulamentação ANPD, separado de logs comuns |

### Exclusão e direitos

1. Disponibilizar canal autenticado de confirmação, acesso/exportação, correção, revogação e demais direitos aplicáveis; verificar identidade proporcionalmente, sem exigir dados excessivos. Confirmação/acesso simplificado imediato e declaração completa em até 15 dias quando aplicável, conforme LGPD/ANPD. Não prometer prazo universal de 15 dias para todos os direitos.
2. Para exclusão, exigir autenticação recente e confirmação explícita; oferecer exportação e esclarecer efeitos sobre calendário Google e backups. Bloquear novos jobs e revogar sessões. Se houver conexão externa válida, oferecer limpeza opcional antes de revogar; falha/revogação prévia pode deixar eventos externos, informar titular.
3. Executar remoção ordenada e transacional conforme FKs Restrict (mappings/cursors, outbox, sessões, checklists, transições de ocorrência, ocorrências, tarefas, planos, projetos, áreas, disponibilidade, conexões, identidades/principal, auth storage e User), verificar completude e evitar reativação. Revisar intents sem ownerId explícito; não apagar registros de outros usuários. Guardar somente tombstone mínimo, se necessário para restauração e deveres legais, com prazo e acesso definidos. Não usar cascade indiscriminado.
4. Meta proposta: concluir remoção ativa em até 30 dias da solicitação validada, respeitando obrigação mais curta quando aplicável; informar exceções legais e backups até seu ciclo de expiração. Implementação de exportação/exclusão, limpeza automática e testes de restore são requisitos de lançamento, não disponíveis na Foundation. Não anunciar capacidade que ainda não existe.

### Incidentes

Conter, preservar evidência mínima com acesso restrito, avaliar escopo e risco, rotacionar/revogar segredos comprometidos, restaurar com segurança, registrar causa e correções. Quando incidente com dados pessoais puder acarretar risco ou dano relevante, avaliar dever de comunicar ANPD e titulares; regra geral de três dias úteis conforme Resolução CD/ANPD 15/2024, ressalvadas regras específicas. Validar enquadramento e obrigações com responsável jurídico, sem presumir exceção de pequeno porte.

Referências oficiais consultadas em 17/12/2026: [ANPD — direitos dos titulares](https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares), [ANPD — comunicação de incidentes](https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis), [pnpm 10 audit](https://pnpm.io/10.x/cli/audit), [GitHub — push protection](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/prevent-future-leaks/enable-push-protection).
