# Progresso — Gestão de Casa

> Atualizado em: 2026-07-04

## Feito

- Migração completa de Firebase Firestore para Supabase/PostgreSQL (tabela `expenses`, já em produção — `index.html` usa `supabase-js`, não mais o SDK do Firebase).
- Lançamento, edição e exclusão de gastos, com divisão entre 1–3 moradores.
- Categorias (7 opções) e formas de pagamento (Cartão de Crédito, Débito, VR, Dinheiro).
- Regra de vencimento por data de corte (dia 15) com correção do bug de "dia > 15" (commit `966de92`).
- Opção de vencimento imediato para pagamentos não-crédito (commit `458af89`).
- Recorrência mensal com proteção de duplicata via `UNIQUE INDEX`.
- Login com hash SHA-256 client-side + brute-force lockout (5 tentativas / 15 min) persistente em `localStorage` (commit `2c04285`).
- Botão "Hoje" para voltar ao mês atual (commit `37938ff`).
- Ocultar cabeçalho da tabela quando não há lançamentos no mês (commit `db73a5f`).
- Auditoria completa de performance/segurança da migração Supabase, documentada em [SUPABASE_MIGRATION_PLAN.md](../SUPABASE_MIGRATION_PLAN.md).
- Estrutura de documentação `/docs` criada (este conjunto de arquivos).
- Verificação ao vivo do deploy (Netlify, único ativo) e do banco (Supabase, `expenses` com 24 linhas) direto pelas APIs, não só pelo código — link `gastos-casa-lake.vercel.app` identificado como lixo residual (404, sem projeto na conta Vercel).
- **"Quem deve a quem" (`calcDividas`)**: cálculo de dívida líquida mensal entre moradores, com netting de dívidas cruzadas e detalhamento por lançamento (`openDividaDetalhe`) para qualquer pessoa poder conferir a conta.
- **Confirmação de "quem pagou de fato" (`paid_by`)**: campo novo separado de `created_by`, com fluxo de pendência/aprovação/rejeição (`confirmarPagador`, tela "🔔 Pendências"). Migração `add_paid_by_confirmation_fields` aplicada em produção em 2026-07-04 (backfill não afetou os 24 lançamentos existentes).
- Commits `0958e99` (docs) e `990db87` (feature) enviados ao GitHub e publicados no Netlify em 2026-07-04. **Teste de ponta a ponta com login real feito e confirmado funcionando pelo usuário.**
- **Exportação em PDF** (`exportPDF()`) e correção do formato de moeda na coluna "Valor" do CSV (usava número cru, agora usa `fmtBRL()`). Commits `a793090` (docs) e `d800ce8` (feature), ainda não enviados ao GitHub.
- **Tela "📊 Análise" (KPIs)**: gasto por categoria, tendência de 6 meses e ranking por pessoa × categoria, com Chart.js via CDN. Redesenhada com o skill Impeccable para visual "fintech" (donut com total central, legenda customizada, badge de variação, barras horizontais) em vez do padrão genérico de biblioteca — gerou `PRODUCT.md` na raiz do repo. Testada com dados simulados (valores conferem, sem vazamento de canvas ao trocar de mês, responsiva no mobile, sem erros de console). Ainda não commitada.

## Em progresso / pendente de decisão de implementação

- Nenhuma tarefa em andamento no momento — próximo trabalho depende de priorização (ver [ROADMAP.md](ROADMAP.md)).

## Bloqueado

- Nada bloqueado atualmente.

## Dívidas técnicas conhecidas (não bloqueantes)

Ver lista priorizada completa em [SUPABASE_MIGRATION_PLAN.md, seção 9](../SUPABASE_MIGRATION_PLAN.md#9-lista-priorizada-de-ações). Resumo dos itens que seguem em aberto:

- RLS de leitura e escrita ainda abertas para o role `anon` sem checagem de sessão real (confirmado ao vivo via `pg_policies` em 2026-07-04) — decisão tomada de migrar para Supabase Auth, mas não implementada. Isso também limita a segurança real do fluxo de confirmação de pagador (D7).
- Comprovantes ainda em base64 na tabela (não em Supabase Storage).
- Alguns filtros ainda client-side em vez de server-side.
- Cálculo de "quem deve a quem" é escopado ao mês em exibição, sem conceito de "acerto/liquidação" registrado — se a dívida não for quitada no mesmo mês, ela não aparece mais depois (ver [DATA_MODEL.md, seção 4](DATA_MODEL.md)).

## Próximos passos sugeridos

1. Testar de ponta a ponta o fluxo de confirmação de pagador (login real, ver [item pendente acima](#em-progresso--pendente-de-decisão-de-implementação)).
2. Implementar Supabase Auth (decisão já tomada — ver [DECISIONS.md](DECISIONS.md) D2).
3. Quando D2 estiver pronta, reforçar a política de UPDATE em `expenses` para que só o usuário autenticado como `paid_by` possa aprovar/rejeitar sua própria pendência (ver [DECISIONS.md](DECISIONS.md) D7).
4. Avaliar migração de comprovantes para Supabase Storage.
