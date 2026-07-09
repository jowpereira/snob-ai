import { exec } from "child_process";
import * as path from "path";
import * as fs from "fs";

export class MediaConverter {
  
  /**
   * Converte um arquivo de áudio (geralmente .ogg do WhatsApp) para .wav (PCM 16kHz Mono)
   * que é o formato exigido pelo Whisper e pelo analisador científico.
   */
  public async convertToWav(inputPath: string, outputPath: string): Promise<string> {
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

      exec(command, (error, stdout, stderr) => {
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
  public async convertToOgg(inputPath: string, outputPath: string): Promise<string> {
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

      exec(command, (error, stdout, stderr) => {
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
