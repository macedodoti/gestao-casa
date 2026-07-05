# API — Gestão de Casa

Não existe uma API própria (sem Express/Next API routes). O frontend fala diretamente com o Supabase via `supabase-js`, que expõe a tabela `expenses` através do PostgREST autogerado pelo Supabase. Este documento mapeia as operações que o app realiza, como se fossem "endpoints".

## Autenticação das requisições

Todas as chamadas usam a `anon key` pública do Supabase (configurada em `index.html`). Não há token de usuário — a permissão hoje é controlada pela lógica do client (SHA-256 local) e pela política de RLS no banco, não por um JWT de sessão real. Isso é uma limitação conhecida (ver [ARCHITECTURE.md](ARCHITECTURE.md#6-segurança--estado-atual-e-gaps-conhecidos)).

**Políticas de RLS confirmadas ao vivo no projeto Supabase em 2026-07-04** (via `pg_policies`, não apenas o que estava no plano de migração):

| Política | Comando | Roles | Regra |
|---|---|---|---|
| `leitura_aberta` | SELECT | `anon`, `authenticated` | `true` — qualquer um lê tudo |
| `escrita_anon_e_auth` | INSERT | `anon`, `authenticated` | `created_by IN ('Leandro','Caroline','Adriana')` |
| `update_anon_e_auth` | UPDATE | `anon`, `authenticated` | `created_by IN ('Leandro','Caroline','Adriana')` |
| `delete_anon_e_auth` | DELETE | `anon`, `authenticated` | `created_by IN ('Leandro','Caroline','Adriana')` |

Note que essas políticas liberam o role `anon` (a chave usada pelo app hoje) em tudo — elas não verificam **quem está logado no app**, só que o valor gravado em `created_by` seja um nome válido. Ou seja, qualquer requisição com a `anon key` pode alterar/excluir qualquer linha, independente de quem realmente esteja "logado" na tela. Isso vale também para o fluxo de confirmação de pagador (seção 9) — reforça por que ele é tratado como trava de fluxo, não de segurança.

## Operações

### 1. Listar gastos (carga inicial + realtime)

```js
supabase.from('expenses').select('*').order('date', { ascending: false })
```
- **Equivalente a:** `GET /expenses?order=date.desc`
- **Local no código:** `subscribeExpenses()`
- **Resposta:** array de linhas da tabela `expenses` (mapeadas de `snake_case` para `camelCase` no client: `description→desc`, `due_date→dueDate`, `created_by→createdBy`, `payment_method→paymentMethod`).
- Após a carga inicial, um canal Realtime (`postgres_changes`, evento `*`) recarrega a lista quando qualquer linha muda.

### 2. Criar gasto

```js
supabase.from('expenses').insert({ date, due_date, value, description, categoria, payment_method, paid, split, targets, created_by, receipt, recorrente, notes, paid_by, payer_confirmation, payer_confirmed_at })
```
- **Equivalente a:** `POST /expenses`
- **Validações client-side antes do insert:** valor > 0, descrição obrigatória, ao menos 1 target, `due_date` calculado conforme regra de corte/imediato.
- `paid_by` default é o próprio `created_by` (`payer_confirmation: 'not_required'`). Se apontar outra pessoa, vai como `payer_confirmation: 'pending'` — ver seção 9.
- **Erros esperados:** violação de `CHECK` (valor fora do range, target inválido, `paid_by` inválido) ou `UNIQUE` (duplicata de recorrência) retornada pelo Postgres.

### 3. Editar gasto

```js
supabase.from('expenses').update({ ...campos }).eq('id', id)
```
- **Equivalente a:** `PATCH /expenses/:id`
- Somente o `created_by` deveria poder editar (hoje reforçado só no client — RLS real depende da migração para Supabase Auth, ver tabela de políticas acima).
- Se `paid_by` for alterado para um valor diferente do que já estava salvo, `payer_confirmation` volta para `'pending'` (reabre a necessidade de confirmação). Se `paid_by` for reenviado igual ao que já estava `approved`/`rejected`, o status é preservado.

### 4. Marcar pago / reabrir (toggle individual)

```js
supabase.from('expenses').update({ paid: !e.paid }).eq('id', id)
```
- **Equivalente a:** `PATCH /expenses/:id { paid }`

### 5. "Pagar Todos" (lote, restrito ao usuário atual)

```js
supabase.from('expenses').update({ paid: true }).in('id', ids)
```
- **Equivalente a:** `PATCH /expenses?id=in.(...)`
- `ids` é filtrado no client para conter apenas gastos em aberto pertencentes ao usuário logado, antes de disparar a query.

### 6. Excluir gasto

```js
supabase.from('expenses').delete().eq('id', id)
```
- **Equivalente a:** `DELETE /expenses/:id`

### 7. Replicar gasto recorrente

- Cria um novo registro para o mês seguinte a partir de um gasto com `recorrente = true`, reaproveitando descrição/valor/categoria/targets.
- Protegido no banco pelo `UNIQUE INDEX` em (`created_by`, `description`, `due_date`) `WHERE recorrente = true` — uma tentativa de duplicata retorna erro de violação de unicidade.

### 8. Exportar CSV ou PDF

- Ambas são operações 100% client-side — nenhuma chamada ao Supabase.
- **CSV** (`exportCSV()`): monta uma string a partir de `getFiltered()` e dispara download via `Blob`. Coluna "Valor" usa `fmtBRL()` (ex: `"R$ 15,00"`), consistente com o resto da tela.
- **PDF** (`exportPDF()`): monta um relatório em HTML (resumo do mês, "quem deve a quem" via `calcDividas()`, e um cartão por lançamento agrupado por status) numa nova janela e aciona `window.print()` — o usuário escolhe "Salvar como PDF" no destino de impressão. Sem biblioteca externa. Se o navegador bloquear o pop-up, mostra um toast pedindo para liberar.

### 9. Confirmar ou rejeitar "quem pagou de fato"

```js
// Aprovar
supabase.from('expenses').update({ payer_confirmation: 'approved', payer_confirmed_at: new Date().toISOString() }).eq('id', id)

// Rejeitar — reverte paid_by para quem lançou
supabase.from('expenses').update({ paid_by: createdBy, payer_confirmation: 'rejected', payer_confirmed_at: new Date().toISOString() }).eq('id', id)
```
- **Equivalente a:** `PATCH /expenses/:id { payer_confirmation, payer_confirmed_at, [paid_by] }`
- **Local no código:** `confirmarPagador(id, aprovado)`, chamado a partir do modal de "Pendências".
- Só deveria ser possível para a pessoa apontada em `paid_by` enquanto `payer_confirmation === 'pending'` — hoje isso é checado só no client (`e.paidBy !== currentUser` bloqueia o botão), não no banco. Ver ressalva de RLS no topo deste documento.

## Erros e tratamento

Não há um formato de erro padronizado de API própria — os erros vêm direto do Supabase client (`{ data, error }`), e o app exibe uma mensagem genérica via `showToast`/`showErr` quando `error` não é `null`. Não há retry automático nem fila de operações offline.
