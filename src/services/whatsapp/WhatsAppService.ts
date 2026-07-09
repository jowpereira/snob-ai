import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  downloadContentFromMessage,
  fetchLatestBaileysVersion,
  Browsers,
  WASocket,
  WAMessage,
  makeCacheableSignalKeyStore,
  jidNormalizedUser
} from "@whiskeysockets/baileys";
import qrcode from "qrcode-terminal";
import pino from "pino";
import * as fs from "fs";
import * as path from "path";
import { Boom } from "@hapi/boom";
import { ContentOrchestrator } from "../orchestrator/ContentOrchestrator";
import { MediaConverter } from "../media/MediaConverter";
import { MessageQueue } from "./MessageQueue";
import { UserRepository } from "../db/UserRepository";

export class WhatsAppService {
  public static sentMessageIds = new Set<string>();
  private sock: WASocket | null = null;
  private orchestrator: ContentOrchestrator;
  private converter: MediaConverter;
  private queue: MessageQueue;
  private userRepo: UserRepository;
  private bootTime: number;
  private sessionDir: string = "./session_auth";
  private reconnectAttempts: number = 0;
  private readonly MAX_RECONNECT_ATTEMPTS = 10;

  public qrCodeString: string | null = null;
  public connectionStatus: "CONNECTED" | "CONNECTING" | "DISCONNECTED" = "DISCONNECTED";

  private readonly statusMap: Record<number, "sent" | "delivered" | "read"> = {
    2: "sent",
    3: "delivered",
    4: "read",
    5: "read"
  };

  constructor() {
    this.orchestrator = new ContentOrchestrator();
    this.converter = new MediaConverter();
    this.queue = new MessageQueue(this.orchestrator);
    this.userRepo = new UserRepository();
    this.bootTime = Date.now();
  }

  /**
   * Inicializa o cliente do WhatsApp e escuta conexões.
   */
  public async start(): Promise<void> {
    // Busca a versão mais recente do protocolo WA Web
    let version: [number, number, number] | undefined;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
      console.log(`[WA] Versão WA Web: ${version.join(".")}, isLatest: ${latest.isLatest}`);
    } catch (err) {
      console.warn("[WA] Falha ao buscar versão, usando padrão da lib.");
    }

    const { state, saveCreds } = await useMultiFileAuthState(this.sessionDir);
    const silentLogger = pino({ level: "silent" }) as any;

    this.sock = makeWASocket({
      version,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, silentLogger)
      },
      printQRInTerminal: false,
      browser: Browsers.macOS("Chrome"),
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
  public async logout(): Promise<void> {
    console.log("[WA] Solicitando logout manual do WhatsApp...");
    this.connectionStatus = "DISCONNECTED";
    this.qrCodeString = null;
    
    if (this.sock) {
      try {
        // O logout do Baileys fechará a conexão com código 401 (loggedOut).
        // Isso disparará automaticamente o connection.update, que limpa e reinicia o socket de forma segura.
        await this.sock.logout();
      } catch (err) {
        console.warn("[WA] Erro ao chamar sock.logout(), forçando encerramento...", err);
        try { 
          this.sock.end(undefined);
          this.clearSession();
          this.reconnectAttempts = 0;
          await this.start();
        } catch (e) {
          console.error("[WA] Erro ao reiniciar socket pós falha de logout:", e);
        }
      }
    } else {
      this.clearSession();
      this.reconnectAttempts = 0;
      await this.start();
    }
  }

  private handleConnectionUpdate(update: any): void {
    const { connection, lastDisconnect, qr } = update;

    if (connection === "connecting") {
      this.connectionStatus = "CONNECTING";
      console.log("[WA] Conectando ao WhatsApp...");
    }

    if (qr) {
      this.qrCodeString = qr;
      this.connectionStatus = "DISCONNECTED";
      console.log("\n🧐 Escaneie o QR Code abaixo com seu WhatsApp:\n");
      qrcode.generate(qr, { small: true });
    }

    if (connection === "close") {
      this.qrCodeString = null;
      this.connectionStatus = "DISCONNECTED";
      const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
      const isLoggedOut = statusCode === DisconnectReason.loggedOut;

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
      } else {
        console.error("[WA] Máximo de tentativas atingido. Limpando sessão e tentando do zero...");
        this.clearSession();
        this.reconnectAttempts = 0;
        this.scheduleReconnect();
      }
    } else if (connection === "open") {
      this.qrCodeString = null;
      this.connectionStatus = "CONNECTED";
      this.reconnectAttempts = 0;
      this.bootTime = Date.now();
      console.log("\n🚀 SNOB AI CONECTADO AO WHATSAPP!\n");
    }
  }

  private scheduleReconnect(): void {
    this.reconnectAttempts++;
    const baseDelay = Math.min(2000 * Math.pow(2, this.reconnectAttempts - 1), 30000);
    const jitter = Math.random() * 2000;
    const delay = baseDelay + jitter;

    console.log(`[WA] Reconectando em ${(delay / 1000).toFixed(1)}s (tentativa ${this.reconnectAttempts}/${this.MAX_RECONNECT_ATTEMPTS})...`);
    setTimeout(() => this.start(), delay);
  }

  private clearSession(): void {
    if (fs.existsSync(this.sessionDir)) {
      try {
        fs.rmSync(this.sessionDir, { recursive: true, force: true });
        console.log("[WA] Pasta de sessão de autenticação removida com sucesso.");
      } catch (err) {
        console.warn("[WA] Erro ao deletar pasta com rmSync, tentando deletar arquivos individuais:", err);
        try {
          const files = fs.readdirSync(this.sessionDir);
          for (const file of files) {
            try { fs.unlinkSync(path.join(this.sessionDir, file)); } catch { /* ignore */ }
          }
        } catch {}
      }
    }
  }

  private async handleMessagesUpsert(m: any): Promise<void> {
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
      const from = msg.key.remoteJid!;
      const user = this.sock?.user;
      const myJid = user?.id ? jidNormalizedUser(user.id) : "";
      const myLid = (user as any)?.lid ? jidNormalizedUser((user as any).lid) : "";
      const isSelfMessage = 
        (myJid && jidNormalizedUser(from) === jidNormalizedUser(myJid)) ||
        (myLid && jidNormalizedUser(from) === jidNormalizedUser(myLid));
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
      } catch (err) {
        console.error(`❌ Erro ao processar mensagem de ${from}:`, err);
      }
    }
  }

  private async handleMessagesStatusUpdate(messages: any[]): Promise<void> {
    for (const m of messages) {
      if (m.key?.id && m.update?.status) {
        const statusStr = this.statusMap[m.update.status];
        if (statusStr) {
          try {
            await this.userRepo.updateMessageStatus(m.key.id, statusStr);
          } catch { /* ignore */ }
        }
      }
    }
  }

  private async handleIncomingMessage(
    jid: string, name: string, msg: WAMessage
  ): Promise<void> {
    const messageContent = msg.message!;
    const messageType = Object.keys(messageContent)[0];

    let altJid = (msg.key as any).remoteJidAlt || (msg.key as any).senderPn || null;
    if (altJid === jid) altJid = null;

    const user = await this.userRepo.getOrCreateUser(jid, name, altJid);

    let textInput = "";
    if (messageType === "conversation" || messageType === "extendedTextMessage") {
      textInput = messageContent.conversation
        || messageContent.extendedTextMessage?.text || "";
    }

    const isStartCmd = textInput.trim().toLowerCase() === "/start";
    if (!user.is_active && !isStartCmd) return;

    let isAudio = false;
    let tempOggPath = "";
    let tempWavPath = "";

    if (messageType === "audioMessage") {
      isAudio = true;
      console.log(`📥 Áudio recebido de ${name}`);

      const audioMessage = messageContent.audioMessage!;
      const stream = await downloadContentFromMessage(audioMessage, "audio");

      let buffer = Buffer.from([]);
      for await (const chunk of stream) {
        buffer = Buffer.concat([buffer, chunk]);
      }

      const tempDir = path.resolve("./temp");
      if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

      const fileId = Date.now().toString();
      tempOggPath = path.join(tempDir, `${fileId}.ogg`);
      tempWavPath = path.join(tempDir, `${fileId}.wav`);

      fs.writeFileSync(tempOggPath, buffer);
      await this.converter.convertToWav(tempOggPath, tempWavPath);
      textInput = tempWavPath;
    }

    if (!textInput && !isAudio) return;

    this.queue.enqueue({
      jid, name, msg, isAudio, textInput, tempOggPath, tempWavPath
    });
  }
}
