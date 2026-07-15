// ── CONFIGURAÇÃO DE EXEMPLO ──────────────────────────────────────────────────
// Copie este arquivo para "config.js" e preencha com os valores do seu projeto.
// config.js é ignorado pelo git — nunca commite credenciais reais.

// Painel do Supabase → Project Settings → API
const SUPABASE_URL  = 'https://SEU-PROJETO.supabase.co';
const SUPABASE_ANON = 'SUA_CHAVE_ANON_PUBLICA';

// Senhas armazenadas como SHA-256 (nunca em texto puro). Para gerar um hash:
//   PowerShell:
//   $b = [Text.Encoding]::UTF8.GetBytes('SuaSenha'); ([Security.Cryptography.SHA256]::Create().ComputeHash($b) | %{ $_.ToString('x2') }) -join ''
//
//   Node.js:
//   node -e "console.log(require('crypto').createHash('sha256').update('SuaSenha').digest('hex'))"
const USERS = {
  Leandro:  { pwHash: 'SUBSTITUA_PELO_HASH', badge: 'badge-leandro',  readonly: false },
  Caroline: { pwHash: 'SUBSTITUA_PELO_HASH', badge: 'badge-caroline', readonly: false },
  Adriana:  { pwHash: 'SUBSTITUA_PELO_HASH', badge: 'badge-adriana',  readonly: false },
  Guest:    { pwHash: 'SUBSTITUA_PELO_HASH', badge: 'badge-guest',    readonly: true  },
};
