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
exports.WhatsAppService = void 0;
const baileys_1 = __importStar(require("@whiskeysockets/baileys"));
const qrcode_terminal_1 = __importDefault(require("qrcode-terminal"));
const pino_1 = __importDefault(require("pino"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const ContentOrchestrator_1 = require("../orchestrator/ContentOrchestrator");
const MediaConverter_1 = require("../media/MediaConverter");
const MessageQueue_1 = require("./MessageQueue");
const UserRepository_1 = require("../db/UserRepository");
class WhatsAppService {
    static sentMessageIds = new Set();
    sock = null;
    orchestrator;
    converter;
    queue;
    userRepo;
    bootTime;
    sessionDir = "./session_auth";
    reconnectAttempts = 0;
    MAX_RECONNECT_ATTEMPTS = 10;
    qrCodeString = null;
    connectionStatus = "DISCONNECTED";
    statusMap = {
        2: "sent",
        3: "delivered",
        4: "read",
        5: "read"
    };
    constructor() {
        this.orchestrator = new ContentOrchestrator_1.ContentOrchestrator();
        this.converter = new MediaConverter_1.MediaConverter();
        this.queue = new MessageQueue_1.MessageQueue(this.orchestrator);
        this.userRepo = new UserRepository_1.UserRepository();
        this.bootTime = Date.now();
    }
    /**
     * Inicializa o cliente do WhatsApp e escuta conexões.
     */
    async start() {
        // Busca a versão mais recente do protocolo WA Web
        let version;
        try {
            const latest = await (0, baileys_1.fetchLatestBaileysVersion)();
            version = latest.version;
            console.log(`[WA] Versão WA Web: ${version.join(".")}, isLatest: ${latest.isLatest}`);
        }
        catch (err) {
            console.warn("[WA] Falha ao buscar versão, usando padrão da lib.");
        }
        const { state, saveCreds } = await (0, baileys_1.useMultiFileAuthState)(this.sessionDir);
        const silentLogger = (0, pino_1.default)({ level: "silent" });
        this.sock = (0, baileys_1.default)({
            version,
            auth: {
                creds: state.creds,
                keys: (0, baileys_1.makeCacheableSignalKeyStore)(state.keys, silentLogger)
            },
            printQRInTerminal: false,
            browser: baileys_1.Browsers.macOS("Chrome"),
            logger: silentLogger,
            connectTimeoutMs: 60000,
            defaultQueryTimeoutMs: 0,
            keepAliveIntervalMs: 25000,
            qrTimeout: 40000,
            syncFullHistory: false,
            shouldSyncHistoryMessage: () => true
        });
        this.queue.setSocket(this.sock);
        this.sock.ev.on("creds.update", saveCreds);
        // Eventos de conexão
        this.sock.ev.on("connection.update", (update) => {
            this.handleConnectionUpdate(update);
        });
        // Escuta novas mensagens
        this.sock.ev.on("messages.upsert", async (m) => {
            await this.handleMessagesUpsert(m);
        });
        // Confirmação de entrega (balãozinhos)
        this.sock.ev.on("messages.update", async (messages) => {
            await this.handleMessagesStatusUpdate(messages);
        });
    }
    /**
     * Desconecta o WhatsApp atual, remove as credenciais e reinicia para gerar novo QR Code.
     */
    async logout() {
        console.log("[WA] Solicitando logout manual do WhatsApp...");
        this.connectionStatus = "DISCONNECTED";
        this.qrCodeString = null;
        if (this.sock) {
            try {
                // O logout do Baileys fechará a conexão com código 401 (loggedOut).
                // Isso disparará automaticamente o connection.update, que limpa e reinicia o socket de forma segura.
                await this.sock.logout();
            }
            catch (err) {
                console.warn("[WA] Erro ao chamar sock.logout(), forçando encerramento...", err);
                try {
                    this.sock.end(undefined);
                    this.clearSession();
                    this.reconnectAttempts = 0;
                    await this.start();
                }
                catch (e) {
                    console.error("[WA] Erro ao reiniciar socket pós falha de logout:", e);
                }
            }
        }
        else {
            this.clearSession();
            this.reconnectAttempts = 0;
            await this.start();
        }
    }
    handleConnectionUpdate(update) {
        const { connection, lastDisconnect, qr } = update;
        if (connection === "connecting") {
            this.connectionStatus = "CONNECTING";
            console.log("[WA] Conectando ao WhatsApp...");
        }
        if (qr) {
            this.qrCodeString = qr;
            this.connectionStatus = "DISCONNECTED";
            console.log("\n🧐 Escaneie o QR Code abaixo com seu WhatsApp:\n");
            qrcode_terminal_1.default.generate(qr, { small: true });
        }
        if (connection === "close") {
            this.qrCodeString = null;
            this.connectionStatus = "DISCONNECTED";
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const isLoggedOut = statusCode === baileys_1.DisconnectReason.loggedOut;
            console.log(`[WA] Conexão fechada (código: ${statusCode}).`);
            if (isLoggedOut) {
                console.log("[WA] Sessão encerrada pelo WhatsApp. Limpando credenciais...");
                this.clearSession();
                this.reconnectAttempts = 0;
                this.scheduleReconnect();
                return;
            }
            // Reconexão com backoff exponencial
            if (this.reconnectAttempts < this.MAX_RECONNECT_ATTEMPTS) {
                this.scheduleReconnect();
            }
            else {
                console.error("[WA] Máximo de tentativas atingido. Limpando sessão e tentando do zero...");
                this.clearSession();
                this.reconnectAttempts = 0;
                this.scheduleReconnect();
            }
        }
        else if (connection === "open") {
            this.qrCodeString = null;
            this.connectionStatus = "CONNECTED";
            this.reconnectAttempts = 0;
            this.bootTime = Date.now();
            console.log("\n🚀 SNOB AI CONECTADO AO WHATSAPP!\n");
        }
    }
    scheduleReconnect() {
        this.reconnectAttempts++;
        const baseDelay = Math.min(2000 * Math.pow(2, this.reconnectAttempts - 1), 30000);
        const jitter = Math.random() * 2000;
        const delay = baseDelay + jitter;
        console.log(`[WA] Reconectando em ${(delay / 1000).toFixed(1)}s (tentativa ${this.reconnectAttempts}/${this.MAX_RECONNECT_ATTEMPTS})...`);
        setTimeout(() => this.start(), delay);
    }
    clearSession() {
        if (fs.existsSync(this.sessionDir)) {
            try {
                fs.rmSync(this.sessionDir, { recursive: true, force: true });
                console.log("[WA] Pasta de sessão de autenticação removida com sucesso.");
            }
            catch (err) {
                console.warn("[WA] Erro ao deletar pasta com rmSync, tentando deletar arquivos individuais:", err);
                try {
                    const files = fs.readdirSync(this.sessionDir);
                    for (const file of files) {
                        try {
                            fs.unlinkSync(path.join(this.sessionDir, file));
                        }
                        catch { /* ignore */ }
                    }
                }
                catch { }
            }
        }
    }
    async handleMessagesUpsert(m) {
        console.log(`[DEBUG] messages.upsert recebido. type=${m.type}, count=${m.messages?.length || 0}`);
        if (m.type !== "notify") {
            console.log(`[DEBUG] Ignorado: type="${m.type}" (esperava "notify")`);
            return;
        }
        for (const msg of m.messages) {
            console.log(`[DEBUG] Mensagem: fromMe=${msg.key?.fromMe}, remoteJid=${msg.key?.remoteJid}, pushName=${msg.pushName}, hasMessage=${!!msg.message}, stubType=${msg.messageStubType}`);
            if (!msg.message) {
                console.log(`[DEBUG] Filtrada: hasMessage=${!!msg.message}`);
                continue;
            }
            const from = msg.key.remoteJid;
            const user = this.sock?.user;
            const myJid = user?.id ? (0, baileys_1.jidNormalizedUser)(user.id) : "";
            const myLid = user?.lid ? (0, baileys_1.jidNormalizedUser)(user.lid) : "";
            const isSelfMessage = (myJid && (0, baileys_1.jidNormalizedUser)(from) === (0, baileys_1.jidNormalizedUser)(myJid)) ||
                (myLid && (0, baileys_1.jidNormalizedUser)(from) === (0, baileys_1.jidNormalizedUser)(myLid));
            const isSentByBot = msg.key.id ? WhatsAppService.sentMessageIds.has(msg.key.id) : false;
            if (msg.key.fromMe && (!isSelfMessage || isSentByBot)) {
                console.log(`[DEBUG] Filtrada: de mim mesma (fromMe=true, isSelfMessage=${isSelfMessage}, isSentByBot=${isSentByBot})`);
                continue;
            }
            // Ignora grupos e broadcasts — aceita @s.whatsapp.net e @lid (novo formato Baileys v7)
            if (from.endsWith("@g.us") || from.endsWith("@broadcast")) {
                console.log(`[DEBUG] Filtrada: grupo/broadcast: ${from}`);
                continue;
            }
            const messageTimestamp = (Number(msg.messageTimestamp) || 0) * 1000;
            const timeDiff = messageTimestamp - this.bootTime;
            console.log(`[DEBUG] Timestamps: msgTs=${messageTimestamp}, bootTime=${this.bootTime}, diff=${timeDiff}ms`);
            if (messageTimestamp < this.bootTime - 15000) {
                console.log(`[DEBUG] Filtrada: mensagem antiga (${timeDiff}ms antes do boot)`);
                continue;
            }
            if (msg.messageStubType) {
                console.log(`[DEBUG] Filtrada: stubType=${msg.messageStubType}`);
                continue;
            }
            const name = msg.pushName || "Student";
            console.log(`[DEBUG] ✅ Mensagem aceita de ${name} (${from}). Processando...`);
            try {
                await this.handleIncomingMessage(from, name, msg);
            }
            catch (err) {
                console.error(`❌ Erro ao processar mensagem de ${from}:`, err);
            }
        }
    }
    async handleMessagesStatusUpdate(messages) {
        for (const m of messages) {
            if (m.key?.id && m.update?.status) {
                const statusStr = this.statusMap[m.update.status];
                if (statusStr) {
                    try {
                        await this.userRepo.updateMessageStatus(m.key.id, statusStr);
                    }
                    catch { /* ignore */ }
                }
            }
        }
    }
    async handleIncomingMessage(jid, name, msg) {
        const messageContent = msg.message;
        const messageType = Object.keys(messageContent)[0];
        let altJid = msg.key.remoteJidAlt || msg.key.senderPn || null;
        if (altJid === jid)
            altJid = null;
        const user = await this.userRepo.getOrCreateUser(jid, name, altJid);
        let textInput = "";
        if (messageType === "conversation" || messageType === "extendedTextMessage") {
            textInput = messageContent.conversation
                || messageContent.extendedTextMessage?.text || "";
        }
        const isStartCmd = textInput.trim().toLowerCase() === "/start";
        if (!user.is_active && !isStartCmd)
            return;
        let isAudio = false;
        let tempOggPath = "";
        let tempWavPath = "";
        if (messageType === "audioMessage") {
            isAudio = true;
            console.log(`📥 Áudio recebido de ${name}`);
            const audioMessage = messageContent.audioMessage;
            const stream = await (0, baileys_1.downloadContentFromMessage)(audioMessage, "audio");
            let buffer = Buffer.from([]);
            for await (const chunk of stream) {
                buffer = Buffer.concat([buffer, chunk]);
            }
            const tempDir = path.resolve("./temp");
            if (!fs.existsSync(tempDir))
                fs.mkdirSync(tempDir, { recursive: true });
            const fileId = Date.now().toString();
            tempOggPath = path.join(tempDir, `${fileId}.ogg`);
            tempWavPath = path.join(tempDir, `${fileId}.wav`);
            fs.writeFileSync(tempOggPath, buffer);
            await this.converter.convertToWav(tempOggPath, tempWavPath);
            textInput = tempWavPath;
        }
        if (!textInput && !isAudio)
            return;
        this.queue.enqueue({
            jid, name, msg, isAudio, textInput, tempOggPath, tempWavPath
        });
    }
}
exports.WhatsAppService = WhatsAppService;
