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
exports.MediaConverter = void 0;
const child_process_1 = require("child_process");
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
class MediaConverter {
    /**
     * Converte um arquivo de áudio (geralmente .ogg do WhatsApp) para .wav (PCM 16kHz Mono)
     * que é o formato exigido pelo Whisper e pelo analisador científico.
     */
    async convertToWav(inputPath, outputPath) {
        const absoluteInput = path.resolve(inputPath);
        const absoluteOutput = path.resolve(outputPath);
        // Garante que o diretório de saída existe
        const outputDir = path.dirname(absoluteOutput);
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }
        return new Promise((resolve, reject) => {
            // Resolve o caminho do ffmpeg local no workspace se houver, caso contrário usa o comando global
            const localFFmpeg = path.resolve(__dirname, "../../../ffmpeg/ffmpeg.exe");
            const ffmpegBin = fs.existsSync(localFFmpeg) ? `"${localFFmpeg}"` : "ffmpeg";
            // Comando para rodar a conversão via FFmpeg
            const command = `${ffmpegBin} -y -i "${absoluteInput}" -ar 16000 -ac 1 -c:a pcm_s16le "${absoluteOutput}"`;
            (0, child_process_1.exec)(command, (error, stdout, stderr) => {
                if (error) {
                    console.error("[MediaConverter] Falha ao rodar FFmpeg:", stderr);
                    reject(new Error(`FFmpeg error: ${error.message}`));
                    return;
                }
                resolve(absoluteOutput);
            });
        });
    }
    /**
     * Converte um arquivo de áudio (WAV ou MP3) para .ogg (codec Opus)
     * que é o formato ideal exigido pelo WhatsApp para mensagens de voz (PTT).
     */
    async convertToOgg(inputPath, outputPath) {
        const absoluteInput = path.resolve(inputPath);
        const absoluteOutput = path.resolve(outputPath);
        const outputDir = path.dirname(absoluteOutput);
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }
        return new Promise((resolve, reject) => {
            const localFFmpeg = path.resolve(__dirname, "../../../ffmpeg/ffmpeg.exe");
            const ffmpegBin = fs.existsSync(localFFmpeg) ? `"${localFFmpeg}"` : "ffmpeg";
            const command = `${ffmpegBin} -y -i "${absoluteInput}" -c:a libopus -b:a 64k "${absoluteOutput}"`;
            (0, child_process_1.exec)(command, (error, stdout, stderr) => {
                if (error) {
                    console.error("[MediaConverter] Falha ao rodar FFmpeg para OGG:", stderr);
                    reject(new Error(`FFmpeg error: ${error.message}`));
                    return;
                }
                resolve(absoluteOutput);
            });
        });
    }
}
exports.MediaConverter = MediaConverter;
