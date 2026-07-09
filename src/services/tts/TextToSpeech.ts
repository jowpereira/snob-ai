import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import { exec } from "child_process";

export interface ITextToSpeech {
  synthesize(text: string, voiceId?: string): Promise<string>;
}

export class KokoroTextToSpeech implements ITextToSpeech {
  private cacheDir: string;
  private pythonScriptPath: string;

  constructor(cacheDir: string = "./cache/audio") {
    this.cacheDir = path.resolve(cacheDir);
    this.pythonScriptPath = path.resolve(__dirname, "../../../python_worker/tts_generator.py");

    if (!fs.existsSync(this.cacheDir)) {
      fs.mkdirSync(this.cacheDir, { recursive: true });
    }
  }

  /**
   * Gera áudio usando Kokoro-82M rodando offline em Python.
   */
  async synthesize(text: string, voice: string = "af_bella"): Promise<string> {
    const textHash = crypto.createHash("md5").update(text + voice).digest("hex");
    const cachedFilePath = path.join(this.cacheDir, `local_${textHash}.wav`);

    if (fs.existsSync(cachedFilePath)) {
      return cachedFilePath;
    }

    return new Promise((resolve) => {
      // Escapa aspas duplas no texto para evitar quebras de comando no shell
      const escapedText = text.replace(/"/g, '\\"');
      const command = `py "${this.pythonScriptPath}" "${escapedText}" "${cachedFilePath.replace(/\\/g, "/")}" "${voice}" "a"`;

      exec(command, { cwd: path.resolve(__dirname, "../../../") }, (error, stdout, stderr) => {
        if (error) {
          console.warn("[TTS Local] Falha ao rodar Kokoro local. Gerando mock dummy.", stderr);
          fs.writeFileSync(cachedFilePath, Buffer.from([0, 1, 2, 3])); // Fallback emergencial
        }
        resolve(cachedFilePath);
      });
    });
  }
}

export class ElevenLabsTextToSpeech implements ITextToSpeech {
  private apiKey: string;
  private cacheDir: string;
  private localTts: KokoroTextToSpeech;

  constructor(apiKey: string = "", cacheDir: string = "./cache/audio") {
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
  async synthesize(text: string, voiceId: string = "21m00Tcm4TlvDq8ikWAM"): Promise<string> {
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
        } else {
          console.warn(`[TTS] Google Translate retornou status ${response.status}. Usando fallback local...`);
        }
      } catch (err) {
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
    } catch (error) {
      console.error("[TTS] Erro na síntese ElevenLabs, usando fallback local com Kokoro.", error);
      return this.localTts.synthesize(text);
    }
  }
}
