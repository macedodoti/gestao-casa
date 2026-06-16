# Gastos da Casa

Sistema web para controle de gastos compartilhados entre moradores. Front-end puro (HTML + CSS + JavaScript) com Firebase Firestore como banco de dados em tempo real.

---

## Stack

- **Front-end:** HTML + CSS + JavaScript (sem frameworks)
- **Banco:** Firebase Firestore (NoSQL, tempo real)
- **Autenticação:** Client-side com senhas em SHA-256
- **Hospedagem:** GitHub Pages, Netlify ou qualquer CDN estático

---

## Funcionalidades

- Login por usuário com proteção contra brute-force (5 tentativas / bloqueio de 5 min)
- Lançamento de gastos individuais ou divididos entre moradores
- Comprovante por foto (comprimido e salvo no Firestore)
- Marcar gasto como pago / a pagar
- Filtro por mês, pessoa, status e busca por texto
- Resumo financeiro por morador
- Perfil visitante (somente leitura)

---

## Configuração

### 1. Firebase

Crie um projeto no [Firebase Console](https://console.firebase.google.com) e ative o **Firestore**.

Edite o bloco `firebaseConfig` no topo do `<script>` em `index.html` com os dados do seu projeto.

### 2. Regras do Firestore

No Console Firebase → **Firestore → Regras**, publique as regras abaixo para proteger o banco:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /expenses/{docId} {
      allow read: if true;
      allow create: if request.resource.data.keys().hasAll(['desc','value','date','createdBy','targets','paid'])
                   && request.resource.data.desc is string
                   && request.resource.data.desc.size() <= 500
                   && request.resource.data.value is number
                   && request.resource.data.value > 0
                   && request.resource.data.value <= 1000000
                   && request.resource.data.createdBy in ['Leandro','Caroline','Adriana']
                   && request.resource.data.paid in ['open','paid']
                   && request.resource.data.targets is list
                   && request.resource.data.targets.size() >= 1
                   && request.resource.data.targets.size() <= 3;
      allow update: if resource.data.createdBy in ['Leandro','Caroline','Adriana']
                   && request.resource.data.createdBy == resource.data.createdBy;
      allow delete: if resource.data.createdBy in ['Leandro','Caroline','Adriana'];
    }
  }
}
```

### 3. Usuários e senhas

Os usuários estão definidos em `index.html` no objeto `USERS`. As senhas são armazenadas como **hashes SHA-256** — nunca em texto puro.

Para trocar a senha de um usuário, gere o hash da nova senha e substitua o valor `pwHash` correspondente:

**PowerShell:**
```powershell
$b = [Text.Encoding]::UTF8.GetBytes('NovaSenha')
([Security.Cryptography.SHA256]::Create().ComputeHash($b) | ForEach-Object { $_.ToString('x2') }) -join ''
```

**Linux / macOS:**
```bash
echo -n 'NovaSenha' | sha256sum
```

> Os usuários padrão são: `Leandro`, `Caroline`, `Adriana` (leitura/escrita) e `Guest` (somente leitura).
> As senhas iniciais **não estão listadas aqui** — consulte o responsável pelo sistema.

---

## Deploy

Basta hospedar o `index.html` em qualquer serviço estático:

- **GitHub Pages:** ative nas configurações do repositório (Settings → Pages)
- **Netlify:** arraste a pasta para [netlify.com/drop](https://app.netlify.com/drop)

Não é necessário build nem servidor.

---

## Segurança

| Proteção | Status |
|---|---|
| Senhas em hash SHA-256 (não texto puro) | ✅ |
| Brute-force: bloqueio após 5 tentativas | ✅ |
| Validação de dados vindos do Firestore (XSS) | ✅ |
| Regras de segurança no Firestore | ✅ (configurar manualmente) |
| Content Security Policy (CSP) | ✅ |

**Limitação inerente ao front-end puro:** o Firebase config (API key, project ID) fica visível no código cliente. Isso é normal e esperado para apps Firebase — a segurança real é garantida pelas **Firestore Security Rules**, que validam e restringem todas as operações no servidor.

---

## Estrutura

```
.
├── index.html    # Aplicação completa (HTML + CSS + JS)
├── .gitignore
└── README.md
```
