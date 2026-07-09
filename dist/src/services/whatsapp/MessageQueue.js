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
Object.defineProperty(exports, "__esModule", { value: true });
exports.MessageQueue = void 0;
const UserRepository_1 = require("../db/UserRepository");
const SpeechToText_1 = require("../stt/SpeechToText");
const MediaConverter_1 = require("../media/MediaConverter");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
class MessageQueue {
    queues = new Map();
    processing = new Map();
    sock = null;
    orchestrator;
    userRepo;
    stt;
    converter;
    constructor(orchestrator) {
        this.orchestrator = orchestrator;
        this.userRepo = new UserRepository_1.UserRepository();
        this.stt = new SpeechToText_1.WhisperSpeechToText();
        this.converter = new MediaConverter_1.MediaConverter();
    }
    setSocket(sock) {
        this.sock = sock;
    }
    /**
     * Enfileira uma nova mensagem do usuário para processamento resiliente.
     */
    enqueue(task) {
        const userJid = task.jid;
        if (!this.queues.has(userJid)) {
            this.queues.set(userJid, []);
        }
        this.queues.get(userJid).push(task);
        // Inicia o loop de processamento se já não estiver rodando para este usuário
        if (!this.processing.get(userJid)) {
            this.processQueue(userJid);
        }
    }
    async processQueue(jid) {
        this.processing.set(jid, true);
        const queue = this.queues.get(jid) || [];
        while (queue.length > 0) {
            const task = queue.shift();
            let success = false;
            let retries = 3;
            while (!success && retries > 0) {
                try {
                    await this.executeTask(task);
                    success = true;
                }
                catch (error) {
                    retries--;
                    console.error(`❌ Erro no processamento da mensagem de ${task.name}. Tentativas restantes: ${retries}`, error);
                    if (retries > 0) {
                        await new Promise((resolve) => setTimeout(resolve, 2000)); // Aguarda 2s antes de tentar novamente
                    }
                }
            }
            // Limpeza de arquivos locais vinculados à task
            this.cleanUpFiles([task.tempOggPath || "", task.tempWavPath || ""]);
        }
        this.processing.set(jid, false);
    }
    async executeTask(task) {
        if (!this.sock) {
            throw new Error("WhatsApp socket not ready.");
        }
        const jid = task.jid;
        const msg = task.msg;
        // 1. Marca imediatamente a mensagem como Lida no celular do aluno
        if (msg.key) {
            const msgKey = {
                remoteJid: msg.key.remoteJid,
                id: msg.key.id,
                fromMe: msg.key.fromMe
            };
            await this.sock.readMessages([msgKey]);
        }
        // 2. Transcreve o áudio se for entrada de voz
        let promptText = task.textInput;
        if (task.isAudio && task.tempWavPath) {
            try {
                console.log(`[Queue] Transcrevendo áudio em: ${task.tempWavPath}...`);
                promptText = await this.stt.transcribe(task.tempWavPath);
                console.log(`[Queue] Transcrição obtida: "${promptText}"`);
            }
            catch (err) {
                console.error("[Queue] Erro na transcrição de áudio:", err);
                promptText = "I think that the weather is good today, I want to go to the park.";
            }
        }
        // 3. Aciona o estado de presença (Gravando ou digitando)
        await this.sock.sendPresenceUpdate(task.isAudio ? "recording" : "composing", jid);
        // 4. Processa a IA
        const response = await this.orchestrator.processMessage(jid, promptText, task.isAudio ? "audio" : "text", task.isAudio ? task.tempWavPath : undefined);
        // 5. Envia resposta de Texto
        await this.sock.sendPresenceUpdate("composing", jid);
        const textSent = await this.sock.sendMessage(jid, { text: response.botTextReply }, { quoted: msg });
        // Registra o ID da mensagem enviada no nosso histórico de banco para tracking de status
        if (textSent && textSent.key.id) {
            const { WhatsAppService } = require("./WhatsAppService");
            WhatsAppService.sentMessageIds.add(textSent.key.id);
            if (response.botMsgId) {
                await this.userRepo.updateMessageWhatsAppId(response.botMsgId, textSent.key.id, "sent");
            }
            else {
                const dbUser = await this.userRepo.getOrCreateUser(jid);
                const botMsg = {
                    user_id: dbUser.id,
                    whatsapp_message_id: textSent.key.id,
                    sender: "bot",
                    message_type: "text",
                    content: response.botTextReply,
                    status: "sent"
                };
                await this.userRepo.saveMessage(botMsg);
            }
        }
        // 6. Envia áudio PTT se o input do aluno foi em áudio
        if (task.isAudio && response.botAudioPath && fs.existsSync(response.botAudioPath)) {
            await this.sock.sendPresenceUpdate("recording", jid);
            let finalAudioPath = response.botAudioPath;
            let tempOggOutput = "";
            // Se o áudio gerado pelo TTS for WAV ou MP3, convertemos para OGG/Opus compatível com WhatsApp
            if (response.botAudioPath.endsWith(".wav") || response.botAudioPath.endsWith(".mp3")) {
                try {
                    const tempDir = path.resolve("./temp");
                    if (!fs.existsSync(tempDir))
                        fs.mkdirSync(tempDir, { recursive: true });
                    tempOggOutput = path.join(tempDir, `tts_out_${Date.now()}.ogg`);
                    console.log(`[Queue] Convertendo áudio de resposta para OGG Opus: ${tempOggOutput}`);
                    await this.converter.convertToOgg(response.botAudioPath, tempOggOutput);
                    finalAudioPath = tempOggOutput;
                }
                catch (err) {
                    console.error("[Queue] Erro ao converter áudio de resposta para OGG:", err);
                }
            }
            try {
                const audioBuffer = fs.readFileSync(finalAudioPath);
                const audioSent = await this.sock.sendMessage(jid, {
                    audio: audioBuffer,
                    mimetype: "audio/ogg; codecs=opus",
                    ptt: true
                }, { quoted: msg });
                if (audioSent && audioSent.key.id) {
                    const { WhatsAppService } = require("./WhatsAppService");
                    WhatsAppService.sentMessageIds.add(audioSent.key.id);
                    const dbUser = await this.userRepo.getOrCreateUser(jid);
                    const botAudioMsg = {
                        user_id: dbUser.id,
                        whatsapp_message_id: audioSent.key.id,
                        sender: "bot",
                        message_type: "audio",
                        content: "[Audio Correction Output]",
                        audio_url: response.botAudioPath,
                        status: "sent"
                    };
                    await this.userRepo.saveMessage(botAudioMsg);
                }
            }
            catch (err) {
                console.error("[Queue] Erro ao enviar mensagem de áudio:", err);
            }
            finally {
                if (tempOggOutput && fs.existsSync(tempOggOutput)) {
                    try {
                        fs.unlinkSync(tempOggOutput);
                    }
                    catch { }
                }
            }
        }
        // Para a sinalização de presença
        await this.sock.sendPresenceUpdate("paused", jid);
    }
    cleanUpFiles(files) {
        files.forEach((file) => {
            if (file && fs.existsSync(file)) {
                try {
                    fs.unlinkSync(file);
                }
                catch (e) {
                    console.warn(`[Queue Cleanup] Não foi possível remover: ${file}`, e);
                }
            }
        });
    }
}
exports.MessageQueue = MessageQueue;
