# Roadmap — Gestão de Casa

## MVP (concluído, em produção)

- [x] Lançamento, edição, exclusão de gastos
- [x] Divisão entre moradores
- [x] Categorias e formas de pagamento
- [x] Regra de vencimento por data de corte + vencimento imediato
- [x] Recorrência mensal
- [x] Login com senha + brute-force lockout
- [x] Filtros por mês/pessoa/status/categoria/busca
- [x] Exportar CSV
- [x] Migração Firebase → Supabase/PostgreSQL
- [x] Exportar em PDF (além de CSV)
- [x] "Quem deve a quem" + confirmação de "quem pagou de fato"
- [x] Tela "📊 Análise" com KPIs (gasto por categoria, tendência de 6 meses, ranking por pessoa)

## Versão 1 — Segurança de verdade

- [ ] Migrar autenticação para Supabase Auth (decisão D2 em [DECISIONS.md](DECISIONS.md))
- [ ] RLS real: leitura exige sessão autenticada, escrita/edição restrita ao `created_by`
- [ ] Remover hashes de senha do HTML público
- [x] Corrigir `README.md` para refletir a stack Supabase (hoje descreve Firebase)

## Versão 2 — Performance e limpeza técnica

- [ ] Mover comprovantes de base64 para Supabase Storage (`receipt` → `receipt_url`)
- [ ] Mover filtros restantes para server-side (evitar carregar mais dados que o necessário)
- [ ] Converter `paid` de string legada para booleano em qualquer lugar que ainda dependa do formato antigo
- [ ] Adicionar `pg_trgm` para busca textual server-side

## Melhorias futuras (sem data definida)

- [ ] Histórico/auditoria de edições (hoje uma edição sobrescreve o valor anterior sem rastro)
- [ ] Separar o HTML monolítico em módulos, se o arquivo continuar crescendo (hoje ~1.245 linhas)
- [ ] Avaliar necessidade de categorização automática de gastos por IA **somente se** o volume de lançamentos tornar a categorização manual uma fricção real (decisão D4 — hoje fora de escopo)

## Fora de escopo (decisão explícita, não é "ainda não fizemos")

- Multi-tenant / múltiplas casas — o sistema é feito sob medida para uma casa com 3 moradores fixos.
- App mobile nativo — o uso via navegador mobile já atende.
- Qualquer gateway de pagamento — o app registra gastos, não processa pagamentos reais.
