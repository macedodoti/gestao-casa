# SUPABASE_MIGRATION_PLAN.md

> Auditoria e plano completo de migração do Sistema Gestão de Casa para Supabase.
> Skills aplicadas: `fullstack-developer` + `supabase-postgres-best-practices`
> Data: 2026-06-18

---

## 1. Stack Identificada

| Camada | Atual | Pós-migração |
|---|---|---|
| Frontend | HTML5 + CSS + JS Vanilla (arquivo único) | Mesmo (sem mudança obrigatória) |
| Banco | Firebase Firestore (NoSQL) | Supabase PostgreSQL |
| Auth | SHA-256 client-side hardcoded no HTML | Manter no curto prazo / Supabase Auth no futuro |
| Realtime | Firestore `onSnapshot` | Supabase Realtime (`postgres_changes`) |
| Storage | Base64 embutido em documentos Firestore | Manter base64 no curto prazo / Supabase Storage no futuro |
| SDK | Firebase SDK 10.12.2 via CDN | Supabase JS v2 via CDN |
| Deploy | GitHub Pages / Netlify (estático) | Sem mudança |

---

## 2. Entidades, Tabelas e Consultas Mapeadas

### Coleção Firestore → Tabela PostgreSQL

```
Firestore: expenses (1 coleção)
PostgreSQL: expenses (1 tabela)
```

#### Schema atual (Firestore Document)

```javascript
{
  date:       string,    // "YYYY-MM-DD"
  dueDate:    string,    // "YYYY-MM-DD"
  value:      number,    // 0 < value <= 1_000_000
  desc:       string,    // max 500 chars
  categoria:  string,    // enum de 7 valores (não validado no tipo)
  paid:       string,    // "open" | "paid"
  targets:    string[],  // ["Leandro"], ["Caroline","Adriana"] etc
  split:      boolean,
  createdBy:  string,    // "Leandro" | "Caroline" | "Adriana"
  createdAt:  timestamp,
  updatedAt:  timestamp,
  receipt:    string,    // base64 JPEG ou null
  recorrente: boolean,
  notes:      string
}
```

### Consultas Firestore × Equivalente PostgreSQL

| # | Local (arquivo/linha) | Consulta Firestore | Equivalente SQL |
|---|---|---|---|
| Q1 | `index.html:631` | `collection('expenses').orderBy('date','desc').onSnapshot()` | `SELECT * FROM expenses ORDER BY date DESC` |
| Q2 | `index.html:989` | `doc(id).update(data)` | `UPDATE expenses SET ... WHERE id = $1` |
| Q3 | `index.html:993` | `collection.add(data)` | `INSERT INTO expenses (...) VALUES (...)` |
| Q4 | `index.html:1017` | `doc(id).update({paid, updatedAt})` | `UPDATE expenses SET paid=$1, updated_at=now() WHERE id=$2` |
| Q5 | `index.html:1034` | `Promise.all(N × doc(id).update(...))` | `UPDATE expenses SET paid=true WHERE id = ANY($1)` |
| Q6 | `index.html:1050` | `collection.add({...réplica...})` | `INSERT INTO expenses (...) SELECT ...` |
| Q7 | `index.html:1146` | `doc(id).delete()` | `DELETE FROM expenses WHERE id = $1` |
| Q8 | `index.html:543` | `collection.limit(1).get()` | `SELECT 1 FROM expenses LIMIT 1` |

---

## 3. Problemas Encontrados — Por Prioridade

---

### CRÍTICO

---

#### C1 — Full Collection Load sem paginação

**Arquivo:** `index.html`  
**Linha:** 631–634  
**Impacto:** Carrega 100% dos documentos da coleção a cada login. Com 1.000 registros, são 1.000 leituras Firestore por sessão. Em PostgreSQL sem LIMIT, seria um full table scan com toda a carga sendo transferida ao cliente. Degrada performance de forma exponencial conforme o histórico cresce.

```javascript
// PROBLEMA — código atual
unsubscribeSnapshot = db.collection('expenses')
  .orderBy('date', 'desc')
  .onSnapshot(snap => {
    allExpenses = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderAll();
  });
```

```javascript
// CORRIGIDO — Supabase com carga inicial filtrada por janela de 6 meses
const sixMonthsAgo = new Date();
sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

const { data, error } = await supabase
  .from('expenses')
  .select('id, date, due_date, value, desc, categoria, paid, targets, split, created_by, recorrente, notes, receipt_url, created_at, updated_at')
  .gte('due_date', sixMonthsAgo.toISOString().split('T')[0])
  .order('date', { ascending: false });

allExpenses = data ?? [];
renderAll();

// Realtime para atualizações subsequentes
supabase.channel('expenses-changes')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, payload => {
    // atualizar allExpenses incrementalmente
    handleRealtimeChange(payload);
  })
  .subscribe();
```

---

#### C2 — Todos os filtros são client-side (nenhum server-side)

**Arquivo:** `index.html`  
**Linhas:** 673–703  
**Impacto:** Os 7 filtros (mês, pessoa, status, categoria, busca, vencimento, ordenação) são aplicados em JS depois de carregar a coleção inteira. O servidor nunca filtra nada. Em PostgreSQL, cada filtro pode usar um índice — o servidor retornaria apenas os registros necessários.

```javascript
// PROBLEMA — filtro 100% client-side após load total
function getFiltered() {
  const who    = document.getElementById('filter-who')?.value || '';
  const status = document.getElementById('filter-status')?.value || '';
  // ... filtra allExpenses (coleção INTEIRA em memória)
  const result = allExpenses.filter(e => { ... });
}
```

```javascript
// CORRIGIDO — consulta server-side por mês visualizado
async function loadMonthExpenses(year, month) {
  // Primeiro dia e último dia do mês de vencimento
  const from = `${year}-${String(month + 1).padStart(2,'0')}-01`;
  const to   = `${year}-${String(month + 1).padStart(2,'0')}-28`; // dia 15 cai sempre neste range
  
  let query = supabase
    .from('expenses')
    .select('*')
    .gte('due_date', from)
    .lte('due_date', to)
    .order('paid', { ascending: true })
    .order('due_date', { ascending: true });

  const who    = document.getElementById('filter-who').value;
  const status = document.getElementById('filter-status').value;
  const cat    = document.getElementById('filter-cat').value;

  if (who)    query = query.contains('targets', [who]);
  if (status) query = query.eq('paid', status === 'paid');
  if (cat)    query = query.eq('categoria', cat);

  const { data, error } = await query;
  allExpenses = data ?? [];
  renderAll();
}
```

---

#### C3 — `allow read: if true` — leitura aberta sem autenticação

**Arquivo:** `README.md` (linha 45) / Regras Firestore  
**Impacto:** Qualquer pessoa com a URL do app lê TODOS os gastos de todos os moradores. Não há controle de acesso na leitura. Em Supabase, RLS pode exigir ao menos um token de sessão válido.

```
// PROBLEMA — Firestore Rules
allow read: if true;  // qualquer pessoa lê tudo
```

```sql
-- CORRIGIDO — RLS Supabase
-- Opção A (curto prazo): restringir à anon key com secret compartilhado
-- Opção B (longo prazo, recomendada): Supabase Auth

ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses FORCE ROW LEVEL SECURITY;

-- Política de leitura: qualquer sessão autenticada (após login)
CREATE POLICY "Leitura autenticada"
  ON expenses FOR SELECT
  TO authenticated
  USING (true);

-- Política de escrita: apenas o criador pode alterar
CREATE POLICY "Escrita pelo criador"
  ON expenses FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()::text) = created_by_uid)
  WITH CHECK ((SELECT auth.uid()::text) = created_by_uid);
```

---

#### C4 — Senhas SHA-256 hardcoded no HTML público

**Arquivo:** `index.html`  
**Linhas:** 513–517  
**Impacto:** Os hashes SHA-256 das senhas estão visíveis para qualquer pessoa que inspecione o código fonte. Ataques offline de dicionário (rainbow tables) são triviais com SHA-256 sem salt. Nenhuma rotação de senha é possível sem editar e redeployar o arquivo.

```javascript
// PROBLEMA
const USERS = {
  Leandro:  { pwHash: 'REDACTED_PWHASH', ... },
  Caroline: { pwHash: 'REDACTED_PWHASH', ... },
  // ...
};
```

```javascript
// CORRIGIDO — Supabase Auth (migração futura recomendada)
async function doLogin() {
  const email = USER_EMAILS[selectedLoginUser]; // mapeamento nome → email
  const pwd   = document.getElementById('login-password').value;

  const { data, error } = await supabase.auth.signInWithPassword({ email, password: pwd });

  if (error) {
    // brute-force tratado pelo Supabase Auth nativamente
    showErr(err, 'Senha incorreta.');
    return;
  }
  currentUser = selectedLoginUser;
  // continuar fluxo...
}
```

> **Plano de migração de senhas:** Criar 4 usuários no Supabase Auth Dashboard com emails fictícios (`leandro@casa.local`, `caroline@casa.local`, etc.) e senhas definidas pelos moradores. Remover o objeto `USERS` do HTML.

---

### ALTO

---

#### A1 — N+1 Updates em `marcarTudoPago`

**Arquivo:** `index.html`  
**Linha:** 1034  
**Impacto:** Cada gasto aberto gera uma chamada HTTP separada ao Firebase. Com 20 itens abertos, são 20 requests simultâneos. Em PostgreSQL, uma única query com `WHERE id = ANY(...)` faria o mesmo em 1 round-trip.

```javascript
// PROBLEMA — N requests individuais
await Promise.all(
  abertos.map(e => db.collection('expenses').doc(e.id).update({ paid: 'paid', updatedAt: ts }))
);
```

```javascript
// CORRIGIDO — 1 única query
const ids = abertos.map(e => e.id);
const { error } = await supabase
  .from('expenses')
  .update({ paid: true, updated_at: new Date().toISOString() })
  .in('id', ids);

if (!error) showToast(`${abertos.length} item(s) marcados como pagos ✔`, 'success');
```

---

#### A2 — Imagens base64 armazenadas no banco de dados

**Arquivo:** `index.html`  
**Linhas:** 937, 984  
**Impacto:** Comprovantes JPEG (~50–200KB cada) são salvos como string base64 dentro dos documentos. Isso infla cada documento em até 270KB, aumenta custo e latência em TODAS as leituras — mesmo quando a imagem não é exibida. Em PostgreSQL, uma coluna `TEXT` com base64 de 200KB por linha multiplica o tamanho da tabela em ordens de magnitude.

```javascript
// PROBLEMA — base64 salvo diretamente no documento
pendingReceiptData = canvas.toDataURL('image/jpeg', 0.65); // linha 937
// ...
const data = { ..., receipt: pendingReceiptData || null }; // linha 984
```

```javascript
// CORRIGIDO — Supabase Storage (migração futura recomendada)
async function uploadReceipt(file, expenseId) {
  const path = `receipts/${currentUser}/${expenseId}.jpg`;
  const { error } = await supabase.storage
    .from('receipts')
    .upload(path, file, { contentType: 'image/jpeg', upsert: true });

  if (error) throw error;
  const { data } = supabase.storage.from('receipts').getPublicUrl(path);
  return data.publicUrl; // salvar este URL em vez de base64
}

// No schema: receipt_url TEXT (URL, não base64)
```

> **Curto prazo:** manter `receipt` como `TEXT` no PostgreSQL. Funciona. Migrar para Storage quando conveniente.

---

#### A3 — Ausência de índices nas colunas filtradas

**Impacto:** Sem índices, toda consulta faz sequential scan na tabela. Em 10.000 linhas de histórico, as queries de "próximos vencimentos" e filtros por mês percorrem todos os registros.

```sql
-- ÍNDICES RECOMENDADOS

-- Q1: orderBy date DESC (consulta principal)
CREATE INDEX idx_expenses_date ON expenses (date DESC);

-- Filtro por mês de vencimento (filtro mais comum)
CREATE INDEX idx_expenses_due_date ON expenses (due_date);

-- Filtro "próximos vencimentos" — paid=false e due_date >= hoje
CREATE INDEX idx_expenses_due_open ON expenses (due_date)
  WHERE paid = false;

-- Filtro por criador (controle de permissão nas operações)
CREATE INDEX idx_expenses_created_by ON expenses (created_by);

-- Filtro por categoria
CREATE INDEX idx_expenses_categoria ON expenses (categoria);

-- Filtro por status
CREATE INDEX idx_expenses_paid ON expenses (paid);

-- Busca por descrição (se usar pg_trgm no futuro)
-- CREATE INDEX idx_expenses_desc_trgm ON expenses USING gin (desc gin_trgm_ops);
```

---

#### A4 — `paid` como string `"open"/"paid"` em vez de booleano

**Arquivo:** `index.html`  
**Linhas:** 316–318, 730, 749, 1016  
**Impacto:** Comparações `e.paid === 'open'` são mais propensas a bugs do que `!e.paid`. Em PostgreSQL, uma coluna `BOOLEAN` é mais eficiente para índices parciais (`WHERE paid = false`) e semântica mais clara.

```javascript
// PROBLEMA
if (e.paid === 'paid') ...
if (e.paid === 'open') ...
paid: 'paid' | 'open'
```

```sql
-- CORRIGIDO no schema
paid BOOLEAN NOT NULL DEFAULT FALSE
-- "open" = false, "paid" = true

-- No JavaScript pós-migração:
-- if (e.paid)  → pago
-- if (!e.paid) → em aberto
```

---

### MÉDIO

---

#### M1 — `calcDueDate` recalculado em 6+ lugares

**Arquivo:** `index.html`  
**Linhas:** 681, 697, 727, 741, 797, 1068, 1093, 1097, 1113  
**Impacto:** O campo `dueDate` já é persistido no Firestore, mas o código usa `e.dueDate || calcDueDate(e.date) || e.date` como fallback em 9 lugares diferentes. Isso é código defensivo de compatibilidade que vai virar dead code após migração — basta garantir que `due_date` seja `NOT NULL` no schema PostgreSQL.

```javascript
// PROBLEMA — fallback defensivo repetido 9x
const dueStr = e.dueDate || calcDueDate(e.date) || e.date;
```

```sql
-- CORRIGIDO no schema — campo NOT NULL elimina necessidade de fallback
due_date DATE NOT NULL,

-- E na migration de dados: calcular due_date para registros que não têm
UPDATE expenses
SET due_date = (
  CASE
    WHEN EXTRACT(DAY FROM date) <= 15
      THEN (date + INTERVAL '1 month')::date - EXTRACT(DAY FROM date)::int + 15
    ELSE (date + INTERVAL '2 months')::date - EXTRACT(DAY FROM date)::int + 15
  END
)
WHERE due_date IS NULL;
```

---

#### M2 — `categoria` como string livre sem constraint

**Arquivo:** `index.html`  
**Linha:** 978  
**Impacto:** Qualquer string pode ser salva em `categoria`. Um document corrompido com `categoria: "XYZ"` não encontraria o CSS `tag-xyz` e ficaria sem estilo. Em PostgreSQL, um `CHECK CONSTRAINT` ou tipo `ENUM` rejeita valores inválidos no banco.

```javascript
// PROBLEMA — sem validação de tipo no campo
const categoria = document.getElementById('f-cat').value; // qualquer valor
```

```sql
-- CORRIGIDO — ENUM PostgreSQL
CREATE TYPE categoria_enum AS ENUM (
  'Moradia', 'Alimentação', 'Serviços', 'Transporte', 'Saúde', 'Lazer', 'Outros'
);

-- Na tabela:
categoria categoria_enum NOT NULL DEFAULT 'Outros'
```

---

#### M3 — `targets` como array de strings sem chave estrangeira

**Arquivo:** `index.html`  
**Linha:** 984  
**Impacto:** `targets: ["Leandro", "Caroline"]` armazena nomes hardcoded. Se um usuário mudar de nome (ou o sistema escalar), todos os registros históricos ficam inconsistentes. Em PostgreSQL, existe a opção de manter como `TEXT[]` (simples) ou normalizar em tabela de junção (correto).

```sql
-- OPÇÃO A (simples, recomendada para migração inicial)
targets TEXT[] NOT NULL
  CHECK (
    array_length(targets, 1) BETWEEN 1 AND 3
    AND targets <@ ARRAY['Leandro','Caroline','Adriana']
  ),

-- OPÇÃO B (normalizada, para futura escalabilidade)
-- Tabela de junção:
CREATE TABLE expense_targets (
  expense_id UUID REFERENCES expenses(id) ON DELETE CASCADE,
  user_name  TEXT NOT NULL CHECK (user_name IN ('Leandro','Caroline','Adriana')),
  PRIMARY KEY (expense_id, user_name)
);
```

---

#### M4 — CSP não cobre domínios Supabase

**Arquivo:** `index.html`  
**Linha:** 6  
**Impacto:** O `Content-Security-Policy` atual permite apenas domínios Firebase. Após migração, o Supabase usa `*.supabase.co` e `wss://*.supabase.co` para realtime. Sem atualizar a CSP, as requests serão bloqueadas pelo browser.

```html
<!-- PROBLEMA — CSP atual só permite Firebase -->
<meta http-equiv="Content-Security-Policy" content="
  connect-src 'self' https://*.googleapis.com https://*.firebaseio.com
  wss://*.firebaseio.com https://*.firestore.googleapis.com;
">
```

```html
<!-- CORRIGIDO — adicionar domínios Supabase -->
<meta http-equiv="Content-Security-Policy" content="
  default-src 'self';
  script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net;
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob: https://*.supabase.co;
  connect-src 'self'
    https://*.supabase.co
    wss://*.supabase.co;
">
```

---

### BAIXO

---

#### B1 — Busca textual sem suporte a índice

**Arquivo:** `index.html`  
**Linha:** 689–690  
**Impacto:** A busca por texto (`desc` e `notes`) é feita com `String.includes()` em memória. Em PostgreSQL com `pg_trgm` ou `to_tsvector`, a busca pode usar índice GIN e suportar busca fuzzy.

```javascript
// ATUAL — busca client-side
if (search && !e.desc?.toLowerCase().includes(search) && !e.notes?.toLowerCase().includes(search)) return false;
```

```sql
-- FUTURO — busca server-side com pg_trgm
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_expenses_desc_trgm ON expenses USING gin (desc gin_trgm_ops);

-- Query:
.ilike('desc', `%${search}%`)
-- ou com full-text:
.textSearch('desc', search, { type: 'websearch' })
```

---

#### B2 — `replicarMes` verifica duplicata client-side (race condition)

**Arquivo:** `index.html`  
**Linhas:** 1048–1049  
**Impacto:** A verificação "já existe réplica" é feita em `allExpenses` (memória local). Se dois usuários replicarem ao mesmo tempo, ambos passarão pela verificação e criarão duplicatas. Em PostgreSQL, um `UNIQUE CONSTRAINT` garante atomicidade.

```javascript
// PROBLEMA — verificação não-atômica
const jaExiste = allExpenses.some(x => x.desc === e.desc && x.dueDate === novaDue && x.createdBy === currentUser);
if (jaExiste) { showToast('Já existe...'); return; }
await db.collection('expenses').add({...}); // window para race condition
```

```sql
-- CORRIGIDO — constraint única no banco
CREATE UNIQUE INDEX idx_expenses_no_duplicate_recorrente
  ON expenses (created_by, desc, due_date)
  WHERE recorrente = true;
-- O banco rejeita inserção duplicada com erro UNIQUE VIOLATION
```

---

#### B3 — Arquivo monolítico (1.245 linhas em um único HTML)

**Arquivo:** `index.html`  
**Impacto:** HTML, CSS (253 linhas) e JS (700+ linhas) em um único arquivo. Sem separação de concerns, testes unitários são inviáveis. Refatoração futura é arriscada.

> **Recomendação:** Não refatorar agora — é um projeto doméstico funcional. Se escalar, migrar para Vite + módulos JS separados. Fora do escopo desta migração.

---

## 4. Schema SQL Completo para Supabase

```sql
-- ============================================================
-- SCHEMA: expenses
-- Sistema Gestão de Casa — Supabase Migration
-- ============================================================

-- Tipo ENUM para categorias
CREATE TYPE categoria_enum AS ENUM (
  'Moradia',
  'Alimentação',
  'Serviços',
  'Transporte',
  'Saúde',
  'Lazer',
  'Outros'
);

-- Tabela principal
CREATE TABLE IF NOT EXISTS expenses (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  date         DATE        NOT NULL,
  due_date     DATE        NOT NULL,
  value        NUMERIC(10,2) NOT NULL
               CHECK (value > 0 AND value <= 1000000),
  desc         TEXT        NOT NULL
               CHECK (char_length(desc) >= 1 AND char_length(desc) <= 500),
  categoria    categoria_enum NOT NULL DEFAULT 'Outros',
  paid         BOOLEAN     NOT NULL DEFAULT FALSE,
  split        BOOLEAN     NOT NULL DEFAULT FALSE,
  targets      TEXT[]      NOT NULL
               CHECK (
                 array_length(targets, 1) BETWEEN 1 AND 3
                 AND targets <@ ARRAY['Leandro','Caroline','Adriana']::TEXT[]
               ),
  created_by   TEXT        NOT NULL
               CHECK (created_by IN ('Leandro','Caroline','Adriana')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  receipt      TEXT,        -- base64 ou NULL (curto prazo); migrar para receipt_url depois
  recorrente   BOOLEAN     NOT NULL DEFAULT FALSE,
  notes        TEXT        NOT NULL DEFAULT ''
);

-- Constraint única para evitar duplicatas de recorrência (substitui verificação client-side)
CREATE UNIQUE INDEX idx_expenses_no_duplicate_recorrente
  ON expenses (created_by, desc, due_date)
  WHERE recorrente = true;

-- ============================================================
-- ÍNDICES
-- ============================================================

-- Consulta principal — ordenação por data
CREATE INDEX idx_expenses_date
  ON expenses (date DESC);

-- Filtro por mês de vencimento (filtro mais usado)
CREATE INDEX idx_expenses_due_date
  ON expenses (due_date);

-- "Próximos vencimentos" — paid=false AND due_date range
-- Índice parcial: só indexa registros não pagos (menor tamanho, mais rápido)
CREATE INDEX idx_expenses_due_open
  ON expenses (due_date)
  WHERE paid = false;

-- Filtro por criador
CREATE INDEX idx_expenses_created_by
  ON expenses (created_by);

-- Filtro por categoria
CREATE INDEX idx_expenses_categoria
  ON expenses (categoria);

-- Filtro por status
CREATE INDEX idx_expenses_paid
  ON expenses (paid);

-- ============================================================
-- TRIGGER: atualizar updated_at automaticamente
-- ============================================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses FORCE ROW LEVEL SECURITY;

-- Opção A (curto prazo): leitura aberta com anon key (equivalente ao allow read: if true)
-- Usar enquanto auth não for migrada para Supabase Auth
CREATE POLICY "leitura_aberta"
  ON expenses FOR SELECT
  TO anon, authenticated
  USING (true);

-- Escrita apenas para autenticados (via Supabase Auth, migração futura)
-- Enquanto usa auth client-side, manter anon com restrições via Supabase API key
CREATE POLICY "escrita_autenticada"
  ON expenses FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "update_proprio_criador"
  ON expenses FOR UPDATE
  TO authenticated
  USING (created_by = (SELECT (auth.jwt() ->> 'name')))
  WITH CHECK (created_by = (SELECT (auth.jwt() ->> 'name')));

CREATE POLICY "delete_proprio_criador"
  ON expenses FOR DELETE
  TO authenticated
  USING (created_by = (SELECT (auth.jwt() ->> 'name')));

-- ============================================================
-- REALTIME (habilitar na tabela)
-- ============================================================
-- No Supabase Dashboard: Database → Replication → Supabase Realtime → expenses ✓
-- Ou via SQL:
ALTER PUBLICATION supabase_realtime ADD TABLE expenses;
```

---

## 5. Substituição do SDK: Firebase → Supabase

### Inicialização

```html
<!-- REMOVER -->
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>

<!-- ADICIONAR -->
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>
```

```javascript
// REMOVER
const firebaseConfig = { apiKey: "...", ... };
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// ADICIONAR
const SUPABASE_URL  = 'https://SEU_PROJECT_ID.supabase.co';
const SUPABASE_ANON = 'sua_anon_key_publica';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);
```

### Mapeamento de operações

```javascript
// ── SUBSCRIBE (realtime) ──────────────────────────────────────────────────────
// ANTES (Firebase)
unsubscribeSnapshot = db.collection('expenses')
  .orderBy('date', 'desc')
  .onSnapshot(snap => { allExpenses = snap.docs.map(d => ({id:d.id,...d.data()})); renderAll(); });

// DEPOIS (Supabase)
async function subscribeExpenses() {
  const { data } = await supabase
    .from('expenses')
    .select('*')
    .order('date', { ascending: false });
  allExpenses = data ?? [];
  renderAll();

  supabase.channel('expenses')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' },
      () => subscribeExpenses()) // recarregar ao detectar mudança
    .subscribe();
}

// ── INSERT ────────────────────────────────────────────────────────────────────
// ANTES
await db.collection('expenses').add(data);

// DEPOIS
const { error } = await supabase.from('expenses').insert({
  date:        data.date,
  due_date:    data.dueDate,
  value:       data.value,
  desc:        data.desc,
  categoria:   data.categoria,
  paid:        data.paid === 'paid',   // string → boolean
  split:       data.split,
  targets:     data.targets,
  created_by:  data.createdBy,
  receipt:     data.receipt,
  recorrente:  data.recorrente,
  notes:       data.notes,
});

// ── UPDATE ────────────────────────────────────────────────────────────────────
// ANTES
await db.collection('expenses').doc(id).update(data);

// DEPOIS
const { error } = await supabase
  .from('expenses')
  .update({ ...data, updated_at: new Date().toISOString() })
  .eq('id', id);

// ── TOGGLE PAID ───────────────────────────────────────────────────────────────
// ANTES
await db.collection('expenses').doc(id).update({ paid: novoPaid, updatedAt: ts });

// DEPOIS
const { error } = await supabase
  .from('expenses')
  .update({ paid: !e.paid })  // boolean toggle
  .eq('id', id);

// ── MARCAR TUDO PAGO (N+1 → 1 query) ─────────────────────────────────────────
// ANTES (N requests)
await Promise.all(abertos.map(e => db.collection('expenses').doc(e.id).update({ paid:'paid', updatedAt:ts })));

// DEPOIS (1 request)
const ids = abertos.map(e => e.id);
const { error } = await supabase
  .from('expenses')
  .update({ paid: true })
  .in('id', ids);

// ── DELETE ────────────────────────────────────────────────────────────────────
// ANTES
await db.collection('expenses').doc(id).delete();

// DEPOIS
const { error } = await supabase.from('expenses').delete().eq('id', id);
```

---

## 6. Migração de Dados Existentes

### Passo 1 — Exportar dados do Firestore

```javascript
// Rodar no console do browser após login (ou via firebase-admin no Node)
async function exportFirestore() {
  const snap = await firebase.firestore().collection('expenses').get();
  const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  
  // Converter timestamps para ISO string
  const clean = data.map(e => ({
    ...e,
    createdAt: e.createdAt?.toDate?.()?.toISOString() ?? null,
    updatedAt: e.updatedAt?.toDate?.()?.toISOString() ?? null,
  }));
  
  const blob = new Blob([JSON.stringify(clean, null, 2)], {type:'application/json'});
  const a = document.createElement('a'); 
  a.href = URL.createObjectURL(blob); 
  a.download = 'expenses-backup.json'; 
  a.click();
}
exportFirestore();
```

### Passo 2 — Transformar e importar no Supabase

```javascript
// Script Node.js para import
import { createClient } from '@supabase/supabase-js';
import data from './expenses-backup.json' assert { type: 'json' };

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY); // service key para bypass RLS

const rows = data.map(e => ({
  // id: e.id,  // opcional: manter IDs do Firestore (string) ou deixar UUID gerado
  date:       e.date,
  due_date:   e.dueDate || calcDueDate(e.date),
  value:      e.value,
  desc:       e.desc,
  categoria:  e.categoria || 'Outros',
  paid:       e.paid === 'paid',         // "paid" → true, "open" → false
  split:      e.split ?? false,
  targets:    Array.isArray(e.targets) ? e.targets : [e.targets],
  created_by: e.createdBy,
  created_at: e.createdAt,
  updated_at: e.updatedAt,
  receipt:    e.receipt || null,
  recorrente: e.recorrente ?? false,
  notes:      e.notes || '',
}));

// Inserir em lotes de 100
for (let i = 0; i < rows.length; i += 100) {
  const { error } = await supabase.from('expenses').insert(rows.slice(i, i + 100));
  if (error) console.error('Erro no lote', i, error);
  else console.log(`Importados ${Math.min(i + 100, rows.length)}/${rows.length}`);
}
```

---

## 7. Autenticação (Supabase Auth — Fase Futura)

> **Curto prazo:** manter SHA-256 client-side. O Supabase não precisa saber quem está logado enquanto as operações usarem a `anon key`.

### Quando migrar para Supabase Auth:

```javascript
// 1. Criar usuários no Supabase Dashboard:
//    Authentication → Users → Invite user
//    leandro@casa.local  / senha definida pelo morador
//    caroline@casa.local / senha definida pela moradora
//    adriana@casa.local  / senha definida pela moradora
//    guest@casa.local    / senha compartilhada (somente leitura via RLS)

// 2. Mapeamento nome → email
const USER_EMAILS = {
  Leandro:  'leandro@casa.local',
  Caroline: 'caroline@casa.local',
  Adriana:  'adriana@casa.local',
  Guest:    'guest@casa.local',
};

// 3. Login via Supabase Auth
async function doLogin() {
  const email = USER_EMAILS[selectedLoginUser];
  const pwd   = document.getElementById('login-password').value;
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: pwd });
  if (error) { showErr(loginError, 'Senha incorreta.'); return; }
  currentUser = selectedLoginUser;
  isReadonly  = selectedLoginUser === 'Guest';
  // brute-force: Supabase Auth aplica rate-limit server-side automaticamente
}

// 4. Logout
async function logout() {
  await supabase.auth.signOut();
  // ...resetar estado
}
```

---

## 8. Storage para Comprovantes (Fase Futura)

```javascript
// 1. Criar bucket "receipts" no Supabase Dashboard (público ou privado)

// 2. Upload ao salvar gasto
async function saveReceipt(expenseId) {
  if (!pendingReceiptBlob) return null;
  const path = `${currentUser}/${expenseId}.jpg`;
  const { error } = await supabase.storage.from('receipts').upload(path, pendingReceiptBlob, {
    contentType: 'image/jpeg',
    upsert: true,
  });
  if (error) throw error;
  return supabase.storage.from('receipts').getPublicUrl(path).data.publicUrl;
}

// 3. No schema: renomear receipt → receipt_url TEXT
//    ALTER TABLE expenses RENAME COLUMN receipt TO receipt_url;

// 4. Migration de dados existentes
//    Para cada linha com receipt base64 → converter para blob → upload → salvar URL
```

---

## 9. Lista Priorizada de Ações

### Crítico (bloqueia migração)

- [ ] **C1** — Substituir `onSnapshot` com carga completa por consulta filtrada por janela de datas
- [ ] **C2** — Mover filtros de mês/pessoa/status/categoria para server-side (Supabase query)
- [ ] **C3** — Implementar RLS: leitura requer sessão autenticada
- [ ] **C4** — Planejar migração de senhas hardcoded para Supabase Auth

### Alto (executar logo após migração base)

- [ ] **A1** — Substituir N+1 updates em `marcarTudoPago` por query única com `.in('id', ids)`
- [ ] **A2** — Avaliar cronograma para mover imagens base64 para Supabase Storage
- [ ] **A3** — Criar todos os índices listados na seção 4 (schema.sql)
- [ ] **A4** — Converter campo `paid` de string para booleano

### Médio (melhorias pós-migração)

- [ ] **M1** — Adicionar `NOT NULL` em `due_date` e remover os 9 fallbacks `calcDueDate` espalhados
- [ ] **M2** — Adicionar tipo ENUM `categoria_enum` no schema
- [ ] **M3** — Decidir entre `TEXT[]` ou junction table para `targets`
- [ ] **M4** — Atualizar CSP para domínios Supabase

### Baixo (quando conveniente)

- [ ] **B1** — Adicionar `pg_trgm` e mover busca textual para server-side
- [ ] **B2** — Substituir verificação client-side de duplicata por `UNIQUE INDEX` no banco
- [ ] **B3** — Avaliar separação do HTML monolítico em módulos (escopo futuro)

---

## 10. Ordem de Execução Recomendada

```
Fase 1 — Setup Supabase (1–2h)
  ✓ Criar projeto no Supabase
  ✓ Executar schema.sql (seção 4)
  ✓ Criar índices
  ✓ Configurar RLS (política anon + authenticated)
  ✓ Habilitar Realtime na tabela expenses

Fase 2 — Migração de dados (1h)
  ✓ Exportar Firestore → JSON
  ✓ Rodar script de import (seção 6)
  ✓ Validar contagem e integridade

Fase 3 — Substituir SDK no index.html (2–4h)
  ✓ Remover Firebase SDK, adicionar Supabase JS
  ✓ Trocar inicialização (firebaseConfig → supabase.createClient)
  ✓ Mapear todas as operações CRUD (seção 5)
  ✓ Converter paid: "open"/"paid" → false/true no JS
  ✓ Atualizar CSP (M4)
  ✓ Testar em ambiente local

Fase 4 — Validação (1h)
  ✓ Login/logout funcionando
  ✓ Criar, editar, excluir gasto
  ✓ Marcar como pago (individual e em lote)
  ✓ Replicar recorrente
  ✓ Exportar CSV
  ✓ Filtros e busca
  ✓ Realtime (abrir em duas abas)

Fase 5 — Futuro (sem prazo)
  ○ Migrar auth para Supabase Auth
  ○ Migrar imagens para Supabase Storage
  ○ Busca full-text com pg_trgm
```

---

*Gerado por Claude Code com skills `fullstack-developer` + `supabase-postgres-best-practices`.*
