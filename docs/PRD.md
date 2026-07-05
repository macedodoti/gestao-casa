# PRD — Gestão de Casa

## 1. Problema

Três moradores (Leandro, Caroline, Adriana) dividem despesas domésticas (moradia, alimentação, serviços etc.) e precisam de um jeito simples de:

- Registrar quem gastou o quê, quando e como (dinheiro, débito, VR, crédito).
- Saber o que está pago e o que ainda vence.
- Dividir um gasto entre 1 a 3 pessoas sem planilha manual.

Antes deste sistema, o controle era informal (mensagens, planilha) e gerava divergência sobre quem já pagou o quê.

## 2. Usuários

| Usuário | Papel | Permissão |
|---|---|---|
| Leandro | Morador | Leitura + escrita (cria/edita/exclui os próprios lançamentos) |
| Caroline | Moradora | Leitura + escrita |
| Adriana | Moradora | Leitura + escrita |
| Guest | Visitante | Somente leitura |

Não há hierarquia de admin — os 3 moradores têm o mesmo nível de permissão, cada um só edita/exclui o que criou.

## 3. Objetivo principal

Um painel único, acessível pelo celular ou navegador, onde qualquer morador lança um gasto em poucos toques e todos veem o mesmo estado em tempo real (via Supabase Realtime).

## 4. Concorrentes / referências

Não há benchmark direto — é um app doméstico sob medida, mais simples que Splitwise/GastosApp porque não precisa de conversão de moeda, múltiplos grupos, nem integrações bancárias.

## 5. Classificação do projeto

Uso pessoal/doméstico (não comercial, não SaaS). Sem monetização, sem múltiplos "workspaces" — uma instância serve uma casa.

---

## 6. Funcionalidades (MVP já em produção)

- Login por usuário com senha (hash SHA-256 client-side) + proteção brute-force (5 tentativas, bloqueio 15 min, persistido em `localStorage`).
- Lançar gasto: descrição, valor, data, categoria, forma de pagamento, notas, comprovante (foto).
- Dividir gasto entre 1–3 moradores (`targets`).
- Forma de pagamento: Cartão de Crédito, Débito, VR, Dinheiro.
- Regra de vencimento:
  - Cartão de Crédito: sempre pela data de corte (dia 15) — lançado até dia 15 vence dia 15 do mês seguinte; lançado após dia 15 vence dia 15 do mês seguinte a esse.
  - Débito/VR/Dinheiro: usuário escolhe entre "usar fechamento (dia 15)" ou "cobrar imediato" (vencimento = data do gasto).
- Marcar gasto como pago / a pagar (individual ou "Pagar Todos" em lote, restrito aos itens do usuário logado).
- Recorrência mensal: replicar um lançamento para o mês seguinte com um clique, com proteção contra duplicata.
- Categorias: Moradia, Alimentação, Serviços, Transporte, Saúde, Lazer, Outros.
- Filtros: mês, pessoa, status (pago/aberto), categoria, busca textual.
- Navegação por mês com botão "Hoje" para voltar ao mês atual.
- Painel "Próximos vencimentos" (30 dias).
- Resumo financeiro por morador.
- Exportar lançamentos em CSV ou PDF (relatório em cartões por lançamento, com resumo do mês e "quem deve a quem" no topo — pensado para ser lido sozinho, sem abrir o app).
- Perfil "Guest": mesma interface, sem botões de criar/editar/excluir/pagar.
- Comprovante de pagamento anexado como foto (comprimida, hoje salva como base64 na própria linha).
- **Quem deve a quem:** resumo mensal que calcula, para os gastos divididos, quanto cada morador deve a quem pagou de fato — com detalhamento por lançamento pra qualquer um poder conferir a conta (ver [DATA_MODEL.md, seção 4](DATA_MODEL.md#4-regra-de-negócio-cálculo-de-quem-deve-a-quem)).
- **Confirmação de "quem pagou de fato":** ao lançar um gasto, é possível apontar que outra pessoa pagou (ex: comprou no cartão dela). O lançamento fica pendente até essa pessoa confirmar ou rejeitar em "🔔 Pendências" — enquanto pendente, não entra na conta de dívidas (ver [DATA_MODEL.md, seção 5](DATA_MODEL.md#5-regra-de-negócio-confirmação-de-quem-pagou-paid_by)).
- **Tela "📊 Análise" (KPIs):** tela dedicada (alterna com a tabela, não é modal), com 3 indicadores visuais para dar visão de gestor sobre o mês: gasto por categoria (donut com % e valor), tendência dos últimos 6 meses (com variação vs mês anterior), e ranking por pessoa × categoria (para identificar quem gasta mais em quê e onde cortar). Visível também para o Guest — é só leitura. Ver [ARCHITECTURE.md, seção "Tela de Análise"](ARCHITECTURE.md) para detalhes técnicos.

## 7. Funcionalidades fora do MVP (backlog — ver [ROADMAP.md](ROADMAP.md))

- Autenticação via Supabase Auth (sessão real, RLS por usuário).
- Comprovantes em Supabase Storage (hoje é base64 na tabela).
- Paginação/filtro 100% server-side (hoje carrega uma janela e filtra client-side).
- Qualquer recurso de IA — decidido explicitamente **fora de escopo** por ora (app doméstico simples, IA seria complexidade desnecessária).

## 8. Regras de negócio centrais

1. Um gasto pertence sempre a um `created_by` (quem lançou) — só esse usuário edita/exclui.
2. `targets` define quem participa do rateio (1 a 3 dos moradores reais; Guest nunca é target).
3. Vencimento (`due_date`) é sempre calculado/definido no momento da criação — nunca recalculado silenciosamente depois (ver [DATA_MODEL.md](DATA_MODEL.md) sobre o histórico de bug de fallback).
4. `recorrente = true` bloqueia duplicata pela combinação (`created_by`, `desc`, `due_date`).
5. Guest nunca escreve — apenas lê.
6. Quem pagou de fato (`paid_by`) é quem deve ser reembolsado pelo rateio — por padrão é quem lançou, mas pode ser apontado como outra pessoa, sujeito à confirmação dela.
7. Dívida entre moradores é sempre relativa ao mês em exibição, independe de a fatura externa já ter sido paga (`paid`), e nunca conta um gasto com confirmação de pagador pendente.
