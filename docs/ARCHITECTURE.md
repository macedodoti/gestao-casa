# Arquitetura — Gestão de Casa

## 1. Visão geral

```
┌─────────────────────────────┐         ┌──────────────────────────────┐
│         Navegador            │         │           Supabase            │
│  index.html (HTML+CSS+JS)    │  HTTPS  │  ┌──────────────────────────┐  │
│  - Vanilla JS, sem build     │────────▶│  │ PostgreSQL (tabela        │  │
│  - Supabase JS SDK via CDN   │         │  │ `expenses`, RLS ativo)    │  │
│                              │  WSS    │  └──────────────────────────┘  │
│                              │────────▶│  Realtime (postgres_changes)  │
└─────────────────────────────┘         └──────────────────────────────┘
        │
        │ hospedado em
        ▼
  GitHub Pages / Netlify (estático, sem servidor próprio)
```

Não existe backend próprio. O "backend" é 100% o Supabase (Postgres + Auth + Realtime + Storage gerenciados). O frontend é um único arquivo `index.html` que fala diretamente com o Supabase via SDK JS, usando a `anon key` pública.

## 2. Frontend

- **Arquivo único:** [index.html](../index.html) — HTML, CSS e JavaScript no mesmo arquivo, sem bundler/transpiler.
- **Sem framework:** DOM manipulado diretamente (`document.getElementById`, `innerHTML`).
- **Estado em memória:** array `allExpenses` recarregado do Supabase a cada mudança (não há store tipo Redux/Zustand).
- **Renderização:** funções `renderAll()` / `renderTable()` reconstroem o HTML da tabela a cada mudança de filtro ou dado.
- **Responsividade:** CSS próprio, tema escuro fixo (variáveis CSS em `:root`).

## 3. Backend (Supabase)

- **Banco:** PostgreSQL gerenciado pelo Supabase. Uma única tabela de negócio: `expenses` (ver [DATA_MODEL.md](DATA_MODEL.md)).
- **Acesso:** direto do browser via `@supabase/supabase-js@2` (CDN, sem instalar dependências). Não existe camada de API própria (sem Express/Next API routes) — o Supabase client já expõe PostgREST.
- **Realtime:** canal `postgres_changes` na tabela `expenses` notifica todos os clientes conectados quando um gasto muda, sem precisar de polling.
- **Segurança de acesso:** Row Level Security (RLS) habilitado na tabela. Hoje a política é permissiva (leitura aberta para `anon`/`authenticated`; escrita depende de checagens no client, não 100% impostas pelo banco) — ver seção 6.

## 4. Autenticação

**Estado atual:** login client-side. Um objeto `USERS` no próprio `index.html` mapeia nome → hash SHA-256 da senha. O login compara o hash digitado com o hash salvo, sem qualquer chamada de rede — não existe sessão de servidor.

**Direção decidida:** migrar para **Supabase Auth** (e-mails fictícios tipo `leandro@casa.local` + senha real), para ganhar:
- Sessão real (JWT) validável pelo Postgres via RLS (`auth.jwt() ->> 'name'`).
- Rate-limit de brute-force feito pelo servidor, não por `localStorage` (hoje contornável limpando o storage do navegador).
- Fim da senha hash exposta no HTML público.

Essa migração ainda não foi implementada — está registrada como decisão pendente em [DECISIONS.md](DECISIONS.md) e passo do [ROADMAP.md](ROADMAP.md).

## 5. Deploy

- **Hospedagem:** estático — GitHub Pages ou Netlify (decisão confirmada: manter estático, sem Vercel/Render, pois não há necessidade de servidor Node).
- **Build:** nenhum. `git push` → arquivo já é servido como está.
- **Variáveis de ambiente:** não existem — `SUPABASE_URL` e a `anon key` estão hardcoded no HTML (isso é esperado e seguro para uma `anon key`, já que a proteção real deve vir de RLS no Postgres, não de esconder a chave).

## 6. Segurança — estado atual e gaps conhecidos

| Camada | Situação |
|---|---|
| Senha | Hash SHA-256 client-side, sem salt, visível no código-fonte |
| Sessão | Inexistente — "logado" é só uma variável JS (`currentUser`) |
| Brute-force | Bloqueio de 5 tentativas / 15 min via `localStorage` (contornável limpando dados do navegador) |
| RLS leitura | Aberta (`USING (true)`) para `anon` — qualquer um com a URL lê todos os gastos |
| RLS escrita | Depende de `authenticated`, mas o app não usa Supabase Auth ainda, então a política real em produção pode estar mais permissiva do que o desenhado — **validar antes de assumir que está ativa** |
| CSP | Configurado no `<meta>` do HTML, restringindo domínios a `self` + `*.supabase.co` + `cdn.jsdelivr.net` |

Auditoria completa de gaps de performance e segurança: [SUPABASE_MIGRATION_PLAN.md](../SUPABASE_MIGRATION_PLAN.md).

## 7. Sem filas, workers ou jobs agendados

Não há processamento assíncrono, cron jobs ou filas — todas as operações são síncronas request/response ou realtime push. O único "agendamento" é lógico (cálculo de data de corte no dia 15), não um job de verdade.

## 8. Sem serviços externos além do Supabase

Não há integração com gateway de pagamento, e-mail transacional, ou serviços de IA. Comprovantes de pagamento são fotos comprimidas no próprio client (canvas → JPEG) e salvas como base64 na linha do banco — não usam serviço de storage de arquivos (ver gap A2 no plano de migração).

## 9. Tela de Análise (KPIs)

Tela adicional (`#analise-view`, alterna com `#tabela-view` via `toggleAnaliseView()`) com 3 gráficos usando **Chart.js 4** (carregado via CDN, mesmo padrão do `supabase-js` — sem build, sem framework novo). É 100% client-side: nenhuma consulta nova ao Supabase, apenas reprocessamento de `allExpenses` (já carregado por completo na sessão) e reaproveitamento de `getMonthExpenses()`/`calcDividas()`.

- **Gasto por Categoria** — donut com total no centro e legenda customizada (valor + %), cores derivadas das mesmas usadas nas tags de categoria da tabela (`CATEGORIA_CORES` no `index.html`).
- **Tendência Mensal** — área com gradiente, janela de 6 meses ancorada no mês em exibição (`viewMonth`/`viewYear`, não em "hoje" — assim navegar de mês também desloca a janela), com badge de variação percentual vs mês anterior.
- **Ranking por Pessoa × Categoria** — barras horizontais agrupadas por morador, categorias ordenadas pela maior soma primeiro (leitura tipo Pareto).

Todas as instâncias de `Chart` são guardadas em variáveis de módulo (`chartCategoria`, `chartTendencia`, `chartRanking`) e destruídas (`.destroy()`) antes de recriar a cada re-render, evitando vazamento de canvas ao trocar de mês. Animações respeitam `prefers-reduced-motion`.

O contexto de design dessa tela (personalidade visual, referências, anti-referências) está documentado em `PRODUCT.md`, na raiz do repositório — gerado com o skill Impeccable ao redesenhar os gráficos para um visual "fintech" (Nubank/XP/Trade Republic) em vez do padrão genérico de biblioteca.
