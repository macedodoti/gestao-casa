# Decisões Técnicas — Gestão de Casa

## D1 — Manter arquitetura atual (evoluir, não reescrever)

**Decisão:** continuar com o app single-file (HTML+CSS+JS vanilla) + Supabase, em vez de reescrever com um framework (Next.js, etc).

**Por quê:** o app já resolve o problema real dos 3 moradores, é pequeno o suficiente para caber em um arquivo, e uma reescrita não traria ganho proporcional ao esforço. Reescrever do zero jogaria fora a migração Firebase→Supabase e a auditoria de segurança já feitas.

**Revisitar quando:** o arquivo ficar difícil de manter (hoje ~1.245 linhas) ou for necessário testes automatizados de verdade — ver item B3 do [SUPABASE_MIGRATION_PLAN.md](../SUPABASE_MIGRATION_PLAN.md).

## D2 — Migrar autenticação para Supabase Auth (decidido, não implementado)

**Decisão:** substituir o hash SHA-256 client-side por Supabase Auth (login por e-mail fictício + senha, com sessão JWT real).

**Por quê:** o esquema atual expõe os hashes das senhas no HTML público, não tem sessão de servidor, e o "bloqueio de brute-force" via `localStorage` é contornável limpando os dados do navegador. Supabase Auth resolve os três problemas usando o mesmo provedor que já hospeda o banco, sem introduzir uma dependência nova (rejeitado: Clerk/Auth.js, por adicionar outro serviço para um problema que o Supabase já resolve nativamente).

**Como:** plano detalhado já existe em [SUPABASE_MIGRATION_PLAN.md, seção 7](../SUPABASE_MIGRATION_PLAN.md#7-autenticação-supabase-auth--fase-futura).

## D3 — Continuar hospedagem estática (GitHub Pages / Netlify)

**Decisão:** não migrar para Vercel/Render.

**Por quê:** o app não tem servidor Node/API própria para rodar — é HTML estático. Vercel/Render fazem mais sentido quando existe build de framework ou backend a rodar; aqui adicionariam uma camada sem necessidade real. GitHub Pages/Netlify continuam suficientes e gratuitos.

**Revisitar quando:** se o projeto migrar para um framework (Next.js), Vercel volta a ser a opção natural.

## D4 — Sem recursos de IA

**Decisão:** não incluir nenhuma feature de IA (categorização automática, OCR de comprovante, resumo por LLM) no momento.

**Por quê:** é um app doméstico de escopo simples — IA adicionaria complexidade de custo, dependência externa e superfície de erro sem resolver um problema real hoje sentido pelos usuários.

**Revisitar quando:** se o volume de lançamentos crescer a ponto de categorização manual virar fricção real (registrado como possibilidade no [ROADMAP.md](ROADMAP.md)).

## D5 — PostgreSQL/Supabase em vez de Firebase Firestore (já executada)

**Decisão:** migrar de Firestore (NoSQL) para Supabase/Postgres (SQL).

**Por quê:** os dados são relacionais por natureza — uma tabela de gastos filtrada por data, pessoa, categoria e status se beneficia de índices SQL e queries server-side, o que o Firestore fazia mal (full collection load + filtro 100% client-side, ver problema C1/C2 do plano de migração). Também resolve a leitura pública sem autenticação (`allow read: if true` no Firestore).

**Status:** já implementada e em produção (`index.html` usa `supabase-js`).

## D6 — Manter `targets` como `TEXT[]` em vez de tabela de junção

**Decisão:** manter os participantes do rateio como array de texto (`targets TEXT[]`) em vez de normalizar em uma tabela `expense_targets`.

**Por quê:** com apenas 3 moradores fixos, a tabela de junção não traria benefício prático — só adicionaria um JOIN a mais em toda query. O `CHECK` constraint já impede valores inválidos.

**Revisitar quando:** se o número de moradores/participantes deixar de ser fixo (ex: virar produto multi-casa).

## D7 — "Quem deve a quem" com confirmação de pagador (implementado em 2026-07-04)

**Decisão:** adicionar cálculo de dívida líquida entre moradores (`calcDividas`) e um campo `paid_by` separado de `created_by`, com fluxo de confirmação quando alguém aponta outra pessoa como pagadora.

**Por quê:** antes, `created_by` fazia papel duplo de "quem cadastrou" e "quem pagou" — não havia como registrar o caso comum de alguém comprar no cartão de outra pessoa, nem uma trava contra alguém apontar (por engano ou não) que outra pessoa pagou algo sem o conhecimento dela.

**Decisões específicas dentro dessa feature:**
- Gastos com confirmação **pendente não entram** na conta de dívidas (não em nome de quem lançou, não em nome de quem foi apontado) — só depois de aprovado/rejeitado.
- Rejeição **reverte para "quem lançou pagou"** (`paid_by = created_by`), mantendo o status `rejected` visível como histórico, em vez de voltar a parecer que nunca houve pendência.
- O cálculo de dívida ignora o campo `paid` (fatura externa) e é escopado ao mês em exibição — ver [DATA_MODEL.md, seção 4](DATA_MODEL.md#4-regra-de-negócio-cálculo-de-quem-deve-a-quem).
- Cada dívida líquida tem detalhamento por lançamento, pra qualquer pessoa poder conferir a conta em vez de confiar cegamente no número mostrado.

**Limitação assumida conscientemente:** a "confirmação" hoje é só uma trava de fluxo no app — as políticas de RLS ativas na tabela `expenses` (`update_anon_e_auth`) liberam UPDATE pra qualquer requisição com a `anon key`, sem checar sessão real de usuário (depende de D2, ainda não implementada). Decidiu-se implementar mesmo assim porque resolve o problema real do dia a dia (evitar erro/mal-entendido), mesmo sem ser uma garantia técnica contra alguém mal-intencionado usando o console do navegador.

**Revisitar quando:** D2 (Supabase Auth) for implementada — nesse momento vale reforçar a política de UPDATE para exigir que só o usuário autenticado como `paid_by` possa aprovar/rejeitar sua própria pendência.
