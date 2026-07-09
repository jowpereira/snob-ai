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
exports.PythonProsodyService = void 0;
const child_process_1 = require("child_process");
const path = __importStar(require("path"));
class PythonProsodyService {
    pythonScriptPath;
    constructor(scriptPath = "") {
        this.pythonScriptPath = scriptPath
            ? path.resolve(scriptPath)
            : path.resolve(__dirname, "../../../python_worker/analyzer.py");
    }
    /**
     * Invoca o script do Python para analisar prosódia e velocidade da fala.
     */
    async analyzeAudio(audioPath) {
        const absoluteAudioPath = path.resolve(audioPath);
        return new Promise((resolve) => {
            // Comando para invocar o interpretador chamando a classe do script (usando py no Windows)
            const command = `py -c "from python_worker.analyzer import ProsodyAnalyzer; import json; print(json.dumps(ProsodyAnalyzer('${absoluteAudioPath.replace(/\\/g, "/")}').analyze()))"`;
            (0, child_process_1.exec)(command, { cwd: path.resolve(__dirname, "../../../") }, (error, stdout, stderr) => {
                if (error) {
                    console.warn("[Prosody] Falha ao executar o analisador Python. Usando fallback de simulação.", stderr);
                    resolve(this.getFallbackMetrics());
                    return;
                }
                try {
                    const parsed = JSON.parse(stdout.trim());
                    resolve(parsed);
                }
                catch (parseError) {
                    console.warn("[Prosody] Falha ao decodificar JSON do script Python. Retornando mock.", parseError);
                    resolve(this.getFallbackMetrics());
                }
            });
        });
    }
    getFallbackMetrics() {
        return {
            mean_pitch_hz: 185.3,
            duration_seconds: 4.8,
            speech_rate_syllables_per_second: 3.1,
            hesitations_detected: 1,
            engine: "Fallback Node Mock"
        };
    }
}
exports.PythonProsodyService = PythonProsodyService;
