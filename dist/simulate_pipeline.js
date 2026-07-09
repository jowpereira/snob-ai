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
const dotenv = __importStar(require("dotenv"));
dotenv.config();
const SpeechToText_1 = require("./src/services/stt/SpeechToText");
const SarcasticTutorLLM_1 = require("./src/services/llm/SarcasticTutorLLM");
const TextToSpeech_1 = require("./src/services/tts/TextToSpeech");
const ProsodyService_1 = require("./src/services/audio/ProsodyService");
const path = __importStar(require("path"));
class SnobAIPipelineSimulator {
    stt;
    llm;
    tts;
    prosody;
    constructor() {
        // Inicializa os módulos de serviço (Mocks automáticos caso não haja chaves .env)
        this.stt = new SpeechToText_1.WhisperSpeechToText();
        this.llm = new SarcasticTutorLLM_1.SarcasticTutorLLM();
        this.tts = new TextToSpeech_1.ElevenLabsTextToSpeech();
        this.prosody = new ProsodyService_1.PythonProsodyService(path.resolve(__dirname, "./python_worker/analyzer.py"));
    }
    async runSimulation(fakeAudioName) {
        console.log(`\n============== SIMULANDO INTERAÇÃO: ${fakeAudioName.toUpperCase()} ==============`);
        // 1. Simula recepção e transcrição
        console.log("📥 [1] Recebendo áudio do WhatsApp...");
        const audioPath = `./temp/incoming_audio_${fakeAudioName}.ogg`;
        console.log("🎤 [2] Rodando transcrição (STT Whisper)...");
        const transcription = await this.stt.transcribe(audioPath);
        console.log(`📝 Transcrito: "${transcription}"`);
        // 2. Executa a análise de prosódia
        console.log("📊 [3] Rodando análise física de áudio (Pitch, Velocidade, Pausas)...");
        const voiceMetrics = await this.prosody.analyzeAudio(audioPath);
        console.log("📈 Métricas Extraídas:");
        console.log(`   - Pitch Médio: ${voiceMetrics.mean_pitch_hz} Hz`);
        console.log(`   - Velocidade: ${voiceMetrics.speech_rate_syllables_per_second} sílabas/seg`);
        console.log(`   - Hesitações detectadas: ${voiceMetrics.hesitations_detected}`);
        console.log(`   - Engine de áudio: ${voiceMetrics.engine}`);
        // 3. Processa na IA com Persona
        console.log("🧐 [4] Enviando ao cérebro (LLM GPT-4o / Llama)...");
        const aiResponse = await this.llm.evaluateSentence(transcription, "B1");
        console.log("\n💬 Retorno Estruturado da IA:");
        console.log(`   - Erros Detectados? ${aiResponse.has_errors ? "Sim" : "Não"}`);
        if (aiResponse.has_errors) {
            aiResponse.detected_errors.forEach((err, idx) => {
                console.log(`     [Erro ${idx + 1}] Parte: "${err.wrong_part}" | Categoria: ${err.error_category}`);
                console.log(`     [Explicação]: ${err.explanation}`);
            });
        }
        console.log(`   - Sentença Corrigida: "${aiResponse.corrected_sentence}"`);
        console.log(`   - Alternativa Esnobe: "${aiResponse.sophisticated_alternative}"`);
        console.log(`   - Comentário do Bot: "${aiResponse.sarcastic_bot_comment}"`);
        // 4. Gera voz do Bot
        console.log("\n🔊 [5] Sintetizando resposta em voz (TTS ElevenLabs)...");
        const botReplyText = aiResponse.corrected_sentence + " " + aiResponse.sophisticated_alternative;
        const botAudioFile = await this.tts.synthesize(botReplyText);
        console.log(`📤 [6] Áudio de resposta gerado pronto para envio: ${botAudioFile}`);
        console.log("===================================================================\n");
    }
}
// Execução imediata do simulador
async function start() {
    const simulator = new SnobAIPipelineSimulator();
    // Simulação 1: Erro gramatical / Vocabulário fraco
    await simulator.runSimulation("bad_grammar");
    // Simulação 2: Fala correta
    await simulator.runSimulation("correct");
}
start();
