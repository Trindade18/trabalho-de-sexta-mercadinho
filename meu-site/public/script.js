// --- VARIÁVEIS GLOBAIS ---
let userRole = null;
let carrinho = [];
let produtos = [];

// --- FUNÇÕES AUXILIARES PARA TOKENS ---
function getAccessToken() {
  return localStorage.getItem("accessToken");
}

function getRefreshToken() {
  return localStorage.getItem("refreshToken");
}

function setTokens(accessToken, refreshToken, expiresIn, role) {
  localStorage.setItem("accessToken", accessToken);
  if (refreshToken) {
    localStorage.setItem("refreshToken", refreshToken);
  }
  if (expiresIn) {
    const expiresAt = Date.now() + (expiresIn * 1000);
    localStorage.setItem("tokenExpiresAt", expiresAt.toString());
  }
  if (role) {
    userRole = role;
    localStorage.setItem("userRole", role);
  }
}

function clearTokens() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("tokenExpiresAt");
  localStorage.removeItem("userRole");
  userRole = null;
  carrinho = [];
  atualizarCarrinhoCount();
}

function isTokenExpiringSoon() {
  const expiresAt = localStorage.getItem("tokenExpiresAt");
  if (!expiresAt) return true;
  const timeUntilExpiry = parseInt(expiresAt) - Date.now();
  return timeUntilExpiry < 120000;
}

// --- RENOVAR TOKEN AUTOMATICAMENTE ---
async function renovarToken() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  try {
    const res = await fetch("/api/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken })
    });

    const data = await res.json();
    if (data.sucesso && data.accessToken) {
      setTokens(data.accessToken, null, data.expiresIn);
      return data.accessToken;
    } else {
      clearTokens();
      return null;
    }
  } catch (error) {
    console.error("Erro ao renovar token:", error);
    clearTokens();
    return null;
  }
}

// --- FUNÇÃO AUXILIAR PARA REQUISIÇÕES AUTENTICADAS ---
async function fazerRequisicaoAutenticada(url, options = {}) {
  let accessToken = getAccessToken();
  
  if (!accessToken) {
    alert("Você precisa estar logado!");
    mostrarAreaNaoLogada();
    return null;
  }

  if (isTokenExpiringSoon()) {
    accessToken = await renovarToken();
    if (!accessToken) {
      alert("Sessão expirada! Por favor, faça login novamente.");
      mostrarAreaNaoLogada();
      return null;
    }
  }

  const headers = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${accessToken}`,
    ...options.headers
  };

  try {
    const res = await fetch(url, { ...options, headers });
    const data = await res.json();

    if (res.status === 403 && data.code === "TOKEN_EXPIRED") {
      const newToken = await renovarToken();
      if (newToken) {
        headers.Authorization = `Bearer ${newToken}`;
        const retryRes = await fetch(url, { ...options, headers });
        const retryData = await retryRes.json();
        return retryData;
      } else {
        alert("Sessão expirada! Por favor, faça login novamente.");
        mostrarAreaNaoLogada();
        return null;
      }
    }

    if (res.status === 403 || res.status === 401) {
      if (data.erro && !data.code) {
        mostrarMensagem(data.erro, "red");
      }
      if (res.status === 401) {
        clearTokens();
        mostrarAreaNaoLogada();
      }
      return null;
    }

    return data;
  } catch (error) {
    console.error("Erro na requisição:", error);
    return null;
  }
}

// --- FUNÇÕES DE MENSAGENS ---
function mostrarMensagem(texto, cor = "green") {
  const msg = document.getElementById("mensagem");
  msg.textContent = texto;
  msg.style.color = cor;
  setTimeout(() => {
    msg.textContent = "";
  }, 5000);
}

// --- CADASTRO ---
async function cadastrar() {
  const nome = document.getElementById("nome").value;
  const email = document.getElementById("email").value;
  const senha = document.getElementById("senha").value;
  const telefone = document.getElementById("telefone").value;
  const endereco = document.getElementById("endereco").value;
  const role = document.getElementById("role").value || "cliente";

  const res = await fetch("/api/cadastrar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nome, email, senha, telefone, endereco, role })
  });

  const data = await res.json();
  if (data.sucesso) {
    mostrarMensagem(data.mensagem, "green");
    document.getElementById("nome").value = "";
    document.getElementById("email").value = "";
    document.getElementById("senha").value = "";
    document.getElementById("telefone").value = "";
    document.getElementById("endereco").value = "";
  } else {
    mostrarMensagem(data.erro, "red");
  }
}

// --- LOGIN ---
async function login() {
  const email = document.getElementById("loginEmail").value;
  const senha = document.getElementById("loginSenha").value;

  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, senha })
  });

  const data = await res.json();
  if (data.sucesso) {
    setTokens(data.accessToken, data.refreshToken, data.expiresIn, data.role);
    mostrarMensagem(`Bem-vindo, ${data.nome}!`, "green");
    mostrarAreaLogada();
    iniciarRenovacaoAutomatica();
    carregarProdutos();
    configurarInterfacePorRole();
  } else {
    mostrarMensagem(data.erro, "red");
  }
}

// --- LOGOUT ---
async function logout() {
  const accessToken = getAccessToken();
  const refreshToken = getRefreshToken();

  pararRenovacaoAutomatica();

  if (accessToken && refreshToken) {
    try {
      await fetch("/api/logout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${accessToken}`
        },
        body: JSON.stringify({ refreshToken })
      });
    } catch (error) {
      console.error("Erro ao fazer logout no servidor:", error);
    }
  }

  clearTokens();
  mostrarMensagem("Logout realizado com sucesso!", "green");
  mostrarAreaNaoLogada();
}

// --- CONFIGURAR INTERFACE POR ROLE ---
function configurarInterfacePorRole() {
  userRole = localStorage.getItem("userRole") || "cliente";
  
  if (userRole === "funcionario" || userRole === "admin") {
    document.getElementById("tab-dashboard").style.display = "inline-block";
    document.getElementById("tab-todos-pedidos").style.display = "inline-block";
    document.getElementById("tab-gerenciar-produtos").style.display = "inline-block";
    document.getElementById("tab-entregas").style.display = "inline-block";
    if (userRole === "admin") {
      document.getElementById("tab-gerenciar-usuarios").style.display = "inline-block";
    }
  } else {
    document.getElementById("tab-dashboard").style.display = "none";
    document.getElementById("tab-todos-pedidos").style.display = "none";
    document.getElementById("tab-gerenciar-produtos").style.display = "none";
    document.getElementById("tab-entregas").style.display = "none";
    document.getElementById("tab-gerenciar-usuarios").style.display = "none";
  }
}

// --- NAVEGAÇÃO ENTRE ABAS ---
function mostrarAba(aba) {
  // Esconde todas as abas
  document.querySelectorAll(".aba").forEach(div => {
    div.style.display = "none";
  });
  
  // Remove active de todos os botões
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.classList.remove("active");
  });
  
  // Mostra a aba selecionada
  document.getElementById(`aba-${aba}`).style.display = "block";
  document.getElementById(`tab-${aba}`).classList.add("active");
  
  // Carrega dados específicos
  if (aba === "produtos") {
    carregarProdutos();
    carregarCategorias();
  } else if (aba === "meus-pedidos") {
    carregarMeusPedidos();
  } else if (aba === "dashboard") {
    carregarDashboard();
  } else if (aba === "todos-pedidos") {
    carregarTodosPedidos();
  } else if (aba === "gerenciar-produtos") {
    carregarProdutosAdmin();
  } else if (aba === "gerenciar-usuarios") {
    carregarFuncionarios();
  } else if (aba === "entregas") {
    carregarEntregas();
  }
}

// --- PRODUTOS ---
async function carregarProdutos() {
  const busca = document.getElementById("busca-produtos")?.value || "";
  const categoria = document.getElementById("filtro-categoria")?.value || "";
  
  let url = "/api/produtos/buscar?";
  if (busca) url += `busca=${encodeURIComponent(busca)}&`;
  if (categoria) url += `categoria=${encodeURIComponent(categoria)}&`;
  
  const res = await fetch(url);
  const data = await res.json();
  
  if (data.sucesso) {
    produtos = data.produtos;
    const container = document.getElementById("lista-produtos");
    container.innerHTML = "";
    
    if (produtos.length === 0) {
      container.innerHTML = "<p style='text-align: center; padding: 20px;'>Nenhum produto encontrado.</p>";
      return;
    }
    
    produtos.forEach(produto => {
      const div = document.createElement("div");
      div.className = "produto-card";
      div.innerHTML = `
        <h3>${produto.nome}</h3>
        <p>${produto.descricao || ""}</p>
        ${produto.categoria ? `<p class="categoria">${produto.categoria}</p>` : ""}
        <p class="preco">R$ ${produto.preco.toFixed(2)}</p>
        <p class="estoque">Estoque: ${produto.estoque}</p>
        <input type="number" id="qtd-${produto.id}" value="1" min="1" max="${produto.estoque}" style="width: 60px;">
        <button onclick="adicionarAoCarrinho(${produto.id})" class="btn-primary" ${produto.estoque === 0 ? "disabled" : ""}>
          ${produto.estoque === 0 ? "Sem estoque" : "Adicionar ao Carrinho"}
        </button>
      `;
      container.appendChild(div);
    });
  }
}

async function carregarCategorias() {
  const res = await fetch("/api/produtos/categorias");
  const data = await res.json();
  
  if (data.sucesso) {
    const select = document.getElementById("filtro-categoria");
    if (select) {
      // Mantém a opção "Todas as categorias"
      const primeiraOpcao = select.options[0];
      select.innerHTML = "";
      select.appendChild(primeiraOpcao);
      
      data.categorias.forEach(categoria => {
        const option = document.createElement("option");
        option.value = categoria;
        option.textContent = categoria;
        select.appendChild(option);
      });
    }
  }
}

function filtrarProdutos() {
  carregarProdutos();
}

function adicionarAoCarrinho(produtoId) {
  const produto = produtos.find(p => p.id === produtoId);
  if (!produto) return;
  
  const quantidadeInput = document.getElementById(`qtd-${produtoId}`);
  const quantidade = parseInt(quantidadeInput.value) || 1;
  
  if (quantidade > produto.estoque) {
    mostrarMensagem("Quantidade maior que o estoque disponível!", "red");
    return;
  }
  
  const itemExistente = carrinho.find(item => item.produto_id === produtoId);
  if (itemExistente) {
    itemExistente.quantidade += quantidade;
  } else {
    carrinho.push({
      produto_id: produtoId,
      nome: produto.nome,
      preco: produto.preco,
      quantidade: quantidade
    });
  }
  
  atualizarCarrinho();
  mostrarMensagem(`${produto.nome} adicionado ao carrinho!`, "green");
}

function atualizarCarrinho() {
  const container = document.getElementById("carrinho-itens");
  container.innerHTML = "";
  
  let total = 0;
  
  carrinho.forEach((item, index) => {
    const subtotal = item.preco * item.quantidade;
    total += subtotal;
    
    const div = document.createElement("div");
    div.className = "carrinho-item";
    div.innerHTML = `
      <div>
        <strong>${item.nome}</strong>
        <p>R$ ${item.preco.toFixed(2)} x ${item.quantidade} = R$ ${subtotal.toFixed(2)}</p>
      </div>
      <button onclick="removerDoCarrinho(${index})" class="btn-danger">Remover</button>
    `;
    container.appendChild(div);
  });
  
  document.getElementById("carrinho-total").textContent = total.toFixed(2);
  atualizarCarrinhoCount();
}

function removerDoCarrinho(index) {
  carrinho.splice(index, 1);
  atualizarCarrinho();
}

function atualizarCarrinhoCount() {
  const total = carrinho.reduce((sum, item) => sum + item.quantidade, 0);
  document.getElementById("carrinho-count").textContent = total;
}

async function finalizarPedido() {
  if (carrinho.length === 0) {
    mostrarMensagem("Carrinho vazio!", "red");
    return;
  }
  
  const endereco = document.getElementById("endereco-entrega").value;
  if (!endereco) {
    mostrarMensagem("Endereço de entrega é obrigatório!", "red");
    return;
  }
  
  const telefone = document.getElementById("telefone-contato").value;
  const observacoes = document.getElementById("observacoes-pedido").value;
  
  const itens = carrinho.map(item => ({
    produto_id: item.produto_id,
    quantidade: item.quantidade
  }));
  
  const data = await fazerRequisicaoAutenticada("/api/pedidos", {
    method: "POST",
    body: JSON.stringify({
      itens,
      endereco_entrega: endereco,
      telefone_contato: telefone,
      observacoes
    })
  });
  
  if (data && data.sucesso) {
    mostrarMensagem("Pedido realizado com sucesso!", "green");
    carrinho = [];
    atualizarCarrinho();
    document.getElementById("endereco-entrega").value = "";
    document.getElementById("telefone-contato").value = "";
    document.getElementById("observacoes-pedido").value = "";
    mostrarAba("meus-pedidos");
  }
}

// --- PEDIDOS ---
async function carregarMeusPedidos() {
  const status = document.getElementById("filtro-status-pedidos")?.value || "";
  let url = "/api/pedidos";
  if (status) url = `/api/pedidos/filtrar?status=${status}`;
  
  const data = await fazerRequisicaoAutenticada(url);
  
  if (data && data.sucesso) {
    const container = document.getElementById("lista-meus-pedidos");
    container.innerHTML = "";
    
    if (data.pedidos.length === 0) {
      container.innerHTML = "<p style='text-align: center; padding: 20px;'>Nenhum pedido encontrado.</p>";
      return;
    }
    
    data.pedidos.forEach(pedido => {
      const div = document.createElement("div");
      div.className = "pedido-card";
      div.innerHTML = `
        <h3>Pedido #${pedido.id}</h3>
        <p><strong>Status:</strong> <span class="status status-${pedido.status}">${pedido.status}</span></p>
        <p><strong>Valor Total:</strong> R$ ${pedido.valor_total.toFixed(2)}</p>
        <p><strong>Endereço:</strong> ${pedido.endereco_entrega}</p>
        <p><strong>Data:</strong> ${new Date(pedido.criado_em).toLocaleString()}</p>
        <button onclick="verDetalhesPedido(${pedido.id})" class="btn-info">Ver Detalhes</button>
      `;
      container.appendChild(div);
    });
  }
}

function filtrarMeusPedidos() {
  carregarMeusPedidos();
}

async function carregarTodosPedidos() {
  const status = document.getElementById("filtro-status-todos-pedidos")?.value || "";
  let url = "/api/pedidos";
  if (status) url = `/api/pedidos/filtrar?status=${status}`;
  
  const data = await fazerRequisicaoAutenticada(url);
  
  if (data && data.sucesso) {
    const container = document.getElementById("lista-todos-pedidos");
    container.innerHTML = "";
    
    if (data.pedidos.length === 0) {
      container.innerHTML = "<p style='text-align: center; padding: 20px;'>Nenhum pedido encontrado.</p>";
      return;
    }
    
    data.pedidos.forEach(pedido => {
      const div = document.createElement("div");
      div.className = "pedido-card";
      div.innerHTML = `
        <h3>Pedido #${pedido.id} - ${pedido.cliente_nome}</h3>
        <p><strong>Cliente:</strong> ${pedido.cliente_email}</p>
        <p><strong>Status:</strong> 
          <select onchange="atualizarStatusPedido(${pedido.id}, this.value)" class="status-select">
            <option value="pendente" ${pedido.status === "pendente" ? "selected" : ""}>Pendente</option>
            <option value="confirmado" ${pedido.status === "confirmado" ? "selected" : ""}>Confirmado</option>
            <option value="preparando" ${pedido.status === "preparando" ? "selected" : ""}>Preparando</option>
            <option value="saiu_entrega" ${pedido.status === "saiu_entrega" ? "selected" : ""}>Saiu para Entrega</option>
            <option value="entregue" ${pedido.status === "entregue" ? "selected" : ""}>Entregue</option>
            <option value="cancelado" ${pedido.status === "cancelado" ? "selected" : ""}>Cancelado</option>
          </select>
        </p>
        <p><strong>Valor Total:</strong> R$ ${pedido.valor_total.toFixed(2)}</p>
        <p><strong>Endereço:</strong> ${pedido.endereco_entrega}</p>
        <p><strong>Data:</strong> ${new Date(pedido.criado_em).toLocaleString()}</p>
        <button onclick="verDetalhesPedido(${pedido.id})" class="btn-info">Ver Detalhes</button>
      `;
      container.appendChild(div);
    });
  }
}

function filtrarTodosPedidos() {
  carregarTodosPedidos();
}

async function verDetalhesPedido(pedidoId) {
  const data = await fazerRequisicaoAutenticada(`/api/pedidos/${pedidoId}`);
  
  if (data && data.sucesso) {
    const pedido = data.pedido;
    let detalhes = `Pedido #${pedido.id}\n\n`;
    detalhes += `Status: ${pedido.status}\n`;
    detalhes += `Valor Total: R$ ${pedido.valor_total.toFixed(2)}\n`;
    detalhes += `Endereço: ${pedido.endereco_entrega}\n\n`;
    detalhes += `Itens:\n`;
    
    pedido.itens.forEach(item => {
      detalhes += `- ${item.produto_nome}: ${item.quantidade}x R$ ${item.preco_unitario.toFixed(2)} = R$ ${item.subtotal.toFixed(2)}\n`;
    });
    
    alert(detalhes);
  }
}

async function atualizarStatusPedido(pedidoId, status) {
  const data = await fazerRequisicaoAutenticada(`/api/pedidos/${pedidoId}/status`, {
    method: "PUT",
    body: JSON.stringify({ status })
  });
  
  if (data && data.sucesso) {
    mostrarMensagem("Status atualizado!", "green");
    carregarTodosPedidos();
  }
}

// --- GERENCIAR PRODUTOS (ADMIN) ---
async function carregarProdutosAdmin() {
  const res = await fetch("/api/produtos");
  const data = await res.json();
  
  if (data.sucesso) {
    const container = document.getElementById("lista-produtos-admin");
    container.innerHTML = "";
    
    data.produtos.forEach(produto => {
      const div = document.createElement("div");
      div.className = "produto-admin-card";
      div.innerHTML = `
        <h3>${produto.nome}</h3>
        <p>${produto.descricao || ""}</p>
        <p>Preço: R$ ${produto.preco.toFixed(2)}</p>
        <p>Estoque: ${produto.estoque}</p>
        <p>Categoria: ${produto.categoria || "Sem categoria"}</p>
        <p>Status: ${produto.ativo ? "Ativo" : "Inativo"}</p>
        <button onclick="editarProduto(${produto.id})" class="btn-warning">Editar</button>
        <button onclick="toggleProdutoAtivo(${produto.id}, ${produto.ativo ? 0 : 1})" class="btn-danger">
          ${produto.ativo ? "Desativar" : "Ativar"}
        </button>
      `;
      container.appendChild(div);
    });
  }
}

async function criarProduto() {
  const nome = document.getElementById("produto-nome").value;
  const descricao = document.getElementById("produto-descricao").value;
  const preco = parseFloat(document.getElementById("produto-preco").value);
  const estoque = parseInt(document.getElementById("produto-estoque").value);
  const categoria = document.getElementById("produto-categoria").value;
  
  if (!nome || !preco) {
    mostrarMensagem("Nome e preço são obrigatórios!", "red");
    return;
  }
  
  const data = await fazerRequisicaoAutenticada("/api/produtos", {
    method: "POST",
    body: JSON.stringify({ nome, descricao, preco, estoque, categoria })
  });
  
  if (data && data.sucesso) {
    mostrarMensagem("Produto criado com sucesso!", "green");
    document.getElementById("produto-nome").value = "";
    document.getElementById("produto-descricao").value = "";
    document.getElementById("produto-preco").value = "";
    document.getElementById("produto-estoque").value = "";
    document.getElementById("produto-categoria").value = "";
    carregarProdutosAdmin();
    carregarProdutos();
  }
}

async function toggleProdutoAtivo(produtoId, ativo) {
  const produto = produtos.find(p => p.id === produtoId);
  if (!produto) return;
  
  const data = await fazerRequisicaoAutenticada(`/api/produtos/${produtoId}`, {
    method: "PUT",
    body: JSON.stringify({
      nome: produto.nome,
      descricao: produto.descricao,
      preco: produto.preco,
      estoque: produto.estoque,
      categoria: produto.categoria,
      ativo: ativo
    })
  });
  
  if (data && data.sucesso) {
    mostrarMensagem("Produto atualizado!", "green");
    carregarProdutosAdmin();
    carregarProdutos();
  }
}

function editarProduto(produtoId) {
  const produto = produtos.find(p => p.id === produtoId);
  if (!produto) return;
  
  const novoNome = prompt("Novo nome:", produto.nome);
  if (!novoNome) return;
  
  const novaDescricao = prompt("Nova descrição:", produto.descricao || "");
  const novoPreco = parseFloat(prompt("Novo preço:", produto.preco));
  const novoEstoque = parseInt(prompt("Novo estoque:", produto.estoque));
  const novaCategoria = prompt("Nova categoria:", produto.categoria || "");
  
  if (isNaN(novoPreco)) {
    mostrarMensagem("Preço inválido!", "red");
    return;
  }
  
  fazerRequisicaoAutenticada(`/api/produtos/${produtoId}`, {
    method: "PUT",
    body: JSON.stringify({
      nome: novoNome,
      descricao: novaDescricao,
      preco: novoPreco,
      estoque: novoEstoque || 0,
      categoria: novaCategoria,
      ativo: produto.ativo
    })
  }).then(data => {
    if (data && data.sucesso) {
      mostrarMensagem("Produto atualizado!", "green");
      carregarProdutosAdmin();
      carregarProdutos();
    }
  });
}

// --- DASHBOARD ---
async function carregarDashboard() {
  const data = await fazerRequisicaoAutenticada("/api/estatisticas");
  
  if (data && data.sucesso) {
    const stats = data.estatisticas;
    const container = document.getElementById("dashboard-estatisticas");
    container.innerHTML = "";
    
    const cards = [
      {
        titulo: "Total de Pedidos",
        valor: stats.total_pedidos,
        icone: "📦",
        cor: "#667eea"
      },
      {
        titulo: "Total de Vendas",
        valor: `R$ ${stats.total_vendas.toFixed(2)}`,
        icone: "💰",
        cor: "#38ef7d"
      },
      {
        titulo: "Produtos Ativos",
        valor: stats.total_produtos,
        icone: "🛍️",
        cor: "#f39c12"
      },
      {
        titulo: "Pedidos Pendentes",
        valor: stats.pedidos_pendentes,
        icone: "⏳",
        cor: "#e74c3c"
      },
      {
        titulo: "Em Entrega",
        valor: stats.em_entrega,
        icone: "🚚",
        cor: "#3494e6"
      }
    ];
    
    cards.forEach(card => {
      const div = document.createElement("div");
      div.className = "dashboard-card";
      div.style.borderLeftColor = card.cor;
      div.innerHTML = `
        <div class="dashboard-card-icon">${card.icone}</div>
        <div class="dashboard-card-content">
          <h3>${card.titulo}</h3>
          <p class="dashboard-card-value">${card.valor}</p>
        </div>
      `;
      container.appendChild(div);
    });
    
    // Gráfico de status
    if (stats.status_counts && stats.status_counts.length > 0) {
      const statusDiv = document.createElement("div");
      statusDiv.className = "dashboard-status";
      statusDiv.innerHTML = "<h3>Pedidos por Status</h3>";
      
      stats.status_counts.forEach(item => {
        const statusItem = document.createElement("div");
        statusItem.className = "status-item";
        statusItem.innerHTML = `
          <span class="status status-${item.status}">${item.status}</span>
          <span>${item.total} pedidos</span>
        `;
        statusDiv.appendChild(statusItem);
      });
      
      container.appendChild(statusDiv);
    }
  }
}

// --- GERENCIAR FUNCIONÁRIOS ---
async function carregarFuncionarios() {
  const data = await fazerRequisicaoAutenticada("/api/usuarios");
  
  if (data && data.sucesso) {
    const container = document.getElementById("lista-funcionarios");
    container.innerHTML = "";
    
    const funcionarios = data.usuarios.filter(u => u.role !== "cliente");
    
    if (funcionarios.length === 0) {
      container.innerHTML = "<p style='text-align: center; padding: 20px;'>Nenhum funcionário cadastrado.</p>";
      return;
    }
    
    funcionarios.forEach(funcionario => {
      const div = document.createElement("div");
      div.className = "funcionario-card";
      div.innerHTML = `
        <h3>${funcionario.nome}</h3>
        <p><strong>Email:</strong> ${funcionario.email}</p>
        <p><strong>Role:</strong> <span class="role-badge role-${funcionario.role}">${funcionario.role}</span></p>
        <p><strong>Cadastrado em:</strong> ${new Date(funcionario.criado_em).toLocaleString()}</p>
      `;
      container.appendChild(div);
    });
  }
}

async function criarFuncionario() {
  const nome = document.getElementById("funcionario-nome").value;
  const email = document.getElementById("funcionario-email").value;
  const senha = document.getElementById("funcionario-senha").value;
  const telefone = document.getElementById("funcionario-telefone").value;
  const role = document.getElementById("funcionario-role").value;
  
  if (!nome || !email || !senha) {
    mostrarMensagem("Nome, email e senha são obrigatórios!", "red");
    return;
  }
  
  const data = await fazerRequisicaoAutenticada("/api/usuarios/funcionario", {
    method: "POST",
    body: JSON.stringify({ nome, email, senha, telefone, role })
  });
  
  if (data && data.sucesso) {
    mostrarMensagem("Funcionário criado com sucesso!", "green");
    document.getElementById("funcionario-nome").value = "";
    document.getElementById("funcionario-email").value = "";
    document.getElementById("funcionario-senha").value = "";
    document.getElementById("funcionario-telefone").value = "";
    carregarFuncionarios();
  }
}

// --- ENTREGAS ---
async function carregarEntregas() {
  const data = await fazerRequisicaoAutenticada("/api/entregas");
  
  if (data && data.sucesso) {
    const container = document.getElementById("lista-entregas");
    container.innerHTML = "";
    
    let entregas = data.entregas;
    const statusFiltro = document.getElementById("filtro-status-entregas")?.value;
    if (statusFiltro) {
      entregas = entregas.filter(e => e.status === statusFiltro);
    }
    
    if (entregas.length === 0) {
      container.innerHTML = "<p style='text-align: center; padding: 20px;'>Nenhuma entrega encontrada.</p>";
      return;
    }
    
    entregas.forEach(entrega => {
      const div = document.createElement("div");
      div.className = "entrega-card";
      div.innerHTML = `
        <h3>Entrega #${entrega.id} - Pedido #${entrega.pedido_id}</h3>
        <p><strong>Cliente:</strong> ${entrega.cliente_nome}</p>
        <p><strong>Status:</strong> 
          <select onchange="atualizarStatusEntrega(${entrega.id}, this.value)" class="status-select">
            <option value="aguardando" ${entrega.status === "aguardando" ? "selected" : ""}>Aguardando</option>
            <option value="em_transito" ${entrega.status === "em_transito" ? "selected" : ""}>Em Trânsito</option>
            <option value="entregue" ${entrega.status === "entregue" ? "selected" : ""}>Entregue</option>
            <option value="cancelada" ${entrega.status === "cancelada" ? "selected" : ""}>Cancelada</option>
          </select>
        </p>
        <p><strong>Endereço:</strong> ${entrega.endereco}</p>
        <p><strong>Valor:</strong> R$ ${entrega.valor_total.toFixed(2)}</p>
        <p><strong>Entregador:</strong> ${entrega.entregador_nome || "Não atribuído"}</p>
        <p><strong>Data:</strong> ${new Date(entrega.criado_em).toLocaleString()}</p>
      `;
      container.appendChild(div);
    });
  }
}

function filtrarEntregas() {
  carregarEntregas();
}

async function atualizarStatusEntrega(entregaId, status) {
  const data = await fazerRequisicaoAutenticada(`/api/entregas/${entregaId}/status`, {
    method: "PUT",
    body: JSON.stringify({ status })
  });
  
  if (data && data.sucesso) {
    mostrarMensagem("Status da entrega atualizado!", "green");
    carregarEntregas();
  }
}

// --- RENOVAÇÃO AUTOMÁTICA DE TOKEN ---
let renovacaoInterval = null;

function iniciarRenovacaoAutomatica() {
  if (renovacaoInterval) {
    clearInterval(renovacaoInterval);
  }

  renovacaoInterval = setInterval(async () => {
    const accessToken = getAccessToken();
    const refreshToken = getRefreshToken();

    if (!accessToken || !refreshToken) {
      clearInterval(renovacaoInterval);
      return;
    }

    if (isTokenExpiringSoon()) {
      await renovarToken();
    }
  }, 60000);
}

function pararRenovacaoAutomatica() {
  if (renovacaoInterval) {
    clearInterval(renovacaoInterval);
    renovacaoInterval = null;
  }
}

// --- MOSTRAR/OCULTAR ÁREAS ---
function mostrarAreaLogada() {
  document.getElementById("areaLogada").style.display = "block";
  document.getElementById("areaNaoLogada").style.display = "none";
}

function mostrarAreaNaoLogada() {
  document.getElementById("areaLogada").style.display = "none";
  document.getElementById("areaNaoLogada").style.display = "block";
  pararRenovacaoAutomatica();
}

// --- INICIALIZAÇÃO ---
window.onload = async function() {
  const accessToken = getAccessToken();
  const refreshToken = getRefreshToken();
  userRole = localStorage.getItem("userRole");

  if (accessToken && refreshToken) {
    const data = await fazerRequisicaoAutenticada("/api/area-secreta");
    if (data) {
      mostrarAreaLogada();
      iniciarRenovacaoAutomatica();
      configurarInterfacePorRole();
      carregarProdutos();
    } else {
      const newToken = await renovarToken();
      if (newToken) {
        mostrarAreaLogada();
        iniciarRenovacaoAutomatica();
        configurarInterfacePorRole();
        carregarProdutos();
      } else {
        mostrarAreaNaoLogada();
      }
    }
  } else {
    mostrarAreaNaoLogada();
  }
};
const express = require('express');
const fs = require('fs');
const app = express();

app.use(express.json());

// Caminho do seu banco
const usersDB = './db/usuarios.json';

// CADASTRO
app.post('/cadastro', (req, res) => {
    const { nome, email, senha } = req.body;

    let users = JSON.parse(fs.readFileSync(usersDB));

    // Verificar se email já existe
    if (users.find(u => u.email === email)) {
        return res.status(400).json({ error: "Email já cadastrado" });
    }

    users.push({ nome, email, senha });

    fs.writeFileSync(usersDB, JSON.stringify(users, null, 2));

    res.json({ ok: true });
});

// LOGIN
app.post('/login', (req, res) => {
    const { email, senha } = req.body;

    let users = JSON.parse(fs.readFileSync(usersDB));

    const user = users.find(u => u.email === email && u.senha === senha);

    if (!user) {
        return res.status(401).json({ error: "Credenciais incorretas" });
    }

    res.json({ ok: true, user });
});

app.listen(3000, () => console.log("Servidor rodando na porta 3000"));
async function login() {
    const email = document.getElementById("loginEmail").value;
    const senha = document.getElementById("loginSenha").value;

    if (!email || !senha) {
        alert("Preencha todos os campos!");
        return;
    }

    try {
        const resposta = await fetch("http://localhost:3000/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, senha })
        });

        const data = await resposta.json();

        if (!resposta.ok) {
            alert(data.error || "Erro ao fazer login");
            return;
        }

        // SALVA O USUÁRIO NO LOCALSTORAGE
        localStorage.setItem("usuarioLogado", JSON.stringify(data.user));

        // MOSTRA O PAINEL LOGADO
        document.getElementById("areaNaoLogada").style.display = "none";
        document.getElementById("areaLogada").style.display = "block";

    } catch (err) {
        alert("Erro ao conectar com o servidor!");
        console.log(err);
    }
}


