# ADR-012 — Autenticação local com Better Auth

Status: Accepted quanto à seleção técnica delegada na FND-05; implementação sujeita à revisão do PR.
Data: 2026-12-17

## Contexto e comparação

Preservar User.id, Google OIDC, magic link e vinculação explícita sem associação por e-mail. Não contratar serviços, criar contas ou implementar protocolo criptográfico próprio.

| Alternativa | Avaliação e motivo |
| --- | --- |
| Better Auth 1.7.30 (MIT) | Biblioteca TypeScript local, Prisma 7 e PostgreSQL suportados; Google, PKCE, cookies e magic link com consumo atômico. Sem taxa por MAU; custos de operação e SMTP continuam da aplicação. Não usa fornecedor de identidade externo além do Google solicitado. |
| Supabase Auth | Associação automática por e-mail nos fluxos documentados não atende ao contrato. Serviço gerenciado adicionaria dependência; não adotado nem contratado. |
| Clerk | Vinculação padrão por e-mail e dependência de serviço externo; não adotado nem contratado. |
| SuperTokens | Self-host tem recursos gratuitos, mas vinculação manual exige recurso pago; acrescentaria core separado. Não adotado nem contratado. |

Preços e quotas gerenciadas variam; não são orçamento nem dependências desta implementação. Better Auth não impõe limite gratuito de usuários na biblioteca MIT. Produção ainda exige escolher SMTP, hospedagem, política de dados e custos operacionais; nenhum plano pago foi presumido. Supabase e Clerk têm planos gratuitos com quotas e cobranças em escala, mas não chegaram à comparação financeira detalhada porque os fluxos padrão de associação já conflitam com os requisitos. Não dependemos desses limites comerciais.

## Decisão e responsabilidades

Better Auth executa o protocolo de login e sessão. User permanece identidade interna estável. AuthPrincipal contém metadados operacionais de login e usa exatamente o UUID de User como PK/FK, sem identidade paralela. AuthIdentity preserva issuer/subject e será a fonte dos métodos vinculados. E-mail de login é um endereço verificado, não uma regra de associação de contas. Os métodos continuam sem senha própria e sem Calendar.

O armazenamento padrão de sessões do Better Auth contém tokens em texto puro e não será utilizado. O contrato oficial de secondary storage será implementado sobre PostgreSQL, com valores cifrados pelas funções symmetricEncrypt/symmetricDecrypt da própria biblioteca e chaves de lookup HMAC. getAndDelete usa DELETE RETURNING e increment usa UPSERT atômico. Isso não introduz outro protocolo de sessão ou algoritmo criptográfico. Redis não é necessário. A eficácia e os limites desse adaptador precisam ser demonstrados nos testes de persistência e concorrência.

AuthSession é delegada ao Better Auth, persistida exclusivamente nesse armazenamento cifrado. A interface pública da Cherry não expõe os endpoints internos arbitrários da biblioteca. Links de e-mail chegam a uma página de confirmação sem consumo por GET; somente POST explícito pode solicitar a verificação interna. Vinculação e desvinculação precisam de sessão recente e prova do novo método, sem transferência de identidades.

### Condições comprováveis da integração

- Node 24.24.0 executa os exports ESM da biblioteca a partir da API CommonJS. TypeScript 6 permanece strict, sem skipLibCheck. A biblioteca referencia `bun:sqlite` em suas declarações comuns: carregamos exclusivamente `bun-types/sqlite` (dependência de desenvolvimento), sem runtime Bun nem seus globais conflitantes.
- O callback de código desta versão lê o perfil Google por decode. A configuração Cherry chama explicitamente `verifyGoogleIdToken` da biblioteca antes de delegar a extração do perfil: RS256, JWKS Google, issuer, audience, expiração e idade máxima. Exige também subject e e-mail verificado. Os testes usam JWT RSA assinado de verdade, com HTTP Google controlado.
- Fluxo authorization code com state em cookie protegido pela biblioteca e PKCE S256. O provedor Google não declara nonce obrigatório nesse fluxo; não existe endpoint público para receber ID token diretamente. Não afirmamos validar um nonce inexistente. Uma intenção adicional de callback é consumida atomicamente; vinculação também fica presa ao usuário e à sessão recente que a iniciou.
- Sessão absoluta de 24 horas, sem renovação automática, cache de cookie ou janela de inatividade adicional. Nova autenticação gera outra sessão; operações sensíveis exigem autenticação nos últimos cinco minutos. Não se usa a lista auxiliar de sessões da biblioteca para autorizar revogação; metadados indexados do armazenamento autoritativo são filtrados por proprietário.
- E-mail por Nodemailer/SMTP. Mailpit é opcional no desenvolvimento, sem entrega externa. Resposta genérica inclusive em falha SMTP; falha produz log sanitizado. Limites atômicos de três solicitações por endereço/15 minutos e dez por IP/10 minutos. Headers de IP fornecidos pelo cliente não são confiáveis.

AuthPrincipal exige um e-mail de login único. Colisão entre métodos sem vínculo explícito é rejeitada; não cria outra conta nem transfere planejamento. O contato em User não é uma chave de associação. Recuperação automática por outro e-mail, troca de e-mail e suporte administrativo não estão implementados; a pessoa deve preservar um método vinculado utilizável.

## Consequências e revisão

Os dados permanecem no PostgreSQL existente, com novas migrations e sem reset. Portabilidade exige migrar os metadados de autenticação e invalidar sessões; a identidade User e os dados de planejamento não dependem do provedor. Rotação/perda da chave de autenticação invalida o armazenamento cifrado; a chave deve ser externa ao repositório. Nenhum token Google será persistido. Validação externa com credenciais reais, entrega de e-mails em produção, quotas SMTP e operação de produção continuam dependentes da mantenedora.

## Fontes oficiais

- https://better-auth.com/docs/concepts/database
- https://better-auth.com/docs/concepts/session-management
- https://better-auth.com/docs/concepts/users-accounts
- https://better-auth.com/docs/plugins/magic-link
- https://better-auth.com/docs/adapters/prisma
- https://github.com/better-auth/better-auth/blob/v1.7.30/LICENSE
- https://supabase.com/docs/guides/auth/auth-identity-linking
- https://clerk.com/docs/guides/configure/auth-strategies/social-connections/account-linking
- https://supertokens.com/docs/post-authentication/account-linking/manual-account-linking
- https://supertokens.com/pricing
