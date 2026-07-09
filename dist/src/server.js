"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv = __importStar(require("dotenv"));
dotenv.config();
const express_1 = __importDefault(require("express"));
const path = __importStar(require("path"));
const qrcode_1 = __importDefault(require("qrcode"));
const DatabaseManager_1 = require("./services/db/DatabaseManager");
const UserRepository_1 = require("./services/db/UserRepository");
const WhatsAppService_1 = require("./services/whatsapp/WhatsAppService");
class WebAdminServer {
    app;
    port;
    waService;
    userRepo = null;
    constructor() {
        this.app = (0, express_1.default)();
        this.port = Number(process.env.PORT) || 3000;
        this.waService = new WhatsAppService_1.WhatsAppService();
        this.configureMiddleware();
        this.configureRoutes();
    }
    configureMiddleware() {
        this.app.use(express_1.default.json());
        // Serve os arquivos estáticos do front-end na pasta public
        this.app.use(express_1.default.static(path.resolve(__dirname, "../public")));
    }
    configureRoutes() {
        // API: Retorna status da conexão e QR Code em imagem base64
        this.app.get("/api/status", async (req, res) => {
            try {
                let qrDataUrl = null;
                if (this.waService.qrCodeString) {
                    qrDataUrl = await qrcode_1.default.toDataURL(this.waService.qrCodeString);
                }
                res.json({
                    status: this.waService.connectionStatus,
                    qr: qrDataUrl
                });
            }
            catch (err) {
                res.status(500).json({ error: "Failed to generate QR data URL" });
            }
        });
        // API: Desconecta o WhatsApp atual e prepara para ler novo QR Code
        this.app.post("/api/logout", async (req, res) => {
            try {
                await this.waService.logout();
                res.json({ success: true, message: "Logged out and restarting..." });
            }
            catch (err) {
                res.status(500).json({ error: err.message });
            }
        });
        // API: Zerar banco de dados e sessão do WhatsApp
        this.app.post("/api/reset-db", async (req, res) => {
            try {
                console.log("[Server] Solicitado reset geral do banco e da conexão...");
                const db = DatabaseManager_1.DatabaseManager.getInstance().getDb();
                // Deleta os registros de todas as tabelas
                await db.run("DELETE FROM chat_messages");
                await db.run("DELETE FROM user_errors");
                await db.run("DELETE FROM users");
                console.log("[Server] Tabelas limpas com sucesso.");
                // Faz logout do WhatsApp e reinicia
                await this.waService.logout();
                res.json({ success: true, message: "Banco de dados zerado e sessão do WhatsApp reiniciada." });
            }
            catch (err) {
                console.error("[Server] Erro ao zerar banco:", err);
                res.status(500).json({ error: err.message });
            }
        });
        // API: Retorna todos os alunos cadastrados
        this.app.get("/api/users", async (req, res) => {
            try {
                if (!this.userRepo) {
                    this.userRepo = new UserRepository_1.UserRepository();
                }
                // Consulta todos os usuários cadastrados
                const db = DatabaseManager_1.DatabaseManager.getInstance().getDb();
                const users = await db.all("SELECT * FROM users ORDER BY created_at DESC");
                // Carrega os erros de cada um deles
                const usersWithErrors = await Promise.all(users.map(async (u) => {
                    const errors = await this.userRepo.getFrequentErrors(u.id, 10);
                    const messages = await this.userRepo.getRecentMessages(u.id, 20);
                    return { ...u, errors, messages };
                }));
                res.json(usersWithErrors);
            }
            catch (err) {
                res.status(500).json({ error: err.message });
            }
        });
    }
    async start() {
        try {
            // 1. Inicializa o banco de dados
            console.log("[Server] Inicializando Banco de Dados SQLite...");
            await DatabaseManager_1.DatabaseManager.getInstance().initialize();
            this.userRepo = new UserRepository_1.UserRepository();
            // 2. Conecta ao WhatsApp
            console.log("[Server] Iniciando cliente WhatsApp Baileys...");
            await this.waService.start();
            // 3. Liga o Servidor Express
            this.app.listen(this.port, () => {
                console.log(`\n=================================================`);
                console.log(`🖥️  SNOB AI DASHBOARD DISPONÍVEL EM:`);
                console.log(`👉 http://localhost:${this.port}`);
                console.log(`=================================================\n`);
            });
        }
        catch (err) {
            console.error("[Server] Erro crítico ao ligar o painel web:", err);
            process.exit(1);
        }
    }
}
// Inicializa o servidor web
const server = new WebAdminServer();
server.start();
