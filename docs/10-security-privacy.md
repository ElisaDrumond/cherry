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

Implementação FND-05: [ADR-012](adr/012-authentication-provider.md), rotas em [API](05-api-specification.md) e evidências em [Testes](09-testing-strategy.md). Better Auth executa protocolos; verificação explícita de ID token Google antecede leitura do perfil. Somente scopes de login; sem retenção de tokens Google. User é identidade canônica e AuthIdentity não pode ser transferida. E-mail coincidente não associa contas.

Sessão absoluta de 24 horas, sem refresh automático ou inatividade adicional; operações sensíveis exigem autenticação nos últimos cinco minutos. Cookies HttpOnly, SameSite=Lax e Secure em HTTPS; mutações verificam Origin exata e Fetch Metadata. Tokens não ficam no Web Storage nem nos DTOs de sessão. Valores de armazenamento secundário são cifrados pela biblioteca; lookup HMAC. Links guardam digest da biblioteca dentro do armazenamento cifrado e expiram em 15 minutos; DELETE RETURNING permite apenas um consumo. Confirmação chega por fragmento e exige POST, sem GET que consuma o token.

Respostas de solicitação de link são genéricas inclusive sob limitação e falha de entrega. Logs da biblioteca são desativados para não expor perfis/tokens; o adapter de e-mail e filtro Nest emitem falhas sanitizadas sem URL, payload ou erro bruto. Essa política exige também configurar o futuro proxy/observabilidade para omitir queries e corpos de autenticação. A resposta genérica não promete resistência a toda análise estatística de latência; limites de envio e entregabilidade precisam ser observados em produção.

O armazenamento expirado não autoriza acesso; a limpeza física por retenção/rotina operacional permanece a definir antes da produção. Rotação de AUTH_SECRET invalida sessões/links pendentes (lookup muda); preservar User/AuthIdentity e remover registros expirados conforme política aprovada. Não há rotação transparente de chaves nem mecanismo administrativo de recuperação. Não excluir dados de planejamento para revogar sessão. Login e autorização Calendar têm ciclos independentes, com validação externa completa prevista na FND-07.

O baseline do [ADR-009](adr/009-authentication.md) permanece: subject estável e verificado; nonce quando aplicável ao fluxo; nenhum merge automático por e-mail; revogação de login e integração independente. Produção exige confirmar entregabilidade, consentimento Google, retenção e configuração HTTPS. Os testes locais e controlados não substituem essas validações externas.
