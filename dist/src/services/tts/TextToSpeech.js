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
exports.ElevenLabsTextToSpeech = exports.KokoroTextToSpeech = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const crypto = __importStar(require("crypto"));
const child_process_1 = require("child_process");
class KokoroTextToSpeech {
    cacheDir;
    pythonScriptPath;
    constructor(cacheDir = "./cache/audio") {
        this.cacheDir = path.resolve(cacheDir);
        this.pythonScriptPath = path.resolve(__dirname, "../../../python_worker/tts_generator.py");
        if (!fs.existsSync(this.cacheDir)) {
            fs.mkdirSync(this.cacheDir, { recursive: true });
        }
    }
    /**
     * Gera áudio usando Kokoro-82M rodando offline em Python.
     */
    async synthesize(text, voice = "af_bella") {
        const textHash = crypto.createHash("md5").update(text + voice).digest("hex");
        const cachedFilePath = path.join(this.cacheDir, `local_${textHash}.wav`);
        if (fs.existsSync(cachedFilePath)) {
            return cachedFilePath;
        }
        return new Promise((resolve) => {
            // Escapa aspas duplas no texto para evitar quebras de comando no shell
            const escapedText = text.replace(/"/g, '\\"');
            const command = `py "${this.pythonScriptPath}" "${escapedText}" "${cachedFilePath.replace(/\\/g, "/")}" "${voice}" "a"`;
            (0, child_process_1.exec)(command, { cwd: path.resolve(__dirname, "../../../") }, (error, stdout, stderr) => {
                if (error) {
                    console.warn("[TTS Local] Falha ao rodar Kokoro local. Gerando mock dummy.", stderr);
                    fs.writeFileSync(cachedFilePath, Buffer.from([0, 1, 2, 3])); // Fallback emergencial
                }
                resolve(cachedFilePath);
            });
        });
    }
}
exports.KokoroTextToSpeech = KokoroTextToSpeech;
class ElevenLabsTextToSpeech {
    apiKey;
    cacheDir;
    localTts;
    constructor(apiKey = "", cacheDir = "./cache/audio") {
        this.apiKey = apiKey || process.env.ELEVENLABS_API_KEY || "";
        this.cacheDir = path.resolve(cacheDir);
        this.localTts = new KokoroTextToSpeech(cacheDir);
        if (!fs.existsSync(this.cacheDir)) {
            fs.mkdirSync(this.cacheDir, { recursive: true });
        }
    }
    /**
     * Converte texto em fala usando a API da ElevenLabs
     * com fallback automático para Kokoro local (offline e de graça) caso não haja chave de API.
     */
    async synthesize(text, voiceId = "21m00Tcm4TlvDq8ikWAM") {
        const textHash = crypto.createHash("md5").update(text + voiceId).digest("hex");
        const cachedFilePath = path.join(this.cacheDir, `${textHash}.mp3`);
        // Verifica cache
        if (fs.existsSync(cachedFilePath)) {
            console.log(`[TTS] Áudio obtido do cache local: ${cachedFilePath}`);
            return cachedFilePath;
        }
        // Se a API Key da ElevenLabs estiver ausente, usa o Google Translate TTS gratuito e ilimitado
        if (!this.apiKey) {
            console.log("[TTS] API Key ElevenLabs ausente. Buscando áudio no Google Translate TTS (gratuito)...");
            try {
                const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=en&client=tw-ob&q=${encodeURIComponent(text)}`;
                const response = await fetch(url, {
                    headers: {
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/100.0.0.0 Safari/537.36"
                    }
                });
                if (response.ok) {
                    const audioBuffer = await response.arrayBuffer();
                    fs.writeFileSync(cachedFilePath, Buffer.from(audioBuffer));
                    console.log(`[TTS] Áudio de resposta gerado com sucesso via Google Translate: ${cachedFilePath}`);
                    return cachedFilePath;
                }
                else {
                    console.warn(`[TTS] Google Translate retornou status ${response.status}. Usando fallback local...`);
                }
            }
            catch (err) {
                console.error("[TTS] Falha ao conectar ao Google Translate TTS, usando fallback Kokoro local:", err);
            }
            return this.localTts.synthesize(text);
        }
        try {
            const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream?optimize_streaming_latency=4`, {
                method: "POST",
                headers: {
                    "xi-api-key": this.apiKey,
                    "Content-Type": "application/json",
                    "accept": "audio/mpeg"
                },
                body: JSON.stringify({
                    text: text,
                    model_id: "eleven_flash_2_5",
                    voice_settings: { stability: 0.75, similarity_boost: 0.75 }
                })
            });
            if (!response.ok) {
                throw new Error(`ElevenLabs API returned status code ${response.status}`);
            }
            const audioBuffer = await response.arrayBuffer();
            fs.writeFileSync(cachedFilePath, Buffer.from(audioBuffer));
            console.log(`[TTS] Novo áudio gerado e salvo em cache: ${cachedFilePath}`);
            return cachedFilePath;
        }
        catch (error) {
            console.error("[TTS] Erro na síntese ElevenLabs, usando fallback local com Kokoro.", error);
            return this.localTts.synthesize(text);
        }
    }
}
exports.ElevenLabsTextToSpeech = ElevenLabsTextToSpeech;
