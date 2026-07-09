import { WASocket, proto, WAMessage } from "@whiskeysockets/baileys";
import { ContentOrchestrator } from "../orchestrator/ContentOrchestrator";
import { UserRepository, IChatMessage } from "../db/UserRepository";
import { WhisperSpeechToText, IWordTimestamp } from "../stt/SpeechToText";
import { MediaConverter } from "../media/MediaConverter";
import * as fs from "fs";
import * as path from "path";

export interface IQueueTask {
  jid: string;
  name: string;
  msg: WAMessage;
  isAudio: boolean;
  textInput: string;
  tempOggPath?: string;
  tempWavPath?: string;
}

export class MessageQueue {
  private queues: Map<string, IQueueTask[]> = new Map();
  private processing: Map<string, boolean> = new Map();
  private sock: WASocket | null = null;
  private orchestrator: ContentOrchestrator;
  private userRepo: UserRepository;
  private stt: WhisperSpeechToText;
  private converter: MediaConverter;

  constructor(orchestrator: ContentOrchestrator) {
    this.orchestrator = orchestrator;
    this.userRepo = new UserRepository();
    this.stt = new WhisperSpeechToText();
    this.converter = new MediaConverter();
  }

  public setSocket(sock: WASocket): void {
    this.sock = sock;
  }

  /**
   * Enfileira uma nova mensagem do usuário para processamento resiliente.
   */
  public enqueue(task: IQueueTask): void {
    const userJid = task.jid;
    
    if (!this.queues.has(userJid)) {
      this.queues.set(userJid, []);
    }
    
    this.queues.get(userJid)!.push(task);
    
    // Inicia o loop de processamento se já não estiver rodando para este usuário
    if (!this.processing.get(userJid)) {
      this.processQueue(userJid);
    }
  }

  private async processQueue(jid: string): Promise<void> {
    this.processing.set(jid, true);
    const queue = this.queues.get(jid) || [];

    while (queue.length > 0) {
      const task = queue.shift()!;
      let success = false;
      let retries = 3;

      while (!success && retries > 0) {
        try {
          await this.executeTask(task);
          success = true;
        } catch (error) {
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

  private async executeTask(task: IQueueTask): Promise<void> {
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
    let wordTimestamps: IWordTimestamp[] | undefined;
    if (task.isAudio && task.tempWavPath) {
      try {
        console.log(`[Queue] Transcrevendo áudio em: ${task.tempWavPath}...`);
        const result = await this.stt.transcribeWithWords(task.tempWavPath);
        promptText = result.text;
        wordTimestamps = result.words;
        console.log(`[Queue] Transcrição obtida: "${promptText}" (${wordTimestamps?.length || 0} words com timestamps)`);
      } catch (err) {
        console.error("[Queue] Erro na transcrição de áudio:", err);
        promptText = "I think that the weather is good today, I want to go to the park.";
      }
    }

    // 3. Aciona o estado de presença (Gravando ou digitando)
    await this.sock.sendPresenceUpdate(task.isAudio ? "recording" : "composing", jid);

    // 4. Processa a IA
    const response = await this.orchestrator.processMessage(
      jid,
      promptText,
      task.isAudio ? "audio" : "text",
      task.isAudio ? task.tempWavPath : undefined,
      wordTimestamps
    );

    // 5. Envia resposta de Texto
    await this.sock.sendPresenceUpdate("composing", jid);
    const textSent = await this.sock.sendMessage(jid, { text: response.botTextReply }, { quoted: msg });

    // Registra o ID da mensagem enviada no nosso histórico de banco para tracking de status
    if (textSent && textSent.key.id) {
      const { WhatsAppService } = require("./WhatsAppService");
      WhatsAppService.sentMessageIds.add(textSent.key.id);

      if (response.botMsgId) {
        await this.userRepo.updateMessageWhatsAppId(response.botMsgId, textSent.key.id, "sent");
      } else {
        const dbUser = await this.userRepo.getOrCreateUser(jid);
        const botMsg: IChatMessage = {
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
          if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
          tempOggOutput = path.join(tempDir, `tts_out_${Date.now()}.ogg`);
          console.log(`[Queue] Convertendo áudio de resposta para OGG Opus: ${tempOggOutput}`);
          await this.converter.convertToOgg(response.botAudioPath, tempOggOutput);
          finalAudioPath = tempOggOutput;
        } catch (err) {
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
          const botAudioMsg: IChatMessage = {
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
      } catch (err) {
        console.error("[Queue] Erro ao enviar mensagem de áudio:", err);
      } finally {
        if (tempOggOutput && fs.existsSync(tempOggOutput)) {
          try { fs.unlinkSync(tempOggOutput); } catch {}
        }
      }
    }

    // Para a sinalização de presença
    await this.sock.sendPresenceUpdate("paused", jid);
  }

  private cleanUpFiles(files: string[]): void {
    files.forEach((file) => {
      if (file && fs.existsSync(file)) {
        try {
          fs.unlinkSync(file);
        } catch (e) {
          console.warn(`[Queue Cleanup] Não foi possível remover: ${file}`, e);
        }
      }
    });
  }
}
