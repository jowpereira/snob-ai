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
exports.UserRepository = void 0;
const DatabaseManager_1 = require("./DatabaseManager");
const crypto = __importStar(require("crypto"));
class UserRepository {
    dbManager;
    constructor() {
        this.dbManager = DatabaseManager_1.DatabaseManager.getInstance();
    }
    get db() {
        return this.dbManager.getDb();
    }
    /**
     * Obtém ou cria o usuário baseado no número do WhatsApp ou LID.
     */
    async getOrCreateUser(phoneOrLid, name = "Student", altLid = null) {
        const isLid = phoneOrLid.endsWith("@lid");
        const phoneNumber = isLid ? "" : phoneOrLid;
        const whatsappLid = isLid ? phoneOrLid : (altLid || null);
        // Tenta achar pelo número de telefone ou pelo LID
        let existing = await this.db.get("SELECT * FROM users WHERE (phone_number = ? AND phone_number != '') OR (whatsapp_lid = ? AND whatsapp_lid IS NOT NULL)", [phoneOrLid, phoneOrLid]);
        if (!existing && altLid) {
            existing = await this.db.get("SELECT * FROM users WHERE (phone_number = ? AND phone_number != '') OR (whatsapp_lid = ? AND whatsapp_lid IS NOT NULL)", [altLid, altLid]);
        }
        if (existing) {
            // Atualiza informações de JID/LID ausentes no registro existente
            let needsUpdate = false;
            if (whatsappLid && existing.whatsapp_lid !== whatsappLid) {
                existing.whatsapp_lid = whatsappLid;
                needsUpdate = true;
            }
            if (phoneNumber && existing.phone_number !== phoneNumber) {
                existing.phone_number = phoneNumber;
                needsUpdate = true;
            }
            if (needsUpdate) {
                await this.updateUser(existing);
            }
            return existing;
        }
        const newUser = {
            id: crypto.randomUUID(),
            phone_number: phoneNumber,
            whatsapp_lid: whatsappLid,
            name: name,
            cefr_level: "A1",
            accent_preference: "US",
            daily_reminder_time: "18:00:00",
            conversation_mode: "DIAGNOSTIC",
            current_roleplay_context: null,
            diagnostic_step: 1,
            is_active: 0,
            message_count_since_eval: 0,
            study_plan: null,
            weakest_pillar: null
        };
        await this.db.run(`INSERT INTO users (id, phone_number, whatsapp_lid, name, cefr_level, accent_preference, daily_reminder_time, conversation_mode, current_roleplay_context, diagnostic_step, is_active, message_count_since_eval, study_plan, weakest_pillar)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            newUser.id,
            newUser.phone_number,
            newUser.whatsapp_lid,
            newUser.name,
            newUser.cefr_level,
            newUser.accent_preference,
            newUser.daily_reminder_time,
            newUser.conversation_mode,
            newUser.current_roleplay_context,
            newUser.diagnostic_step,
            newUser.is_active,
            newUser.message_count_since_eval,
            newUser.study_plan,
            newUser.weakest_pillar
        ]);
        return newUser;
    }
    /**
     * Atualiza os campos de estado e preferências do usuário.
     */
    async updateUser(user) {
        await this.db.run(`UPDATE users SET 
        phone_number = ?,
        whatsapp_lid = ?,
        name = ?, 
        cefr_level = ?, 
        accent_preference = ?, 
        daily_reminder_time = ?, 
        conversation_mode = ?, 
        current_roleplay_context = ?, 
        diagnostic_step = ?,
        is_active = ?,
        message_count_since_eval = ?,
        study_plan = ?,
        weakest_pillar = ?
       WHERE id = ?`, [
            user.phone_number,
            user.whatsapp_lid,
            user.name,
            user.cefr_level,
            user.accent_preference,
            user.daily_reminder_time,
            user.conversation_mode,
            user.current_roleplay_context,
            user.diagnostic_step,
            user.is_active,
            user.message_count_since_eval,
            user.study_plan,
            user.weakest_pillar,
            user.id
        ]);
    }
    /**
     * Salva uma mensagem no histórico de chat.
     */
    async saveMessage(msg) {
        const id = msg.id || crypto.randomUUID();
        const whatsappMsgId = msg.whatsapp_message_id || null;
        const status = msg.status || "pending";
        await this.db.run(`INSERT INTO chat_messages (id, user_id, whatsapp_message_id, sender, message_type, content, audio_url, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [id, msg.user_id, whatsappMsgId, msg.sender, msg.message_type, msg.content, msg.audio_url || null, status]);
    }
    /**
     * Atualiza o status de leitura/entrega de uma mensagem baseando-se no ID do WhatsApp.
     */
    async updateMessageStatus(whatsappMsgId, status) {
        await this.db.run("UPDATE chat_messages SET status = ? WHERE whatsapp_message_id = ?", [status, whatsappMsgId]);
    }
    /**
     * Atualiza o ID do WhatsApp e o status de uma mensagem existente com base no seu ID interno (UUID).
     */
    async updateMessageWhatsAppId(messageId, whatsappMessageId, status = "sent") {
        await this.db.run("UPDATE chat_messages SET whatsapp_message_id = ?, status = ? WHERE id = ?", [whatsappMessageId, status, messageId]);
    }
    /**
     * Recupera o histórico recente (limite deslizante) de um usuário.
     */
    async getRecentMessages(userId, limit = 15) {
        const list = await this.db.all(`SELECT * FROM chat_messages 
       WHERE user_id = ? AND NOT (sender = 'bot' AND message_type = 'audio')
       ORDER BY created_at DESC, rowid DESC 
       LIMIT ?`, [userId, limit]);
        // Retorna as mensagens em ordem cronológica correta
        return list.reverse();
    }
    /**
     * Registra ou atualiza (Upsert) erros frequentes do aluno para revisão pedagógica.
     */
    async recordErrors(errors) {
        for (const error of errors) {
            const existing = await this.db.get("SELECT id, occurrences FROM user_errors WHERE user_id = ? AND incorrect_input = ? AND error_type = ?", [error.user_id, error.incorrect_input, error.error_type]);
            if (existing) {
                await this.db.run(`UPDATE user_errors SET 
            occurrences = occurrences + 1, 
            last_seen = CURRENT_TIMESTAMP, 
            corrected_output = ?, 
            explanation = ?
           WHERE id = ?`, [error.corrected_output, error.explanation, existing.id]);
            }
            else {
                const newId = crypto.randomUUID();
                await this.db.run(`INSERT INTO user_errors (id, user_id, error_type, incorrect_input, corrected_output, explanation, occurrences)
           VALUES (?, ?, ?, ?, ?, ?, 1)`, [newId, error.user_id, error.error_type, error.incorrect_input, error.corrected_output, error.explanation]);
            }
        }
    }
    /**
     * Retorna os erros mais recorrentes de um usuário específico.
     */
    async getFrequentErrors(userId, limit = 5) {
        return this.db.all(`SELECT * FROM user_errors 
       WHERE user_id = ? 
       ORDER BY occurrences DESC, last_seen DESC 
       LIMIT ?`, [userId, limit]);
    }
    /**
     * Identifica o pilar mais fraco (categoria de erro mais recorrente) do aluno.
     */
    async getWeakestPillar(userId) {
        const row = await this.db.get(`SELECT error_type, SUM(occurrences) as total 
       FROM user_errors 
       WHERE user_id = ? 
       GROUP BY error_type 
       ORDER BY total DESC 
       LIMIT 1`, [userId]);
        return row || null;
    }
}
exports.UserRepository = UserRepository;
