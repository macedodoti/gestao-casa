# Setup — Gestão de Casa

## Rodando localmente

Não há build nem dependências para instalar. O app é um único arquivo estático.

```bash
# Basta abrir o arquivo diretamente no navegador
open index.html          # macOS
start index.html         # Windows

# Ou servir com qualquer servidor estático simples (recomendado para evitar
# bloqueios de CORS/CSP em alguns navegadores):
npx serve .
# ou
python -m http.server 8080
```

## Configurando o Supabase

O projeto usa um arquivo `config.js` (não versionado — está no `.gitignore`) para as credenciais do Supabase e os usuários. Para rodar localmente:

1. Copie o template: `cp config.example.js config.js` (Windows: `copy config.example.js config.js`).
2. Crie um projeto em [supabase.com/dashboard](https://supabase.com/dashboard).
3. No SQL Editor, rode o schema completo (tabela `expenses`, tipos, índices, RLS) descrito em [SUPABASE_MIGRATION_PLAN.md, seção 4](../SUPABASE_MIGRATION_PLAN.md#4-schema-sql-completo-para-supabase).
4. Em Database → Replication, habilite Realtime para a tabela `expenses` (ou rode `ALTER PUBLICATION supabase_realtime ADD TABLE expenses;`).
5. Copie a `Project URL` e a `anon public key` (Settings → API) e preencha `SUPABASE_URL`/`SUPABASE_ANON` em `config.js`.

`index.html` carrega `config.js` via `<script>` antes do script principal. Isso é aceitável para uma `anon key` (ela é pública por design, feita para rodar no navegador); a proteção real dos dados deve vir das políticas de RLS no Postgres, não de esconder essa chave — mas mesmo assim ela não deve ir para um repositório público, daí o `config.js` ficar fora do controle de versão.

## Usuários e senhas

Os 4 usuários (Leandro, Caroline, Adriana, Guest) são definidos no objeto `USERS` dentro de `config.js`, com a senha salva como hash SHA-256.

Para trocar a senha de um usuário, gere o hash da nova senha e substitua o valor `pwHash` correspondente:

**PowerShell:**
```powershell
$b = [Text.Encoding]::UTF8.GetBytes('NovaSenha')
([Security.Cryptography.SHA256]::Create().ComputeHash($b) | ForEach-Object { $_.ToString('x2') }) -join ''
```

**Linux/macOS:**
```bash
echo -n 'NovaSenha' | sha256sum
```

> As senhas reais não estão documentadas aqui por segurança — consulte quem administra o sistema.

## Migrations

Não há sistema de migration (Prisma Migrate, Flyway etc.) — o schema é aplicado manualmente via SQL Editor do Supabase, seguindo o script único em [SUPABASE_MIGRATION_PLAN.md](../SUPABASE_MIGRATION_PLAN.md). Qualquer alteração futura de schema deve ser adicionada como um novo bloco SQL documentado (ver [DECISIONS.md](DECISIONS.md) para o histórico de por que não há uma ferramenta de migration formal — não há necessidade com uma única tabela).

## Deploy

```bash
git push origin main
```

- **GitHub Pages:** Settings → Pages → escolher branch/pasta. Sem passo de build.
- **Netlify:** arrastar a pasta do projeto para [app.netlify.com/drop](https://app.netlify.com/drop), ou conectar o repositório para deploy automático a cada push.

Não há CI/CD configurado — o deploy é direto do conteúdo do repositório.
