import * as dotenv from "dotenv";
dotenv.config();

import express from "express";
import * as path from "path";
import qrcode from "qrcode";
import { DatabaseManager } from "./services/db/DatabaseManager";
import { UserRepository } from "./services/db/UserRepository";
import { WhatsAppService } from "./services/whatsapp/WhatsAppService";

class WebAdminServer {
  private app: express.Application;
  private port: number;
  private waService: WhatsAppService;
  private userRepo: UserRepository | null = null;

  constructor() {
    this.app = express();
    this.port = Number(process.env.PORT) || 3000;
    this.waService = new WhatsAppService();

    this.configureMiddleware();
    this.configureRoutes();
  }

  private configureMiddleware(): void {
    this.app.use(express.json());
    // Serve os arquivos estáticos do front-end na pasta public
    this.app.use(express.static(path.resolve(__dirname, "../public")));
  }

  private configureRoutes(): void {
    // API: Retorna status da conexão e QR Code em imagem base64
    this.app.get("/api/status", async (req, res) => {
      try {
        let qrDataUrl: string | null = null;
        if (this.waService.qrCodeString) {
          qrDataUrl = await qrcode.toDataURL(this.waService.qrCodeString);
        }

        res.json({
          status: this.waService.connectionStatus,
          qr: qrDataUrl
        });
      } catch (err) {
        res.status(500).json({ error: "Failed to generate QR data URL" });
      }
    });

    // API: Desconecta o WhatsApp atual e prepara para ler novo QR Code
    this.app.post("/api/logout", async (req, res) => {
      try {
        await this.waService.logout();
        res.json({ success: true, message: "Logged out and restarting..." });
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    });

    // API: Zerar banco de dados e sessão do WhatsApp
    this.app.post("/api/reset-db", async (req, res) => {
      try {
        console.log("[Server] Solicitado reset geral do banco e da conexão...");
        const db = DatabaseManager.getInstance().getDb();
        
        // Deleta os registros de todas as tabelas
        await db.run("DELETE FROM chat_messages");
        await db.run("DELETE FROM user_errors");
        await db.run("DELETE FROM users");
        console.log("[Server] Tabelas limpas com sucesso.");

        // Faz logout do WhatsApp e reinicia
        await this.waService.logout();
        
        res.json({ success: true, message: "Banco de dados zerado e sessão do WhatsApp reiniciada." });
      } catch (err: any) {
        console.error("[Server] Erro ao zerar banco:", err);
        res.status(500).json({ error: err.message });
      }
    });

    // API: Retorna todos os alunos cadastrados
    this.app.get("/api/users", async (req, res) => {
      try {
        if (!this.userRepo) {
          this.userRepo = new UserRepository();
        }
        // Consulta todos os usuários cadastrados
        const db = DatabaseManager.getInstance().getDb();
        const users = await db.all("SELECT * FROM users ORDER BY created_at DESC");
        
        // Carrega os erros de cada um deles
        const usersWithErrors = await Promise.all(
          users.map(async (u) => {
            const errors = await this.userRepo!.getFrequentErrors(u.id, 10);
            const messages = await this.userRepo!.getRecentMessages(u.id, 20);
            return { ...u, errors, messages };
          })
        );

        res.json(usersWithErrors);
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    });
  }

  public async start(): Promise<void> {
    try {
      // 1. Inicializa o banco de dados
      console.log("[Server] Inicializando Banco de Dados SQLite...");
      await DatabaseManager.getInstance().initialize();
      this.userRepo = new UserRepository();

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
    } catch (err) {
      console.error("[Server] Erro crítico ao ligar o painel web:", err);
      process.exit(1);
    }
  }
}

// Inicializa o servidor web
const server = new WebAdminServer();
server.start();
