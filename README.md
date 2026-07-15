# Gestão de Casa

Sistema web para controle de gastos compartilhados entre moradores. Front-end puro (HTML + CSS + JavaScript, arquivo único) com **Supabase (PostgreSQL)** como banco de dados em tempo real.

## Documentação

Toda a documentação detalhada está em [`/docs`](docs/):

| Arquivo | Conteúdo |
|---|---|
| [PRD.md](docs/PRD.md) | Problema, usuários, funcionalidades, regras de negócio |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Como o sistema funciona por dentro |
| [TECH_STACK.md](docs/TECH_STACK.md) | Tecnologias escolhidas e motivo |
| [DATA_MODEL.md](docs/DATA_MODEL.md) | Tabela `expenses`, campos, regras de dados |
| [API.md](docs/API.md) | Operações contra o Supabase (equivalente a endpoints) |
| [PROGRESS.md](docs/PROGRESS.md) | O que já foi feito, pendências, próximos passos |
| [HANDOFF.md](docs/HANDOFF.md) | Ponto de partida para quem assume o projeto |
| [DECISIONS.md](docs/DECISIONS.md) | Decisões técnicas e o porquê |
| [SETUP.md](docs/SETUP.md) | Rodar localmente, configurar Supabase, deploy |
| [ROADMAP.md](docs/ROADMAP.md) | MVP, versão 1, versão 2, melhorias futuras |

Auditoria técnica da migração Firebase → Supabase (já concluída): [SUPABASE_MIGRATION_PLAN.md](SUPABASE_MIGRATION_PLAN.md).

## Stack (resumo)

- **Front-end:** HTML + CSS + JavaScript (sem frameworks, sem build)
- **Banco:** Supabase / PostgreSQL
- **Autenticação:** hash SHA-256 client-side (migração para Supabase Auth planejada — ver [DECISIONS.md](docs/DECISIONS.md))
- **Hospedagem:** GitHub Pages, Netlify ou qualquer CDN estático

## Funcionalidades

- Login por usuário com proteção contra brute-force (5 tentativas / bloqueio de 15 min)
- Lançamento de gastos individuais ou divididos entre moradores
- Categorias e formas de pagamento (Cartão de Crédito, Débito, VR, Dinheiro)
- Vencimento por data de corte (dia 15) ou imediato, conforme a forma de pagamento
- Comprovante por foto (comprimido, salvo na própria linha do banco)
- Marcar gasto como pago / a pagar (individual ou em lote)
- Recorrência mensal
- Filtro por mês, pessoa, status, categoria e busca por texto
- Exportar lançamentos em CSV
- Resumo financeiro por morador
- Perfil visitante (somente leitura)

## Rodando localmente

Veja o passo a passo completo em [SETUP.md](docs/SETUP.md). Resumo:

```bash
cp config.example.js config.js   # preencha com suas credenciais Supabase
npx serve .
```

## Estrutura

```
.
├── index.html                     # Aplicação completa (HTML + CSS + JS)
├── config.example.js              # Template de configuração (Supabase URL/key, usuários)
├── config.js                      # Configuração local com credenciais reais (não versionado)
├── SUPABASE_MIGRATION_PLAN.md     # Auditoria da migração Firebase → Supabase
├── docs/                          # Documentação completa do produto e arquitetura
├── .gitignore
└── README.md
```

## Autor

Desenvolvido por **Leandro Macedo** — [LinkedIn](https://www.linkedin.com/in/leandro-macedo-dba/)
