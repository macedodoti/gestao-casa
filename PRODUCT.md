# Product

## Register

product

## Users

Três moradores fixos (Leandro, Caroline, Adriana) que dividem despesas domésticas, mais um perfil convidado (Guest, somente leitura). Usam o app pelo celular ou navegador, no dia a dia, pra lançar gastos rapidamente e, ocasionalmente, pra revisar o mês inteiro e entender pra onde o dinheiro está indo. Não são especialistas em finanças — são pessoas comuns tentando manter controle de contas compartilhadas sem planilha.

## Product Purpose

Controle de gastos compartilhados de uma casa: registrar quem gastou o quê, dividir entre moradores, saber o que está pago e o que vence, e (mais recentemente) enxergar a composição e a tendência dos gastos para tomar decisões de corte — não é uma ferramenta de contabilidade profissional, é um painel doméstico que precisa ser rápido de usar e fácil de entender de relance.

## Brand Personality

Moderno, dinâmico, leve. Deve parecer uma ferramenta financeira atual (tipo apps de banco/investimento — Nubank, XP, Trade Republic), não uma planilha exportada nem um dashboard corporativo genérico. Números grandes e legíveis, dark mode nativo (já é a base do app), gradientes sutis e sensação de "vivo" (dados que respondem, não uma imagem estática) — sem exagerar a ponto de virar decoração vazia.

## Anti-references

- Gráficos com paleta padrão de biblioteca (azul/vermelho/verde chapados do Chart.js) que destoam do tema escuro do resto do app.
- Visual "planilha colada num app" — eixos, legendas e grades que parecem Excel/Google Sheets em vez de uma interface financeira desenhada.
- Dashboards SaaS corporativos genéricos e frios, sem nenhuma identidade.
- Qualquer coisa que pareça "gráfico automático" sem cuidado — o padrão que este app está tentando deixar de ser.

## Design Principles

1. **Números primeiro.** Cada visualização deve deixar óbvio, de relance, qual é o dado mais importante (maior categoria, mês de pico, quem gasta mais) — não só "mostrar dados", mas guiar o olhar.
2. **Consistência com o tema escuro existente.** As cores dos gráficos devem derivar da paleta já usada no app (variáveis CSS de `:root`: `--accent`, `--leandro`, `--caroline`, `--adriana` etc.), não introduzir uma paleta nova e desconectada.
3. **Vivo, não estático.** Transições e microinterações (hover, entrada dos dados) fazem o painel parecer responsivo e atual — mas sempre com fallback pra quem prefere menos movimento.
4. **Sem enfeite sem função.** Efeitos visuais (glow, gradiente, blur) só entram se ajudarem a entender o dado mais rápido — nunca só por estética.
5. **Simplicidade continua vencendo.** É um app doméstico de 3 usuários fixos — qualquer melhoria visual não pode custar complexidade de manutenção (continua um único `index.html`, sem build, sem framework).

## Accessibility & Inclusion

Sem requisito formal de WCAG declarado pelo usuário. Manter o padrão já usado no app: contraste de texto legível sobre o fundo escuro (`--text`/`--text2` já calibrados), e qualquer animação nova precisa respeitar `prefers-reduced-motion` (ver `.claude/skills/impeccable` — regra geral do skill, não negociável).
