# Handoff — Gestão de Casa

> Leia isto primeiro se você é uma IA ou dev pegando este projeto pela primeira vez.

## O que é este projeto

App doméstico de controle de gastos compartilhados entre 3 moradores (Leandro, Caroline, Adriana) + 1 convidado leitura. Um único arquivo `index.html` (HTML+CSS+JS vanilla), sem build, hospedado como site estático, com Supabase/PostgreSQL como banco.

Comece por [README.md](../README.md) (visão geral) e [PRD.md](PRD.md) (o que o produto faz e por quê).

## Estado atual (2026-07-04)

- **Já migrado de Firebase para Supabase** — isso já aconteceu (`index.html` usa `supabase-js`, não Firebase). **Atenção:** o `README.md` da raiz ainda está desatualizado e descreve a versão Firebase antiga — não confie nele para entender a stack atual, confie no [ARCHITECTURE.md](ARCHITECTURE.md) e no código.
- Auditoria completa de gaps de segurança/performance já feita e documentada em [SUPABASE_MIGRATION_PLAN.md](../SUPABASE_MIGRATION_PLAN.md) — antes de "descobrir" um problema, confira se já não está listado lá.
- Autenticação ainda é hash SHA-256 client-side (não Supabase Auth) — decisão já tomada de migrar (ver [DECISIONS.md](DECISIONS.md) D2), mas **não implementada ainda**.
- **Deploy oficial único: Netlify** (`gastos-casa1.netlify.app`), deploy automático a partir do branch `main` do repositório privado `github.com/macedodoti/Gastos_casa`. Verificado em 2026-07-04.
- **`gastos-casa-lake.vercel.app` (link que aparece no campo "website" do GitHub) é lixo residual, não um deploy ativo** — verificado em 2026-07-04: a conta Vercel do usuário não tem nenhum projeto cadastrado e a URL retorna 404. Se você achar esse link em algum lugar, ignore/remova — não é uma fonte de verdade.
- **Banco de dados verificado ao vivo via Supabase API** (não só lido do código): projeto `REDACTED_PROJECT_REF` (`macedodoti's Project`), status `ACTIVE_HEALTHY`, Postgres 17.6, região `us-west-2`, tabela `expenses` com 24 linhas em 2026-07-04. Schema bate exatamente com o documentado em [DATA_MODEL.md](DATA_MODEL.md).
- **Nova feature (2026-07-04): "quem deve a quem" + confirmação de pagador.** Adicionados os campos `paid_by`, `payer_confirmation`, `payer_confirmed_at` (migração `add_paid_by_confirmation_fields` já aplicada em produção). Lógica completa documentada em [DATA_MODEL.md, seções 4 e 5](DATA_MODEL.md) e decisão registrada em [DECISIONS.md D7](DECISIONS.md). Publicada e testada de ponta a ponta com login real em produção (`gastos-casa1.netlify.app`) — confirmado funcionando pelo usuário em 2026-07-04.
- **Exportação em PDF + tela "📊 Análise" (KPIs), commitadas localmente mas ainda não enviadas ao GitHub em 2026-07-04.** Ver [PRD.md, seção 6](PRD.md) e [ARCHITECTURE.md, seção 9](ARCHITECTURE.md#9-tela-de-análise-kpis).
- **Existe um `PRODUCT.md` na raiz do repo agora** (fora de `/docs`, por exigência do skill Impeccable, que espera esse arquivo nesse local específico). Contém personalidade visual, público e anti-referências — consulte antes de qualquer mudança visual futura, em vez de reabrir essa conversa com o usuário do zero.

## Decisões já tomadas (não reabrir sem motivo novo)

1. Não reescrever o app com framework — continuar single-file. (D1)
2. Migrar auth para Supabase Auth quando for feito. (D2)
3. Continuar hospedagem estática (GitHub Pages/Netlify), não Vercel/Render. (D3)
4. Sem IA no produto por ora. (D4)

Detalhes e justificativas completas em [DECISIONS.md](DECISIONS.md).

## Cuidados importantes

- **Não commitar senhas em texto puro.** Os hashes SHA-256 em `USERS` (dentro de `index.html`) já são o ponto fraco conhecido — não piorar adicionando mais segredos no código.
- **`anon key` do Supabase no HTML é esperado**, não é um vazamento a "corrigir" — a segurança real deve vir de RLS no Postgres. Não gaste tempo tentando "esconder" essa chave.
- **`due_date` é calculado na criação, não recalculado depois.** Se for mexer na lógica de vencimento, veja a regra completa em [DATA_MODEL.md](DATA_MODEL.md#3-regra-de-negócio-cálculo-de-due_date) antes — já houve um bug de "dia > 15" corrigido no commit `966de92`.
- **RLS hoje é permissiva** (leitura aberta, e escrita/exclusão liberadas para o role `anon` sem checar sessão real — confirmado ao vivo via `pg_policies`). Não assuma que dados estão protegidos no banco além do que está documentado em [ARCHITECTURE.md, seção 6](ARCHITECTURE.md#6-segurança--estado-atual-e-gaps-conhecidos) e [API.md](API.md#autenticação-das-requisições).
- **A confirmação de "quem pagou" (`paid_by`) não é uma trava de segurança**, é uma trava de fluxo no app (o botão de aprovar só aparece se `paidBy === currentUser`, mas nada impede alterar isso via console, dado o RLS acima). Não venda essa feature como proteção contra fraude — ela resolve erro/mal-entendido, não má-fé.

## Comandos úteis

```bash
# Rodar localmente
npx serve .

# Ver histórico recente
git log --oneline -20

# Schema do banco (copiar/colar no SQL Editor do Supabase)
# -> ver SUPABASE_MIGRATION_PLAN.md, seção 4
```

## Próximos passos recomendados

Ver lista priorizada em [PROGRESS.md](PROGRESS.md#próximos-passos-sugeridos) e o plano de fases em [ROADMAP.md](ROADMAP.md). Resumo: enviar ao GitHub os commits pendentes (PDF/CSV e tela de Análise), depois seguir para Supabase Auth (D2).

## Ao terminar uma etapa de trabalho

Atualize [PROGRESS.md](PROGRESS.md) (o que mudou) e este arquivo (se alguma decisão ou cuidado mudou) antes de encerrar a sessão.
