import * as dotenv from "dotenv";
dotenv.config();

import { WhisperSpeechToText } from "./src/services/stt/SpeechToText";
import { SarcasticTutorLLM } from "./src/services/llm/SarcasticTutorLLM";
import { ElevenLabsTextToSpeech } from "./src/services/tts/TextToSpeech";
import { PythonProsodyService } from "./src/services/audio/ProsodyService";
import * as path from "path";

class SnobAIPipelineSimulator {
  private stt: WhisperSpeechToText;
  private llm: SarcasticTutorLLM;
  private tts: ElevenLabsTextToSpeech;
  private prosody: PythonProsodyService;

  constructor() {
    // Inicializa os módulos de serviço (Mocks automáticos caso não haja chaves .env)
    this.stt = new WhisperSpeechToText();
    this.llm = new SarcasticTutorLLM();
    this.tts = new ElevenLabsTextToSpeech();
    this.prosody = new PythonProsodyService(path.resolve(__dirname, "./python_worker/analyzer.py"));
  }

  async runSimulation(fakeAudioName: "bad_grammar" | "correct") {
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
