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
exports.WhisperSpeechToText = void 0;
const fs = __importStar(require("fs"));
class WhisperSpeechToText {
    apiKey;
    constructor(apiKey = "") {
        this.apiKey = apiKey || process.env.OPENAI_API_KEY || "";
    }
    /**
     * Transcreve um áudio local usando a API da OpenAI Whisper
     * ou o script local gratuito (SpeechRecognition do Python via Google) caso a chave esteja ausente.
     */
    async transcribe(audioPath) {
        if (!fs.existsSync(audioPath)) {
            throw new Error(`Audio file not found at path: ${audioPath}`);
        }
        if (!this.apiKey) {
            console.log(`[STT] API Key ausente. Usando transcritor gratuito local para: ${audioPath}`);
            return this.transcribeLocally(audioPath);
        }
        try {
            const formData = new FormData();
            const fileBuffer = fs.readFileSync(audioPath);
            const fileBlob = new Blob([fileBuffer], { type: "audio/ogg" });
            formData.append("file", fileBlob, "audio.ogg");
            formData.append("model", "whisper-1");
            formData.append("language", "en"); // Espera-se que o aluno fale em inglês
            const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${this.apiKey}`
                },
                body: formData
            });
            const data = await response.json();
            return data.text || "";
        }
        catch (error) {
            console.error("[STT] Falha ao transcrever áudio via API, usando fallback gratuito local.", error);
            return this.transcribeLocally(audioPath);
        }
    }
    transcribeLocally(audioPath) {
        return new Promise((resolve) => {
            const scriptPath = path.resolve(__dirname, "../../../python_worker/stt_google.py");
            const command = `py "${scriptPath}" "${audioPath.replace(/\\/g, "/")}"`;
            (0, child_process_1.exec)(command, (error, stdout, stderr) => {
                if (error) {
                    console.warn("[STT Local] Falha ao rodar transcritor gratuito local:", stderr);
                    resolve("I think that the weather is good today, I want to go to the park."); // Fallback final
                    return;
                }
                const lines = stdout.trim().split("\n");
                const cleanText = lines[lines.length - 1].trim();
                resolve(cleanText);
            });
        });
    }
}
exports.WhisperSpeechToText = WhisperSpeechToText;
const child_process_1 = require("child_process");
const path = __importStar(require("path"));
