# Modelo de Dados — Gestão de Casa

## 1. Visão geral

Uma única tabela de negócio no Postgres (Supabase): `expenses`. Usuários **não** são uma tabela — são uma constante fixa no código (`USERS` em `index.html`), já que o sistema serve uma casa com 3 moradores fixos + 1 convidado.

## 2. Tabela `expenses`

| Coluna | Tipo | Regra | Descrição |
|---|---|---|---|
| `id` | `UUID` | PK, `gen_random_uuid()` | Identificador do lançamento |
| `date` | `DATE` | `NOT NULL` | Data em que o gasto ocorreu |
| `due_date` | `DATE` | `NOT NULL` | Data de vencimento — calculada na criação (ver regra de corte abaixo) |
| `value` | `NUMERIC(10,2)` | `> 0 AND <= 1000000` | Valor do gasto |
| `description` | `TEXT` | 1–500 caracteres | Descrição do gasto (campo é `desc` no JS, `description` no banco) |
| `categoria` | `ENUM categoria_enum` | default `'Outros'` | Uma de: Moradia, Alimentação, Serviços, Transporte, Saúde, Lazer, Outros |
| `payment_method` | `TEXT` | default `'Cartão de Crédito'` | Uma de: Cartão de Crédito, Débito, VR, Dinheiro |
| `paid` | `BOOLEAN` | default `FALSE` | `false` = em aberto, `true` = pago |
| `split` | `BOOLEAN` | default `FALSE` | Indica se o gasto é dividido entre mais de uma pessoa |
| `targets` | `TEXT[]` | 1 a 3 itens, subset de `['Leandro','Caroline','Adriana']` | Quem participa do rateio deste gasto |
| `created_by` | `TEXT` | `IN ('Leandro','Caroline','Adriana')` | Quem lançou — dono do registro para fins de edição/exclusão |
| `created_at` | `TIMESTAMPTZ` | default `now()` | |
| `updated_at` | `TIMESTAMPTZ` | atualizado via trigger | |
| `receipt` | `TEXT` | nullable | Comprovante em base64 (JPEG comprimido) — candidato a virar `receipt_url` quando migrar para Supabase Storage |
| `recorrente` | `BOOLEAN` | default `FALSE` | Se `true`, participa da lógica de replicação mensal |
| `notes` | `TEXT` | default `''` | Observações livres |
| `paid_by` | `TEXT` | `NOT NULL`, `IN ('Leandro','Caroline','Adriana')` | Quem **pagou de fato** (desembolsou o dinheiro) — pode ser diferente de `created_by`. Ver seção 6. |
| `payer_confirmation` | `TEXT` | `NOT NULL` default `'not_required'`, `IN ('not_required','pending','approved','rejected')` | Status de confirmação de `paid_by` quando é diferente de `created_by`. Ver seção 6. |
| `payer_confirmed_at` | `TIMESTAMPTZ` | nullable | Quando `payer_confirmation` saiu de `pending` (aprovado ou rejeitado) |

### Constraints importantes

- `UNIQUE INDEX` em (`created_by`, `description`, `due_date`) `WHERE recorrente = true` — impede duplicata ao "replicar" um gasto recorrente para o mês seguinte.
- `targets` restrito por `CHECK` a nomes válidos e tamanho 1–3 — Guest nunca pode ser target.
- `paid_by` restrito por `CHECK` aos 3 moradores — Guest nunca pode ser apontado como pagador.
- Migração `add_paid_by_confirmation_fields` (aplicada em 2026-07-04) fez backfill de `paid_by = created_by` e `payer_confirmation = 'not_required'` para os lançamentos existentes — nenhum gasto antigo virou pendência retroativamente.

### Índices

- `idx_expenses_date` (`date DESC`) — consulta principal.
- `idx_expenses_due_date` (`due_date`) — filtro por mês de vencimento (o mais usado na UI).
- `idx_expenses_due_open` (`due_date`) parcial `WHERE paid = false` — painel "próximos vencimentos".
- `idx_expenses_created_by`, `idx_expenses_categoria`, `idx_expenses_paid` — filtros da UI.

Schema SQL completo e comandos de criação: [SUPABASE_MIGRATION_PLAN.md, seção 4](../SUPABASE_MIGRATION_PLAN.md).

## 3. Regra de negócio: cálculo de `due_date`

Existe uma "data de corte" no dia 15 de cada mês, e a forma de pagamento decide se ela se aplica:

- **Cartão de Crédito** → sempre usa a data de corte:
  - Lançado com `date.day <= 15` → vence dia 15 do mês seguinte.
  - Lançado com `date.day > 15` → vence dia 15 de dois meses à frente.
- **Débito / VR / Dinheiro** → o usuário escolhe no formulário:
  - "Usar fechamento (dia 15)" → mesma regra acima.
  - "Cobrar imediato" → `due_date = date` (vence no mesmo dia do lançamento).

> Nota histórica: antes da correção em [966de92](../../.git) (`fix: corrigir logica de vencimento`), a regra de "dia > 15" estava incorreta. Hoje `due_date` é sempre gravado no momento da criação — o código evita recalcular esse valor depois via fallback (`e.dueDate || calcDueDate(e.date)`), que era uma fonte de bugs na versão anterior (Firestore).

## 4. Regra de negócio: cálculo de "quem deve a quem"

Implementado em `calcDividas()` ([index.html](../index.html)). Resolve a pergunta "se um gasto é dividido, quem precisa pagar quem depois?".

**Modelo:** quem pagou de fato (`paid_by`) adiantou o dinheiro; cada participante do rateio (`targets`) que não é o pagador fica devendo sua fatia (`valor / número de participantes`) a ele.

**Regras que fixam esse cálculo:**

1. **Escopo mensal, não cumulativo.** O cálculo usa todos os gastos do mês em exibição (`due_date` dentro do mês), ignorando os filtros de tela (pessoa/status/categoria/busca — esses são só para a tabela). Não existe registro de "isso já foi quitado entre nós" — se a dívida não for acertada dentro do mesmo mês, ela não aparece mais ao virar o mês, mesmo que ainda exista na vida real. É uma limitação conhecida, não um bug.
2. **Independe do campo `paid`.** `paid` indica que a fatura/conta **externa** foi quitada (ex: fatura do cartão paga ao banco) — não que os moradores já se acertaram entre si. São conceitos diferentes; o cálculo de dívida soma gastos pagos e não pagos igualmente.
3. **Itens com `payer_confirmation = 'pending'` ficam de fora do cálculo** até serem confirmados ou rejeitados (ver seção 6) — evita mostrar uma dívida baseada em uma afirmação não confirmada.
4. **Dívidas cruzadas entre o mesmo par de pessoas são compensadas (netting).** Se A deve a B e B deve a A no mesmo mês, o resumo mostra só a diferença líquida — nunca as duas dívidas ao mesmo tempo entre as mesmas duas pessoas.
5. **Transparência:** cada dívida líquida exibida tem um detalhamento (`openDividaDetalhe`) que lista os lançamentos individuais dos dois lados que compuseram aquele número, para qualquer pessoa poder conferir a conta.

## 5. Regra de negócio: confirmação de quem pagou (`paid_by`)

Resolve o caso "Caroline lança um gasto, mas quem pagou foi o Leandro (ex: comprou no cartão dele)".

- Por padrão, `paid_by = created_by` (`payer_confirmation = 'not_required'`) — o fluxo comum, sem necessidade de aprovação.
- Se quem lança aponta **outra pessoa** como `paid_by`, o lançamento vira `payer_confirmation = 'pending'` e some da conta de dívidas (seção 4, regra 3) até ser resolvido.
- A pessoa apontada vê o item em "🔔 Pendências" e escolhe:
  - **Confirmar** → `payer_confirmation = 'approved'`, `payer_confirmed_at = now()`. Ela passa a ser reconhecida como credora daquele gasto.
  - **Rejeitar** → `paid_by` é revertido para `created_by` (volta a valer "quem lançou pagou") e `payer_confirmation = 'rejected'` fica registrado (não volta para `'not_required'`) para manter o histórico de que houve uma correção.
- Reeditar um lançamento e apontar de novo o mesmo `paid_by` que já estava `approved`/`rejected` **não** reabre uma pendência — só vira `pending` de novo se o valor de `paid_by` mudar.

> **Limitação importante de segurança:** essa confirmação é uma trava de **fluxo dentro do app**, não uma trava de segurança no banco. As políticas de RLS ativas hoje (`update_anon_e_auth`) liberam UPDATE para qualquer requisição com a `anon key`, desde que `created_by` seja um dos 3 nomes válidos — não há verificação de sessão real de quem está "logado", porque a autenticação client-side (D2 em [DECISIONS.md](DECISIONS.md)) não usa Supabase Auth. Ou seja, hoje é tecnicamente possível forjar uma aprovação via console do navegador. O valor real da feature é evitar erro/mal-entendido no uso normal, não impedir fraude deliberada — isso só muda de verdade quando D2 for implementada.

## 6. Entidade "Usuário" (não é tabela)

Definida como constante no `index.html`:

```js
const USERS = {
  Leandro:  { pwHash: '...', badge: 'badge-leandro',  readonly: false },
  Caroline: { pwHash: '...', badge: 'badge-caroline', readonly: false },
  Adriana:  { pwHash: '...', badge: 'badge-adriana',  readonly: false },
  Guest:    { pwHash: '...', badge: 'badge-guest',    readonly: true  },
};
```

Quando a migração para Supabase Auth acontecer (ver [ROADMAP.md](ROADMAP.md)), isso deixa de ser uma constante e passa a ser gerenciado pelo painel de Authentication do Supabase, mapeado por e-mails fictícios (`leandro@casa.local` etc.).

## 7. Sem histórico/auditoria formal (exceto confirmação de pagador)

Não existe tabela de log/auditoria separada. `created_at`/`updated_at` na própria linha são o único rastro de quando um gasto foi criado/alterado — não há histórico de quem alterou o quê ao longo do tempo (se um valor é editado, o valor anterior se perde). A única exceção é `payer_confirmation`/`payer_confirmed_at` (seção 5), que guarda se uma afirmação de "quem pagou" foi aprovada ou rejeitada — mas isso registra só o resultado final, não um histórico de múltiplas tentativas.
