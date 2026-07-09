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
exports.DatabaseManager = void 0;
const sqlite_1 = require("sqlite");
const sqlite3_1 = __importDefault(require("sqlite3"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
class DatabaseManager {
    static instance = null;
    db = null;
    dbPath;
    constructor(dbPath = "./snob.db") {
        this.dbPath = path.resolve(dbPath);
    }
    /**
     * Singleton accessor.
     */
    static getInstance(dbPath) {
        if (!DatabaseManager.instance) {
            DatabaseManager.instance = new DatabaseManager(dbPath);
        }
        return DatabaseManager.instance;
    }
    /**
     * Inicializa o banco de dados e cria as tabelas se necessário.
     */
    async initialize() {
        if (this.db) {
            return this.db;
        }
        // Garante que a pasta pai do banco existe
        const dir = path.dirname(this.dbPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        // Abre a conexão com o SQLite
        this.db = await (0, sqlite_1.open)({
            filename: this.dbPath,
            driver: sqlite3_1.default.Database
        });
        // Ativa suporte a chaves estrangeiras
        await this.db.run("PRAGMA foreign_keys = ON;");
        // Criação das tabelas estruturadas
        await this.createTables();
        return this.db;
    }
    /**
     * Retorna a conexão do banco de dados ativa.
     */
    getDb() {
        if (!this.db) {
            throw new Error("Database not initialized. Call initialize() first.");
        }
        return this.db;
    }
    /**
     * Fecha a conexão com o banco de dados.
     */
    async close() {
        if (this.db) {
            await this.db.close();
            this.db = null;
            DatabaseManager.instance = null;
        }
    }
    async createTables() {
        if (!this.db)
            return;
        // Tabela de Usuários
        await this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        phone_number TEXT UNIQUE NOT NULL,
        whatsapp_lid TEXT DEFAULT NULL,
        name TEXT,
        cefr_level TEXT DEFAULT 'A1',
        accent_preference TEXT DEFAULT 'US',
        daily_reminder_time TEXT DEFAULT '18:00:00',
        conversation_mode TEXT DEFAULT 'FREE_TALK',
        current_roleplay_context TEXT,
        diagnostic_step INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 0,
        message_count_since_eval INTEGER DEFAULT 0,
        study_plan TEXT DEFAULT NULL,
        weakest_pillar TEXT DEFAULT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);
        // Migrações manuais caso o banco de dados já exista com schema antigo
        try {
            const tableInfo = await this.db.all("PRAGMA table_info(users);");
            const columns = tableInfo.map((col) => col.name);
            if (!columns.includes("whatsapp_lid")) {
                console.log("[DB] Adicionando coluna whatsapp_lid na tabela users...");
                await this.db.exec("ALTER TABLE users ADD COLUMN whatsapp_lid TEXT DEFAULT NULL;");
            }
            if (!columns.includes("message_count_since_eval")) {
                console.log("[DB] Adicionando coluna message_count_since_eval na tabela users...");
                await this.db.exec("ALTER TABLE users ADD COLUMN message_count_since_eval INTEGER DEFAULT 0;");
            }
            if (!columns.includes("study_plan")) {
                console.log("[DB] Adicionando coluna study_plan na tabela users...");
                await this.db.exec("ALTER TABLE users ADD COLUMN study_plan TEXT DEFAULT NULL;");
            }
            if (!columns.includes("weakest_pillar")) {
                console.log("[DB] Adicionando coluna weakest_pillar na tabela users...");
                await this.db.exec("ALTER TABLE users ADD COLUMN weakest_pillar TEXT DEFAULT NULL;");
            }
        }
        catch (migrationErr) {
            console.error("[DB] Falha nas migrações manuais:", migrationErr);
        }
        // Tabela de Mensagens do Chat
        await this.db.exec(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        whatsapp_message_id TEXT UNIQUE,
        sender TEXT NOT NULL,
        message_type TEXT NOT NULL,
        content TEXT NOT NULL,
        audio_url TEXT,
        status TEXT DEFAULT 'pending',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);
        // Tabela de Rastreamento de Erros
        await this.db.exec(`
      CREATE TABLE IF NOT EXISTS user_errors (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        error_type TEXT NOT NULL,
        incorrect_input TEXT NOT NULL,
        corrected_output TEXT NOT NULL,
        explanation TEXT,
        occurrences INTEGER DEFAULT 1,
        last_seen TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(user_id, incorrect_input, error_type)
      );
    `);
    }
}
exports.DatabaseManager = DatabaseManager;
