# 🛒 Sistema de Mercadinho - Gestão de Pedidos e Entregas

## 📋 Visão Geral

Sistema completo de gestão para mercadinho com:
- ✅ Cadastro e login seguro com JWT
- ✅ Sistema de produtos (cadastro, listagem, estoque)
- ✅ Sistema de pedidos (clientes fazem pedidos)
- ✅ Sistema de entregas (funcionários gerenciam entregas)
- ✅ Roles de usuário (cliente, funcionário, admin)
- ✅ Funcionários podem ver todos os pedidos
- ✅ Criptografia de dados sensíveis
- ✅ Refresh tokens para sessão persistente

## 🎯 Funcionalidades

### Para Clientes:
1. **Cadastro e Login** - Criar conta e fazer login
2. **Ver Produtos** - Visualizar produtos disponíveis
3. **Carrinho de Compras** - Adicionar produtos ao carrinho
4. **Fazer Pedidos** - Finalizar pedido com endereço de entrega
5. **Meus Pedidos** - Ver histórico de pedidos
6. **Ver Detalhes** - Ver detalhes de cada pedido

### Para Funcionários/Admin:
1. **Ver Todos os Pedidos** - Visualizar todos os pedidos do sistema
2. **Atualizar Status** - Mudar status dos pedidos (pendente, confirmado, preparando, saiu_entrega, entregue, cancelado)
3. **Gerenciar Produtos** - Adicionar, editar e desativar produtos
4. **Gerenciar Entregas** - Ver e atualizar status das entregas
5. **Atribuir Entregador** - Atribuir entregador às entregas
6. **Estatísticas** - Ver estatísticas do sistema

## 📊 Estrutura do Banco de Dados

### Tabelas:
- **usuarios** - Usuários do sistema (clientes, funcionários, admin)
- **produtos** - Produtos do mercadinho
- **pedidos** - Pedidos realizados
- **itens_pedido** - Itens de cada pedido
- **entregas** - Entregas associadas aos pedidos
- **refresh_tokens** - Tokens de renovação
- **token_blacklist** - Tokens invalidados

## 🔐 Roles de Usuário

- **cliente** - Pode fazer pedidos e ver seus próprios pedidos
- **funcionario** - Pode ver todos os pedidos, gerenciar produtos e entregas
- **admin** - Acesso completo ao sistema

## 🚀 Como Usar

### 1. Iniciar o Servidor:
```bash
npm start
```

### 2. Acessar o Sistema:
```
http://localhost:3000
```

### 3. Cadastrar Usuários:

#### Cliente:
- Preencha nome, email, senha
- Telefone e endereço são opcionais
- Role será automaticamente "cliente"

#### Funcionário:
- Para criar funcionário, edite o campo `role` no código ou banco de dados
- Ou use a API diretamente com `role: "funcionario"`

### 4. Cadastrar Produtos (Funcionário):
- Faça login como funcionário
- Vá em "Gerenciar Produtos"
- Adicione produtos com nome, preço, estoque, categoria

### 5. Fazer Pedido (Cliente):
- Faça login como cliente
- Veja os produtos disponíveis
- Adicione produtos ao carrinho
- Finalize o pedido com endereço de entrega

### 6. Gerenciar Pedidos (Funcionário):
- Faça login como funcionário
- Vá em "Todos os Pedidos"
- Veja todos os pedidos
- Atualize o status dos pedidos

## 🔄 Status dos Pedidos

- **pendente** - Pedido criado, aguardando confirmação
- **confirmado** - Pedido confirmado pelo funcionário
- **preparando** - Pedido sendo preparado
- **saiu_entrega** - Pedido saiu para entrega
- **entregue** - Pedido entregue
- **cancelado** - Pedido cancelado

## 🚚 Status das Entregas

- **aguardando** - Aguardando para ser entregue
- **em_transito** - Em trânsito para o cliente
- **entregue** - Entrega realizada
- **cancelada** - Entrega cancelada

## 📡 Endpoints da API

### Autenticação:
- `POST /api/cadastrar` - Cadastrar usuário
- `POST /api/login` - Fazer login
- `POST /api/refresh` - Renovar token
- `POST /api/logout` - Fazer logout

### Produtos:
- `GET /api/produtos` - Listar produtos
- `GET /api/produtos/:id` - Obter produto por ID
- `POST /api/produtos` - Criar produto (funcionário/admin)
- `PUT /api/produtos/:id` - Atualizar produto (funcionário/admin)

### Pedidos:
- `POST /api/pedidos` - Criar pedido (cliente)
- `GET /api/pedidos` - Listar pedidos (clientes veem só os seus, funcionários veem todos)
- `GET /api/pedidos/:id` - Obter pedido por ID
- `PUT /api/pedidos/:id/status` - Atualizar status (funcionário/admin)

### Entregas:
- `GET /api/entregas` - Listar entregas
- `PUT /api/entregas/:id/entregador` - Atribuir entregador (funcionário/admin)
- `PUT /api/entregas/:id/status` - Atualizar status

### Relatórios:
- `GET /api/usuarios` - Listar usuários (funcionário/admin)
- `GET /api/estatisticas` - Estatísticas gerais (funcionário/admin)

## 🎨 Interface

O sistema possui uma interface moderna e responsiva com:
- Cards de produtos
- Carrinho de compas
- Lista de pedidos
- Gerenciamento de produtos
- Gerenciamento de entregas
- Navegação por abas

## 🔒 Segurança

- ✅ Senhas criptografadas com bcrypt
- ✅ JWT tokens para autenticação
- ✅ Refresh tokens para sessão persistente
- ✅ Blacklist de tokens para logout seguro
- ✅ Roles para controle de acesso
- ✅ Dados sensíveis criptografados
- ✅ Validação de permissões em todas as rotas

## 📝 Próximos Passos (Opcional)

- Adicionar upload de imagens para produtos
- Adicionar relatórios mais detalhados
- Adicionar notificações por email/SMS
- Adicionar sistema de avaliações
- Adicionar cupons de desconto
- Adicionar pagamento online
- Adicionar rastreamento de entrega em tempo real

## 🐛 Solução de Problemas

### Erro ao criar pedido:
- Verifique se há produtos no carrinho
- Verifique se o endereço de entrega foi preenchido
- Verifique se há estoque suficiente

### Erro ao ver pedidos:
- Verifique se está logado
- Verifique se tem permissão (funcionário para ver todos)

### Erro ao gerenciar produtos:
- Verifique se está logado como funcionário ou admin
- Verifique se os campos obrigatórios foram preenchidos

## 📞 Suporte

Para dúvidas ou problemas, verifique:
1. Se o servidor está rodando
2. Se o banco de dados foi criado
3. Se as variáveis de ambiente estão configuradas
4. Se o usuário tem as permissões necessárias

---

✨ Sistema desenvolvido com Node.js, Express, SQLite, JWT e muito ❤️

