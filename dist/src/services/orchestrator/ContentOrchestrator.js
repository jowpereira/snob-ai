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
exports.ContentOrchestrator = void 0;
const UserRepository_1 = require("../db/UserRepository");
const UserStateMachine_1 = require("../education/UserStateMachine");
const ContextManager_1 = require("../llm/ContextManager");
const SarcasticTutorLLM_1 = require("../llm/SarcasticTutorLLM");
const TextToSpeech_1 = require("../tts/TextToSpeech");
const ProsodyService_1 = require("../audio/ProsodyService");
const crypto = __importStar(require("crypto"));
class ContentOrchestrator {
    userRepo;
    stateMachine;
    contextManager;
    llm;
    tts;
    prosodyService;
    constructor() {
        this.userRepo = new UserRepository_1.UserRepository();
        this.stateMachine = new UserStateMachine_1.UserStateMachine();
        this.contextManager = new ContextManager_1.ContextManager();
        this.llm = new SarcasticTutorLLM_1.SarcasticTutorLLM();
        this.tts = new TextToSpeech_1.ElevenLabsTextToSpeech();
        this.prosodyService = new ProsodyService_1.PythonProsodyService();
    }
    /**
     * Processa a mensagem de texto do aluno (ou transcrição de áudio) ponta-a-ponta.
     */
    /**
     * Processa a mensagem de texto do aluno (ou transcrição de áudio) ponta-a-ponta.
     */
    async processMessage(phoneNumber, messageText, messageType, audioWavPath) {
        // 1. Carrega ou cria o registro do usuário
        const user = await this.userRepo.getOrCreateUser(phoneNumber);
        const trimmedInput = messageText.trim().toLowerCase();
        const isCommand = messageText.trim().startsWith("/");
        let isUserMsgSaved = false;
        // Se não for comando e o bot já estiver ativo, salva a mensagem do usuário imediatamente
        // para garantir que respostas a testes de diagnóstico ou diálogos não sejam descartadas por retornos antecipados
        if (!isCommand && user.is_active) {
            const userMsg = {
                user_id: user.id,
                sender: "user",
                message_type: messageType,
                content: messageText
            };
            await this.userRepo.saveMessage(userMsg);
            isUserMsgSaved = true;
            // Incrementa contador se não estiver em diagnóstico
            if (user.conversation_mode !== "DIAGNOSTIC") {
                user.message_count_since_eval = (user.message_count_since_eval || 0) + 1;
                await this.userRepo.updateUser(user);
            }
        }
        // Gatekeeper: Ativação / Desativação do Bot por conversa
        if (trimmedInput === "/start") {
            user.is_active = 1;
            let greeting = "Ah, so you finally decided to learn. About time. Let's begin. Speak to me in English, and pray you don't commit any pedestrian errors. 🧐";
            // Se for um novo usuário iniciando o diagnóstico, já trazemos a primeira pergunta no greeting
            if (user.conversation_mode === "DIAGNOSTIC" && user.diagnostic_step === 1) {
                greeting = "Ah, so you finally decided to learn. About time. I will begin by evaluating your English level to see how much help you truly need.\n\n" +
                    `*Question 1/5:* ${UserStateMachine_1.UserStateMachine.DIAGNOSTIC_QUESTIONS[0]}`;
            }
            await this.userRepo.updateUser(user);
            const botMsgId = crypto.randomUUID();
            const botMsg = {
                id: botMsgId,
                user_id: user.id,
                sender: "bot",
                message_type: "text",
                content: greeting
            };
            await this.userRepo.saveMessage(botMsg);
            return { botTextReply: greeting, botMsgId };
        }
        if (trimmedInput === "/stop") {
            user.is_active = 0;
            await this.userRepo.updateUser(user);
            const farewell = "Dismissed. Go back to your flat, uninspired vocabulary. Let me know when you desire to rise above mediocrity. 😉";
            const botMsgId = crypto.randomUUID();
            const botMsg = {
                id: botMsgId,
                user_id: user.id,
                sender: "bot",
                message_type: "text",
                content: farewell
            };
            await this.userRepo.saveMessage(botMsg);
            return { botTextReply: farewell, botMsgId };
        }
        // Se o bot estiver inativo para este usuário, ignora totalmente
        if (!user.is_active) {
            return { botTextReply: "", isIgnored: true };
        }
        // 2. Processa comandos ou transições de estado na máquina de estados
        const transition = this.stateMachine.handleStateTransition(user, messageText);
        if (transition.botReply) {
            // O comando mudou o estado e gerou resposta direta (ex: "/roleplay" ou "/diagnostic")
            await this.userRepo.updateUser(user);
            const botMsgId = crypto.randomUUID();
            const botMsg = {
                id: botMsgId,
                user_id: user.id,
                sender: "bot",
                message_type: "text",
                content: transition.botReply
            };
            await this.userRepo.saveMessage(botMsg);
            let audioPath;
            if (messageType === "audio") {
                audioPath = await this.tts.synthesize(transition.botReply);
            }
            return {
                botTextReply: transition.botReply,
                botAudioPath: audioPath,
                botMsgId
            };
        }
        // 3. Turno normal de conversa: Salva a mensagem recebida do usuário (caso ainda não salva)
        if (!isUserMsgSaved) {
            const userMsg = {
                user_id: user.id,
                sender: "user",
                message_type: messageType,
                content: messageText
            };
            await this.userRepo.saveMessage(userMsg);
        }
        // 4. Carrega o contexto do banco de dados (histórico e erros recorrentes)
        const recentMessages = await this.userRepo.getRecentMessages(user.id, 15);
        const frequentErrors = await this.userRepo.getFrequentErrors(user.id, 5);
        // 5. Monta o prompt do sistema customizado
        const weakestPillar = await this.userRepo.getWeakestPillar(user.id);
        let systemPrompt = this.contextManager.buildSystemPrompt(user, frequentErrors, weakestPillar);
        // Substitui instruções se a máquina de estados exigir processamento especial (fim do teste diagnótico)
        if (transition.promptOverride) {
            systemPrompt = transition.promptOverride;
        }
        // 6. Envia as mensagens compiladas para o LLM
        const apiMessages = this.contextManager.compileMessageHistory(systemPrompt, recentMessages);
        let sentenceToEvaluate = messageText;
        if (messageType === "audio" && audioWavPath) {
            try {
                console.log(`[Orchestrator] Executando análise de prosódia para: ${audioWavPath}`);
                const prosody = await this.prosodyService.analyzeAudio(audioWavPath);
                console.log("[Orchestrator] Prosody metrics obtidas:", prosody);
                sentenceToEvaluate = `${messageText} [Audio Metrics - Speech Rate: ${prosody.speech_rate_syllables_per_second} syl/sec, Hesitations: ${prosody.hesitations_detected}, Pitch: ${prosody.mean_pitch_hz}Hz]`;
            }
            catch (err) {
                console.error("[Orchestrator] Falha ao rodar prosódia:", err);
            }
        }
        // Atualiza a última mensagem na história compilada com as métricas de prosódia se houver
        if (apiMessages.length > 0) {
            const lastMsg = apiMessages[apiMessages.length - 1];
            if (lastMsg.role === "user") {
                lastMsg.content = sentenceToEvaluate;
            }
        }
        // Força o LLM do OpenRouter passando o histórico completo para a thread
        const tutorResponse = await this.llm.evaluateSentence(sentenceToEvaluate, user.cefr_level, apiMessages);
        // 7. Se a IA retornou erros gramaticais/pronúncia, grava no banco de erros
        if (tutorResponse.has_errors && tutorResponse.detected_errors.length > 0) {
            const errorsToRecord = tutorResponse.detected_errors.map((err) => ({
                user_id: user.id,
                error_type: err.error_category,
                incorrect_input: err.wrong_part,
                corrected_output: tutorResponse.corrected_sentence,
                explanation: err.explanation
            }));
            await this.userRepo.recordErrors(errorsToRecord);
        }
        // 8. Se completou o diagnóstico, atualiza o nível CEFR, pilar fraco e plano de estudos inicial obtidos da resposta do bot
        let botResponseText = "";
        if (transition.promptOverride) {
            const diagResult = tutorResponse;
            if (diagResult.cefr_level) {
                user.cefr_level = diagResult.cefr_level.toUpperCase();
            }
            if (diagResult.weakest_pillar) {
                user.weakest_pillar = diagResult.weakest_pillar;
            }
            if (diagResult.study_plan) {
                user.study_plan = diagResult.study_plan;
            }
            await this.userRepo.updateUser(user);
            const emojiMap = {
                grammar: "📝 Gramática",
                vocabulary: "📖 Vocabulário",
                preposition: "🔗 Preposição",
                concordance: "🤝 Concordância",
                pronunciation: "🗣️ Pronúncia"
            };
            const pillarName = emojiMap[user.weakest_pillar || ""] || user.weakest_pillar || "Nenhum";
            const sarcasticComment = diagResult.sarcastic_bot_comment || diagResult.sarcastic_comment || "";
            botResponseText = `${sarcasticComment}\n\n📊 *Nível Inicial:* ${user.cefr_level}\n🎯 *Pilar de Foco:* ${pillarName}\n📚 *Plano de Estudos:* ${user.study_plan || "Não definido"}`;
        }
        else {
            await this.userRepo.updateUser(user);
        }
        // Avaliação Periódica: executa a cada 15 mensagens em modo conversacional
        let periodicEvalText = "";
        if (user.conversation_mode !== "DIAGNOSTIC" && user.message_count_since_eval >= 15) {
            console.log(`[Orchestrator] Disparando Avaliação Periódica para: ${user.name}`);
            try {
                const evalPrompt = `You are performing a periodic evaluation for the student named ${user.name}. 
Analyze the recent conversation history and their errors.
Determine:
1. Their current CEFR Level (A1, A2, B1, B2, C1, or C2).
2. Their weakest pillar ("grammar", "vocabulary", "preposition", "concordance", or "pronunciation").
3. A personalized study plan/direction in Portuguese (maximum 3 sentences) focusing on their weakest area.
4. A sarcastic/mocking evaluation comment in Portuguese addressing their general performance.

You MUST respond in JSON using EXACTLY this schema:
{
  "cefr_level": "string (A1-C2)",
  "weakest_pillar": "grammar"|"vocabulary"|"preposition"|"concordance"|"pronunciation",
  "study_plan": "string in PT-BR",
  "sarcastic_comment": "string in PT-BR"
}`;
                const evalMessages = [
                    { role: "system", content: evalPrompt },
                    ...apiMessages.slice(1) // Pega o histórico recente
                ];
                const evalResult = await this.llm.runPeriodicEvaluation(evalMessages);
                // Atualiza dados no banco
                user.cefr_level = evalResult.cefr_level;
                user.weakest_pillar = evalResult.weakest_pillar;
                user.study_plan = evalResult.study_plan;
                user.message_count_since_eval = 0; // Reseta
                await this.userRepo.updateUser(user);
                const emojiMap = {
                    grammar: "📝 Gramática",
                    vocabulary: "📖 Vocabulário",
                    preposition: "🔗 Preposição",
                    concordance: "🤝 Concordância",
                    pronunciation: "🗣️ Pronúncia"
                };
                const pillarName = emojiMap[evalResult.weakest_pillar] || evalResult.weakest_pillar;
                periodicEvalText = `\n\n📢 *AVALIAÇÃO DE DESEMPENHO PERIÓDICA!* 📢\n${evalResult.sarcastic_comment}\n\n📊 *Nível Atualizado:* ${evalResult.cefr_level}\n🎯 *Pilar de Foco:* ${pillarName}\n📚 *Plano de Estudos:* ${evalResult.study_plan}`;
            }
            catch (evalErr) {
                console.error("[Orchestrator] Erro na avaliação periódica:", evalErr);
            }
        }
        // Salva a resposta do bot na tabela de histórico
        if (!transition.promptOverride) {
            const correctionPart = tutorResponse.corrected_sentence ? `\n\n*Correction:* ${tutorResponse.corrected_sentence}` : "";
            botResponseText = `${tutorResponse.sarcastic_bot_comment}${correctionPart}${periodicEvalText}`;
        }
        const botMsgId = crypto.randomUUID();
        const botMsg = {
            id: botMsgId,
            user_id: user.id,
            sender: "bot",
            message_type: "text",
            content: botResponseText
        };
        await this.userRepo.saveMessage(botMsg);
        // 9. Gera resposta de voz (TTS) se for áudio
        let audioPath;
        if (messageType === "audio") {
            // O áudio deve ser sintetizado exclusivamente em inglês nativo (evitando ler trechos em português)
            const audioText = `Correction: ${tutorResponse.corrected_sentence}. Alternatively: ${tutorResponse.sophisticated_alternative}`;
            audioPath = await this.tts.synthesize(audioText);
        }
        return {
            botTextReply: botResponseText,
            botAudioPath: audioPath,
            cefrLevelUpdated: transition.promptOverride ? user.cefr_level : undefined,
            corrections: tutorResponse,
            botMsgId
        };
    }
}
exports.ContentOrchestrator = ContentOrchestrator;
