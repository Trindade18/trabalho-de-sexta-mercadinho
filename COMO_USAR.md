# 🚀 Como Colocar o Site Para Funcionar

## 📋 Pré-requisitos

- Node.js instalado (versão 14 ou superior)
- NPM instalado (vem com o Node.js)

## 🎯 Passo a Passo

### 1️⃣ Abrir o Terminal/PowerShell

Abra o PowerShell ou Terminal na pasta do projeto:
```
C:\Users\USER\PROJETO PESSOAL
```

### 2️⃣ Instalar as Dependências (se necessário)

Se ainda não instalou, execute:
```bash
npm install
```

### 3️⃣ Verificar o Arquivo .env

Certifique-se de que o arquivo `.env` existe em `meu-site/server/.env` com:
```
JWT_SECRET=p&3Q9@!Zb7s!H2#Yf9v$R0%j
DATA_KEY=chave_ultrasecreta_para_criptografar_dados_12345
```

### 4️⃣ Iniciar o Servidor

Execute o comando:
```bash
npm start
```

Ou diretamente:
```bash
node meu-site/server/server.js
```

### 5️⃣ Acessar o Site

Abra seu navegador e acesse:
```
http://localhost:3000
```

## ✅ Verificação

Quando o servidor iniciar corretamente, você verá:
```
🚀 Servidor rodando em http://localhost:3000
🔒 JWT e criptografia configurados!
🔄 Sistema de refresh tokens ativo!
🛡️  Blacklist de tokens configurada!
✨ Etapas 8, 9, 10 e 11 implementadas com sucesso!
```

## 🧪 Testar o Site

1. **Cadastrar um usuário:**
   - Preencha nome, email e senha
   - CPF é opcional (será criptografado)
   - Clique em "Cadastrar"

2. **Fazer Login:**
   - Use o email e senha cadastrados
   - Clique em "Entrar"
   - Você verá a área do usuário

3. **Testar Funcionalidades:**
   - Acessar Área Secreta
   - Ver Meus Dados
   - Atualizar CPF
   - Fazer Logout

## 🛠️ Solução de Problemas

### Erro: "JWT_SECRET não encontrado"
- Verifique se o arquivo `.env` existe em `meu-site/server/`
- Verifique se as variáveis estão corretas

### Erro: "Cannot find module"
- Execute `npm install` novamente
- Verifique se está na pasta correta

### Porta 3000 já em uso
- Feche outros programas usando a porta 3000
- Ou altere a porta no código: `const PORT = 3001;`

### Banco de dados não encontrado
- O banco será criado automaticamente na primeira execução
- Verifique se a pasta `meu-site/db/` existe

## 📝 Comandos Úteis

```bash
# Iniciar servidor
npm start

# Parar servidor
Ctrl + C (no terminal)

# Reinstalar dependências
npm install

# Ver versão do Node.js
node --version

# Ver versão do NPM
npm --version
```

## 🎉 Pronto!

Seu site está funcionando! Agora você pode:
- Cadastrar usuários
- Fazer login com JWT
- Acessar rotas protegidas
- Testar criptografia de dados
- Usar refresh tokens
- Fazer logout seguro

