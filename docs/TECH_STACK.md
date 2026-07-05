# Stack Tecnológica — Gestão de Casa

| Camada | Escolha | Motivo |
|---|---|---|
| Frontend | HTML + CSS + JavaScript vanilla, arquivo único | Projeto doméstico, sem necessidade de build, deploy é literalmente copiar um arquivo. Um framework (React/Vue) adicionaria complexidade sem benefício real no tamanho atual do app. |
| Banco de dados | PostgreSQL (via Supabase) | Substituiu o Firebase Firestore. Dados são relacionais por natureza (uma tabela de gastos com filtros por data/pessoa/categoria) — SQL com índices resolve isso melhor que um NoSQL de documentos. Ver auditoria completa em [SUPABASE_MIGRATION_PLAN.md](../SUPABASE_MIGRATION_PLAN.md). |
| Backend-as-a-Service | Supabase | Dá Postgres gerenciado + Realtime + Auth + Storage em um único serviço, sem precisar manter servidor próprio. Alternativa a "escrever uma API Node" que seria over-engineering para uma tabela só. |
| Autenticação (atual) | Hash SHA-256 client-side, hardcoded no `index.html` | Herdado da versão Firebase original. Funcional mas inseguro (sem sessão real, hash exposto). Mantido temporariamente pela simplicidade. |
| Autenticação (decidida, pendente de implementação) | Supabase Auth | Resolve os dois problemas acima com o mesmo provedor que já hospeda o banco — não introduz um serviço novo (ex: Clerk/Auth0). |
| Realtime | Supabase Realtime (`postgres_changes`) | Necessário para que todos os moradores vejam o mesmo estado sem dar F5. Substituiu `onSnapshot` do Firestore com API equivalente. |
| Storage de comprovantes (atual) | Base64 embutido na coluna `receipt` | Herdado do Firebase. Funciona, mas infla o tamanho de cada linha (~50-270KB por comprovante) e é lido mesmo quando a imagem não é exibida. |
| Storage de comprovantes (planejado) | Supabase Storage | Resolve o problema acima guardando apenas uma URL na tabela. Não implementado ainda — ver [ROADMAP.md](ROADMAP.md). |
| Hospedagem | GitHub Pages ou Netlify | Decisão confirmada: continuar estático. Não há necessidade de Vercel/Render porque não existe servidor Node/API própria para rodar — hospedar em uma plataforma com build de framework seria desnecessário. |
| CDN de dependências | jsDelivr (`@supabase/supabase-js@2` e `chart.js@4` via `<script>`) | Evita `npm install`/bundler — mesmo padrão de carregamento para qualquer biblioteca nova, mantendo o app como arquivo único sem build. |
| Gráficos (tela de Análise) | Chart.js 4 (CDN) | Biblioteca leve, sem dependência de framework, suficiente para os 3 KPIs (donut, linha, barras horizontais) sem escrever renderização de gráfico na mão. |
| Contexto de design | `PRODUCT.md` (raiz do repo) | Gerado com o skill Impeccable ao redesenhar a tela de Análise — documenta personalidade visual, público e anti-referências, para manter consistência em futuras mudanças de UI sem reabrir a conversa toda vez. |
| Controle de versão | Git + GitHub | Padrão. |

## O que **não** está no stack (e por quê)

- **Sem ORM (Prisma/Drizzle):** o app fala com Supabase via `supabase-js`/PostgREST direto do browser — não há camada de servidor própria que precisaria de um ORM.
- **Sem framework frontend (React/Next.js):** decisão confirmada de manter o app como está (single-file), pelo tamanho e simplicidade do domínio (uma tela, uma tabela).
- **Sem fila/worker (BullMQ, cron):** não há processamento assíncrono no domínio do produto.
- **Sem serviço de IA:** decisão explícita de não incluir IA — ver [PRD.md](PRD.md#7-funcionalidades-fora-do-mvp-backlog--ver-roadmapmd).
