// --- IMPORTAÇÕES ---
import express from "express";
import sqlite3 from "sqlite3";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import cors from "cors";
import helmet from "helmet";
import CryptoJS from "crypto-js";
import path from "path";
import { fileURLToPath } from "url";

// --- CONFIGURAÇÕES INICIAIS ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, ".env") });

// Validação das variáveis de ambiente
if (!process.env.JWT_SECRET) {
  console.error("❌ ERRO: JWT_SECRET não encontrado no arquivo .env");
  process.exit(1);
}

if (!process.env.DATA_KEY) {
  console.error("❌ ERRO: DATA_KEY não encontrado no arquivo .env");
  process.exit(1);
}

const app = express();
app.use(express.json());
app.use(cors());
app.use(helmet({
  contentSecurityPolicy: false // Permite que o HTML funcione corretamente
}));

// Servir arquivos estáticos da pasta public (que está um nível acima)
app.use(express.static(path.join(__dirname, "..", "public")));

// --- CONEXÃO COM O BANCO ---
const dbPath = path.join(__dirname, "..", "db", "banco.db");
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) console.error("Erro ao conectar:", err);
  else console.log("Banco conectado com sucesso!");
});

// --- CRIA TABELA DE USUÁRIOS ---
db.run(`CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  senha TEXT NOT NULL,
  cpf TEXT,
  role TEXT DEFAULT 'cliente',
  telefone TEXT,
  endereco TEXT,
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

// --- CRIA TABELA DE PRODUTOS ---
db.run(`CREATE TABLE IF NOT EXISTS produtos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL,
  descricao TEXT,
  preco REAL NOT NULL,
  estoque INTEGER DEFAULT 0,
  categoria TEXT,
  imagem TEXT,
  ativo INTEGER DEFAULT 1,
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

// --- CRIA TABELA DE PEDIDOS ---
db.run(`CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL,
  status TEXT DEFAULT 'pendente',
  valor_total REAL NOT NULL,
  endereco_entrega TEXT NOT NULL,
  telefone_contato TEXT,
  observacoes TEXT,
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (cliente_id) REFERENCES usuarios(id) ON DELETE CASCADE
)`);

// --- CRIA TABELA DE ITENS DO PEDIDO ---
db.run(`CREATE TABLE IF NOT EXISTS itens_pedido (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id INTEGER NOT NULL,
  produto_id INTEGER NOT NULL,
  quantidade INTEGER NOT NULL,
  preco_unitario REAL NOT NULL,
  subtotal REAL NOT NULL,
  FOREIGN KEY (pedido_id) REFERENCES pedidos(id) ON DELETE CASCADE,
  FOREIGN KEY (produto_id) REFERENCES produtos(id) ON DELETE CASCADE
)`);

// --- CRIA TABELA DE ENTREGAS ---
db.run(`CREATE TABLE IF NOT EXISTS entregas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id INTEGER NOT NULL,
  entregador_id INTEGER,
  status TEXT DEFAULT 'aguardando',
  endereco TEXT NOT NULL,
  data_entrega DATETIME,
  observacoes TEXT,
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pedido_id) REFERENCES pedidos(id) ON DELETE CASCADE,
  FOREIGN KEY (entregador_id) REFERENCES usuarios(id) ON DELETE SET NULL
)`);

// --- CRIA TABELA DE REFRESH TOKENS ---
db.run(`CREATE TABLE IF NOT EXISTS refresh_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  token TEXT UNIQUE NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE
)`);

// --- CRIA TABELA DE TOKENS BLOQUEADOS (BLACKLIST) ---
db.run(`CREATE TABLE IF NOT EXISTS token_blacklist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT UNIQUE NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

// Limpa tokens expirados da blacklist periodicamente
setInterval(() => {
  db.run("DELETE FROM token_blacklist WHERE expires_at < datetime('now')", (err) => {
    if (err) console.error("Erro ao limpar blacklist:", err);
  });
  db.run("DELETE FROM refresh_tokens WHERE expires_at < datetime('now')", (err) => {
    if (err) console.error("Erro ao limpar refresh tokens:", err);
  });
}, 3600000); // Limpa a cada 1 hora

// --- FUNÇÕES DE CRIPTOGRAFIA ---
function encrypt(text) {
  if (!text) return null;
  return CryptoJS.AES.encrypt(text, process.env.DATA_KEY).toString();
}

function decrypt(ciphertext) {
  if (!ciphertext) return null;
  const bytes = CryptoJS.AES.decrypt(ciphertext, process.env.DATA_KEY);
  return bytes.toString(CryptoJS.enc.Utf8);
}

// --- FUNÇÕES AUXILIARES PARA TOKENS ---
function gerarAccessToken(user) {
  return jwt.sign({ id: user.id, nome: user.nome }, process.env.JWT_SECRET, {
    expiresIn: "15m" // Access token expira em 15 minutos
  });
}

function gerarRefreshToken(userId) {
  return jwt.sign({ type: "refresh", userId }, process.env.JWT_SECRET, {
    expiresIn: "7d" // Refresh token expira em 7 dias
  });
}

// Verifica se token está na blacklist
function verificarBlacklist(token, callback) {
  db.get("SELECT * FROM token_blacklist WHERE token = ?", [token], (err, row) => {
    if (err) return callback(err);
    callback(null, !!row); // true se estiver na blacklist
  });
}

// --- MIDDLEWARE DE AUTENTICAÇÃO ---
function autenticar(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ erro: "Token ausente" });

  const token = authHeader.split(" ")[1];
  if (!token) return res.status(401).json({ erro: "Token ausente" });

  // Verifica se token está na blacklist
  verificarBlacklist(token, (err, isBlacklisted) => {
    if (err) return res.status(500).json({ erro: "Erro interno" });
    if (isBlacklisted) return res.status(403).json({ erro: "Token inválido (logout realizado)" });

    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
      if (err) {
        // Se token expirou, retorna erro específico
        if (err.name === "TokenExpiredError") {
          return res.status(403).json({ 
            erro: "Token expirado",
            code: "TOKEN_EXPIRED",
            message: "Por favor, renove o token usando o refresh token"
          });
        }
        return res.status(403).json({ erro: "Token inválido" });
      }
      req.user = decoded;
      next();
    });
  });
}

// --- MIDDLEWARE PARA VERIFICAR ROLE ---
function verificarRole(rolesPermitidos) {
  return (req, res, next) => {
    db.get("SELECT role FROM usuarios WHERE id = ?", [req.user.id], (err, user) => {
      if (err || !user) return res.status(404).json({ erro: "Usuário não encontrado" });
      if (!rolesPermitidos.includes(user.role)) {
        return res.status(403).json({ erro: "Acesso negado. Permissão insuficiente." });
      }
      req.userRole = user.role;
      next();
    });
  };
}

// --- ROTA DE CADASTRO ---
app.post("/api/cadastrar", async (req, res) => {
  const { nome, email, senha, cpf, telefone, endereco, role } = req.body;
  if (!nome || !email || !senha)
    return res.status(400).json({ erro: "Preencha todos os campos obrigatórios!" });

  const hash = await bcrypt.hash(senha, 12);
  const cpfCriptografado = cpf ? encrypt(cpf) : null;
  const userRole = role || "cliente"; // Padrão é cliente
  const enderecoCriptografado = endereco ? encrypt(endereco) : null;
  const telefoneCriptografado = telefone ? encrypt(telefone) : null;

  db.run(
    "INSERT INTO usuarios (nome, email, senha, cpf, telefone, endereco, role) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [nome, email, hash, cpfCriptografado, telefoneCriptografado, enderecoCriptografado, userRole],
    (err) => {
      if (err) {
        if (err.message.includes("UNIQUE"))
          return res.status(409).json({ erro: "Email já cadastrado!" });
        return res.status(500).json({ erro: "Erro interno" });
      }
      res.json({ sucesso: true, mensagem: "Usuário cadastrado!" });
    }
  );
});

// --- ROTA DE LOGIN ---
app.post("/api/login", (req, res) => {
  const { email, senha } = req.body;
  db.get("SELECT * FROM usuarios WHERE email = ?", [email], async (err, user) => {
    if (err || !user) return res.status(401).json({ erro: "Usuário ou senha inválidos" });

    const ok = await bcrypt.compare(senha, user.senha);
    if (!ok) return res.status(401).json({ erro: "Usuário ou senha inválidos" });

    // 🔐 Gera os tokens
    const accessToken = gerarAccessToken(user);
    const refreshToken = gerarRefreshToken(user.id);

    // Calcula data de expiração do refresh token (7 dias)
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    // Remove refresh tokens antigos do usuário
    db.run("DELETE FROM refresh_tokens WHERE user_id = ?", [user.id], (err) => {
      if (err) console.error("Erro ao remover refresh tokens antigos:", err);
    });

    // Salva o refresh token no banco
    db.run(
      "INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)",
      [user.id, refreshToken, expiresAt.toISOString()],
      (err) => {
        if (err) {
          console.error("Erro ao salvar refresh token:", err);
          return res.status(500).json({ erro: "Erro ao gerar tokens" });
        }

        // Busca role do usuário
        db.get("SELECT role FROM usuarios WHERE id = ?", [user.id], (err, userData) => {
    res.json({
      sucesso: true,
      mensagem: "Login realizado!",
            accessToken,
            refreshToken,
            nome: user.nome,
            role: userData ? userData.role : "cliente",
            expiresIn: 15 * 60 // 15 minutos em segundos
          });
        });
      }
    );
  });
});

// --- ROTA PRIVADA: ÁREA SECRETA ---
app.get("/api/area-secreta", autenticar, (req, res) => {
  res.json({
    mensagem: `Olá, ${req.user.nome}! Você está na área secreta.`,
    id: req.user.id
  });
});

// --- ROTA PRIVADA: OBTER DADOS DO USUÁRIO (com CPF descriptografado) ---
app.get("/api/meus-dados", autenticar, (req, res) => {
  db.get("SELECT id, nome, email, cpf FROM usuarios WHERE id = ?", [req.user.id], (err, user) => {
    if (err || !user) return res.status(404).json({ erro: "Usuário não encontrado" });

    const dados = {
      id: user.id,
      nome: user.nome,
      email: user.email,
      cpf: user.cpf ? decrypt(user.cpf) : null
    };

    res.json({ sucesso: true, dados });
  });
});

// --- ROTA PRIVADA: ATUALIZAR CPF ---
app.put("/api/meus-dados/cpf", autenticar, (req, res) => {
  const { cpf } = req.body;
  if (!cpf) return res.status(400).json({ erro: "CPF é obrigatório" });

  const cpfCriptografado = encrypt(cpf);
  db.run(
    "UPDATE usuarios SET cpf = ? WHERE id = ?",
    [cpfCriptografado, req.user.id],
    (err) => {
      if (err) return res.status(500).json({ erro: "Erro ao atualizar CPF" });
      res.json({ sucesso: true, mensagem: "CPF atualizado com sucesso!" });
    }
  );
});

// --- ROTA DE RENOVAÇÃO DE TOKEN (REFRESH) ---
app.post("/api/refresh", (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return res.status(400).json({ erro: "Refresh token não fornecido" });

  // Verifica se o refresh token está na blacklist
  verificarBlacklist(refreshToken, (err, isBlacklisted) => {
    if (err) return res.status(500).json({ erro: "Erro interno" });
    if (isBlacklisted) return res.status(403).json({ erro: "Refresh token inválido" });

    // Verifica se o refresh token é válido
    jwt.verify(refreshToken, process.env.JWT_SECRET, (err, decoded) => {
      if (err) return res.status(403).json({ erro: "Refresh token inválido ou expirado" });

      // Verifica se o refresh token existe no banco
      db.get(
        "SELECT * FROM refresh_tokens WHERE token = ? AND expires_at > datetime('now')",
        [refreshToken],
        (err, tokenRow) => {
          if (err || !tokenRow) {
            return res.status(403).json({ erro: "Refresh token não encontrado ou expirado" });
          }

          // Busca os dados do usuário
          db.get("SELECT * FROM usuarios WHERE id = ?", [tokenRow.user_id], (err, user) => {
            if (err || !user) {
              return res.status(404).json({ erro: "Usuário não encontrado" });
            }

            // Gera novo access token
            const newAccessToken = gerarAccessToken(user);

            res.json({
              sucesso: true,
              accessToken: newAccessToken,
              expiresIn: 15 * 60 // 15 minutos em segundos
            });
          });
        }
      );
    });
  });
});

// ========================================
// ROTAS DE PRODUTOS
// ========================================

// Listar todos os produtos (público, mas autenticado pode ver estoque)
app.get("/api/produtos", (req, res) => {
  db.all("SELECT * FROM produtos WHERE ativo = 1 ORDER BY nome", [], (err, produtos) => {
    if (err) return res.status(500).json({ erro: "Erro ao buscar produtos" });
    res.json({ sucesso: true, produtos });
  });
});

// Obter produto por ID
app.get("/api/produtos/:id", (req, res) => {
  db.get("SELECT * FROM produtos WHERE id = ?", [req.params.id], (err, produto) => {
    if (err) return res.status(500).json({ erro: "Erro ao buscar produto" });
    if (!produto) return res.status(404).json({ erro: "Produto não encontrado" });
    res.json({ sucesso: true, produto });
  });
});

// Criar produto (apenas funcionários/admin)
app.post("/api/produtos", autenticar, verificarRole(["funcionario", "admin"]), (req, res) => {
  const { nome, descricao, preco, estoque, categoria, imagem } = req.body;
  if (!nome || !preco) return res.status(400).json({ erro: "Nome e preço são obrigatórios" });

  db.run(
    "INSERT INTO produtos (nome, descricao, preco, estoque, categoria, imagem) VALUES (?, ?, ?, ?, ?, ?)",
    [nome, descricao || null, preco, estoque || 0, categoria || null, imagem || null],
    function(err) {
      if (err) return res.status(500).json({ erro: "Erro ao criar produto" });
      res.json({ sucesso: true, mensagem: "Produto criado!", id: this.lastID });
    }
  );
});

// Atualizar produto (apenas funcionários/admin)
app.put("/api/produtos/:id", autenticar, verificarRole(["funcionario", "admin"]), (req, res) => {
  const { nome, descricao, preco, estoque, categoria, imagem, ativo } = req.body;
  db.run(
    "UPDATE produtos SET nome = ?, descricao = ?, preco = ?, estoque = ?, categoria = ?, imagem = ?, ativo = ? WHERE id = ?",
    [nome, descricao, preco, estoque, categoria, imagem, ativo !== undefined ? ativo : 1, req.params.id],
    (err) => {
      if (err) return res.status(500).json({ erro: "Erro ao atualizar produto" });
      res.json({ sucesso: true, mensagem: "Produto atualizado!" });
    }
  );
});

// ========================================
// ROTAS DE PEDIDOS
// ========================================

// Criar pedido (clientes)
app.post("/api/pedidos", autenticar, (req, res) => {
  const { itens, endereco_entrega, telefone_contato, observacoes } = req.body;
  
  if (!itens || !Array.isArray(itens) || itens.length === 0) {
    return res.status(400).json({ erro: "Pedido deve conter pelo menos um item" });
  }
  if (!endereco_entrega) {
    return res.status(400).json({ erro: "Endereço de entrega é obrigatório" });
  }

  // Calcula valor total e verifica estoque
  let valorTotal = 0;
  const itensProcessados = [];

  db.serialize(() => {
    db.run("BEGIN TRANSACTION");

    const processarItem = (index, callback) => {
      if (index >= itens.length) {
        callback();
        return;
      }

      const item = itens[index];
      db.get("SELECT * FROM produtos WHERE id = ? AND ativo = 1", [item.produto_id], (err, produto) => {
        if (err || !produto) {
          db.run("ROLLBACK");
          return res.status(400).json({ erro: `Produto ${item.produto_id} não encontrado` });
        }
        if (produto.estoque < item.quantidade) {
          db.run("ROLLBACK");
          return res.status(400).json({ erro: `Estoque insuficiente para ${produto.nome}` });
        }

        const subtotal = produto.preco * item.quantidade;
        valorTotal += subtotal;
        itensProcessados.push({
          produto_id: produto.id,
          quantidade: item.quantidade,
          preco_unitario: produto.preco,
          subtotal
        });

        // Atualiza estoque
        db.run("UPDATE produtos SET estoque = estoque - ? WHERE id = ?", [item.quantidade, produto.id], (err) => {
          if (err) {
            db.run("ROLLBACK");
            return res.status(500).json({ erro: "Erro ao atualizar estoque" });
          }
          processarItem(index + 1, callback);
        });
      });
    };

    processarItem(0, () => {
      // Cria o pedido
      db.run(
        "INSERT INTO pedidos (cliente_id, valor_total, endereco_entrega, telefone_contato, observacoes) VALUES (?, ?, ?, ?, ?)",
        [req.user.id, valorTotal, endereco_entrega, telefone_contato || null, observacoes || null],
        function(err) {
          if (err) {
            db.run("ROLLBACK");
            return res.status(500).json({ erro: "Erro ao criar pedido" });
          }

          const pedidoId = this.lastID;

          // Cria os itens do pedido
          const criarItens = (index, callback) => {
            if (index >= itensProcessados.length) {
              callback();
              return;
            }

            const item = itensProcessados[index];
            db.run(
              "INSERT INTO itens_pedido (pedido_id, produto_id, quantidade, preco_unitario, subtotal) VALUES (?, ?, ?, ?, ?)",
              [pedidoId, item.produto_id, item.quantidade, item.preco_unitario, item.subtotal],
              (err) => {
                if (err) {
                  db.run("ROLLBACK");
                  return res.status(500).json({ erro: "Erro ao criar itens do pedido" });
                }
                criarItens(index + 1, callback);
              }
            );
          };

          criarItens(0, () => {
            // Cria a entrega
            db.run(
              "INSERT INTO entregas (pedido_id, endereco) VALUES (?, ?)",
              [pedidoId, endereco_entrega],
              (err) => {
                if (err) {
                  db.run("ROLLBACK");
                  return res.status(500).json({ erro: "Erro ao criar entrega" });
                }

                db.run("COMMIT", (err) => {
                  if (err) return res.status(500).json({ erro: "Erro ao finalizar pedido" });
                  res.json({ sucesso: true, mensagem: "Pedido criado com sucesso!", pedido_id: pedidoId });
                });
              }
            );
          });
        }
      );
    });
  });
});

// Listar pedidos (clientes veem só os seus, funcionários veem todos)
app.get("/api/pedidos", autenticar, (req, res) => {
  db.get("SELECT role FROM usuarios WHERE id = ?", [req.user.id], (err, user) => {
    if (err || !user) return res.status(404).json({ erro: "Usuário não encontrado" });

    let query = `
      SELECT p.*, u.nome as cliente_nome, u.email as cliente_email
      FROM pedidos p
      LEFT JOIN usuarios u ON p.cliente_id = u.id
    `;
    const params = [];

    if (user.role === "cliente") {
      query += " WHERE p.cliente_id = ?";
      params.push(req.user.id);
    }

    query += " ORDER BY p.criado_em DESC";

    db.all(query, params, (err, pedidos) => {
      if (err) return res.status(500).json({ erro: "Erro ao buscar pedidos" });
      res.json({ sucesso: true, pedidos });
    });
  });
});

// Obter pedido por ID (com itens)
app.get("/api/pedidos/:id", autenticar, (req, res) => {
  db.get("SELECT role FROM usuarios WHERE id = ?", [req.user.id], (err, user) => {
    if (err || !user) return res.status(404).json({ erro: "Usuário não encontrado" });

    let query = "SELECT * FROM pedidos WHERE id = ?";
    const params = [req.params.id];

    if (user.role === "cliente") {
      query += " AND cliente_id = ?";
      params.push(req.user.id);
    }

    db.get(query, params, (err, pedido) => {
      if (err) return res.status(500).json({ erro: "Erro ao buscar pedido" });
      if (!pedido) return res.status(404).json({ erro: "Pedido não encontrado" });

      // Busca itens do pedido
      db.all(
        `SELECT ip.*, p.nome as produto_nome, p.descricao as produto_descricao
         FROM itens_pedido ip
         JOIN produtos p ON ip.produto_id = p.id
         WHERE ip.pedido_id = ?`,
        [pedido.id],
        (err, itens) => {
          if (err) return res.status(500).json({ erro: "Erro ao buscar itens" });
          
          pedido.itens = itens;
          res.json({ sucesso: true, pedido });
        }
      );
    });
  });
});

// Atualizar status do pedido (apenas funcionários/admin)
app.put("/api/pedidos/:id/status", autenticar, verificarRole(["funcionario", "admin"]), (req, res) => {
  const { status } = req.body;
  const statusPermitidos = ["pendente", "confirmado", "preparando", "saiu_entrega", "entregue", "cancelado"];
  
  if (!status || !statusPermitidos.includes(status)) {
    return res.status(400).json({ erro: "Status inválido" });
  }

  db.run(
    "UPDATE pedidos SET status = ?, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?",
    [status, req.params.id],
    (err) => {
      if (err) return res.status(500).json({ erro: "Erro ao atualizar status" });
      
      // Atualiza status da entrega também
      db.run(
        "UPDATE entregas SET status = ?, atualizado_em = CURRENT_TIMESTAMP WHERE pedido_id = ?",
        [status === "entregue" ? "entregue" : status === "saiu_entrega" ? "em_transito" : "aguardando", req.params.id],
        (err) => {
          if (err) console.error("Erro ao atualizar entrega:", err);
        }
      );
      
      res.json({ sucesso: true, mensagem: "Status atualizado!" });
    }
  );
});

// ========================================
// ROTAS DE ENTREGAS
// ========================================

// Listar entregas (funcionários veem todas, entregadores veem apenas as suas)
app.get("/api/entregas", autenticar, (req, res) => {
  db.get("SELECT role FROM usuarios WHERE id = ?", [req.user.id], (err, user) => {
    if (err || !user) return res.status(404).json({ erro: "Usuário não encontrado" });

    let query = `
      SELECT e.*, p.valor_total, p.status as pedido_status, u.nome as cliente_nome,
             ent.nome as entregador_nome
      FROM entregas e
      JOIN pedidos p ON e.pedido_id = p.id
      JOIN usuarios u ON p.cliente_id = u.id
      LEFT JOIN usuarios ent ON e.entregador_id = ent.id
    `;
    const params = [];

    if (user.role === "entregador") {
      query += " WHERE e.entregador_id = ?";
      params.push(req.user.id);
    }

    query += " ORDER BY e.criado_em DESC";

    db.all(query, params, (err, entregas) => {
      if (err) return res.status(500).json({ erro: "Erro ao buscar entregas" });
      res.json({ sucesso: true, entregas });
    });
  });
});

// Atribuir entregador a uma entrega (apenas funcionários/admin)
app.put("/api/entregas/:id/entregador", autenticar, verificarRole(["funcionario", "admin"]), (req, res) => {
  const { entregador_id } = req.body;
  db.run(
    "UPDATE entregas SET entregador_id = ?, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?",
    [entregador_id, req.params.id],
    (err) => {
      if (err) return res.status(500).json({ erro: "Erro ao atribuir entregador" });
      res.json({ sucesso: true, mensagem: "Entregador atribuído!" });
    }
  );
});

// Atualizar status da entrega
app.put("/api/entregas/:id/status", autenticar, (req, res) => {
  const { status } = req.body;
  const statusPermitidos = ["aguardando", "em_transito", "entregue", "cancelada"];
  
  if (!status || !statusPermitidos.includes(status)) {
    return res.status(400).json({ erro: "Status inválido" });
  }

  db.get("SELECT role FROM usuarios WHERE id = ?", [req.user.id], (err, user) => {
    if (err || !user) return res.status(404).json({ erro: "Usuário não encontrado" });

    let query = "UPDATE entregas SET status = ?, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?";
    const params = [status, req.params.id];

    // Entregadores só podem atualizar suas próprias entregas
    if (user.role === "entregador") {
      query += " AND entregador_id = ?";
      params.push(req.user.id);
    }

    db.run(query, params, (err) => {
      if (err) return res.status(500).json({ erro: "Erro ao atualizar status" });
      res.json({ sucesso: true, mensagem: "Status da entrega atualizado!" });
    });
  });
});

// ========================================
// ROTAS DE RELATÓRIOS (FUNCIONÁRIOS)
// ========================================

// Listar todos os usuários (apenas funcionários/admin)
app.get("/api/usuarios", autenticar, verificarRole(["funcionario", "admin"]), (req, res) => {
  db.all("SELECT id, nome, email, role, criado_em FROM usuarios ORDER BY nome", [], (err, usuarios) => {
    if (err) return res.status(500).json({ erro: "Erro ao buscar usuários" });
    res.json({ sucesso: true, usuarios });
  });
});

// Estatísticas gerais (apenas funcionários/admin)
app.get("/api/estatisticas", autenticar, verificarRole(["funcionario", "admin"]), (req, res) => {
  db.get("SELECT COUNT(*) as total FROM pedidos", [], (err, pedidos) => {
    if (err) return res.status(500).json({ erro: "Erro ao buscar estatísticas" });
    
    db.get("SELECT SUM(valor_total) as total FROM pedidos WHERE status = 'entregue'", [], (err, vendas) => {
      if (err) return res.status(500).json({ erro: "Erro ao buscar estatísticas" });
      
      db.get("SELECT COUNT(*) as total FROM produtos WHERE ativo = 1", [], (err, produtos) => {
        if (err) return res.status(500).json({ erro: "Erro ao buscar estatísticas" });
        
        db.get("SELECT COUNT(*) as total FROM pedidos WHERE status = 'pendente'", [], (err, pendentes) => {
          if (err) return res.status(500).json({ erro: "Erro ao buscar estatísticas" });
          
          db.get("SELECT COUNT(*) as total FROM pedidos WHERE status = 'saiu_entrega'", [], (err, em_entrega) => {
            if (err) return res.status(500).json({ erro: "Erro ao buscar estatísticas" });
            
            db.all("SELECT status, COUNT(*) as total FROM pedidos GROUP BY status", [], (err, statusCounts) => {
              if (err) return res.status(500).json({ erro: "Erro ao buscar estatísticas" });
              
              res.json({
                sucesso: true,
                estatisticas: {
                  total_pedidos: pedidos.total,
                  total_vendas: vendas.total || 0,
                  total_produtos: produtos.total,
                  pedidos_pendentes: pendentes.total,
                  em_entrega: em_entrega.total,
                  status_counts: statusCounts || []
                }
              });
            });
          });
        });
      });
    });
  });
});

// Criar usuário funcionário (apenas admin)
app.post("/api/usuarios/funcionario", autenticar, verificarRole(["admin"]), async (req, res) => {
  const { nome, email, senha, telefone, role } = req.body;
  if (!nome || !email || !senha) {
    return res.status(400).json({ erro: "Nome, email e senha são obrigatórios" });
  }

  const hash = await bcrypt.hash(senha, 12);
  const telefoneCriptografado = telefone ? encrypt(telefone) : null;
  const userRole = role || "funcionario";

  db.run(
    "INSERT INTO usuarios (nome, email, senha, telefone, role) VALUES (?, ?, ?, ?, ?)",
    [nome, email, hash, telefoneCriptografado, userRole],
    function(err) {
      if (err) {
        if (err.message.includes("UNIQUE"))
          return res.status(409).json({ erro: "Email já cadastrado!" });
        return res.status(500).json({ erro: "Erro ao criar usuário" });
      }
      res.json({ sucesso: true, mensagem: "Funcionário criado com sucesso!", id: this.lastID });
    }
  );
});

// Buscar produtos com filtro
app.get("/api/produtos/buscar", (req, res) => {
  const { busca, categoria } = req.query;
  let query = "SELECT * FROM produtos WHERE ativo = 1";
  const params = [];

  if (busca) {
    query += " AND (nome LIKE ? OR descricao LIKE ?)";
    const buscaTerm = `%${busca}%`;
    params.push(buscaTerm, buscaTerm);
  }

  if (categoria) {
    query += " AND categoria = ?";
    params.push(categoria);
  }

  query += " ORDER BY nome";

  db.all(query, params, (err, produtos) => {
    if (err) return res.status(500).json({ erro: "Erro ao buscar produtos" });
    res.json({ sucesso: true, produtos });
  });
});

// Listar categorias
app.get("/api/produtos/categorias", (req, res) => {
  db.all("SELECT DISTINCT categoria FROM produtos WHERE categoria IS NOT NULL AND categoria != '' AND ativo = 1", [], (err, categorias) => {
    if (err) return res.status(500).json({ erro: "Erro ao buscar categorias" });
    res.json({ sucesso: true, categorias: categorias.map(c => c.categoria) });
  });
});

// Buscar pedidos com filtro de status
app.get("/api/pedidos/filtrar", autenticar, (req, res) => {
  const { status } = req.query;
  
  db.get("SELECT role FROM usuarios WHERE id = ?", [req.user.id], (err, user) => {
    if (err || !user) return res.status(404).json({ erro: "Usuário não encontrado" });

    let query = `
      SELECT p.*, u.nome as cliente_nome, u.email as cliente_email
      FROM pedidos p
      LEFT JOIN usuarios u ON p.cliente_id = u.id
    `;
    const params = [];

    if (user.role === "cliente") {
      query += " WHERE p.cliente_id = ?";
      params.push(req.user.id);
      if (status) {
        query += " AND p.status = ?";
        params.push(status);
      }
    } else {
      if (status) {
        query += " WHERE p.status = ?";
        params.push(status);
      }
    }

    query += " ORDER BY p.criado_em DESC";

    db.all(query, params, (err, pedidos) => {
      if (err) return res.status(500).json({ erro: "Erro ao buscar pedidos" });
      res.json({ sucesso: true, pedidos });
    });
  });
});

// --- ROTA DE LOGOUT SEGURO ---
app.post("/api/logout", autenticar, (req, res) => {
  const authHeader = req.headers.authorization;
  const accessToken = authHeader.split(" ")[1];
  const { refreshToken } = req.body;

  // Decodifica o token para pegar a data de expiração
  jwt.verify(accessToken, process.env.JWT_SECRET, { ignoreExpiration: true }, (err, decoded) => {
    if (err) {
      // Mesmo se o token estiver expirado, ainda podemos fazer logout
      decoded = jwt.decode(accessToken);
    }

    const expiresAt = decoded.exp ? new Date(decoded.exp * 1000) : new Date(Date.now() + 15 * 60 * 1000);

    // Adiciona access token à blacklist
    db.run(
      "INSERT OR IGNORE INTO token_blacklist (token, expires_at) VALUES (?, ?)",
      [accessToken, expiresAt.toISOString()],
      (err) => {
        if (err) console.error("Erro ao adicionar token à blacklist:", err);
      }
    );

    // Se um refresh token foi fornecido, também bloqueia ele
    if (refreshToken) {
      // Remove refresh token do banco
      db.run("DELETE FROM refresh_tokens WHERE token = ?", [refreshToken], (err) => {
        if (err) console.error("Erro ao remover refresh token:", err);
      });

      // Adiciona refresh token à blacklist
      jwt.verify(refreshToken, process.env.JWT_SECRET, { ignoreExpiration: true }, (err, decoded) => {
        if (!err && decoded) {
          const refreshExpiresAt = decoded.exp ? new Date(decoded.exp * 1000) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
          db.run(
            "INSERT OR IGNORE INTO token_blacklist (token, expires_at) VALUES (?, ?)",
            [refreshToken, refreshExpiresAt.toISOString()],
            (err) => {
              if (err) console.error("Erro ao adicionar refresh token à blacklist:", err);
            }
          );
        }
      });
    }

    res.json({ sucesso: true, mensagem: "Logout realizado com sucesso! Tokens invalidados." });
  });
});

// --- INICIA O SERVIDOR ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🛒 SISTEMA DE MERCADINHO`);
  console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
  console.log("🔒 JWT e criptografia configurados!");
  console.log("🔄 Sistema de refresh tokens ativo!");
  console.log("🛡️  Blacklist de tokens configurada!");
  console.log("📦 Sistema de pedidos e entregas ativo!");
  console.log("👥 Sistema de roles (cliente, funcionário, admin) configurado!");
  console.log("✨ Sistema completo e funcionando!\n");
});
