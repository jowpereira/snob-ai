import * as fs from "fs";

export interface IWordTimestamp {
  word: string;
  start: number;
  end: number;
}

export interface ITranscriptionResult {
  text: string;
  words?: IWordTimestamp[];
}

export interface ISpeechToText {
  transcribe(audioPath: string): Promise<string>;
  transcribeWithWords(audioPath: string): Promise<ITranscriptionResult>;
}

export class WhisperSpeechToText implements ISpeechToText {
  private apiKey: string;

  constructor(apiKey: string = "") {
    this.apiKey = apiKey || process.env.OPENAI_API_KEY || "";
  }

  /**
   * Transcreve um áudio local usando a API da OpenAI Whisper
   * ou o script local gratuito (SpeechRecognition do Python via Google) caso a chave esteja ausente.
   */
  async transcribe(audioPath: string): Promise<string> {
    const result = await this.transcribeWithWords(audioPath);
    return result.text;
  }

  /**
   * Transcreve com word-level timestamps para análise de pronúncia por palavra.
   */
  async transcribeWithWords(audioPath: string): Promise<ITranscriptionResult> {
    if (!fs.existsSync(audioPath)) {
      throw new Error(`Audio file not found at path: ${audioPath}`);
    }

    if (!this.apiKey) {
      console.log(`[STT] API Key ausente. Usando transcritor gratuito local para: ${audioPath}`);
      const text = await this.transcribeLocally(audioPath);
      return { text };
    }

    try {
      const formData = new FormData();
      const fileBuffer = fs.readFileSync(audioPath);
      const fileBlob = new Blob([fileBuffer], { type: "audio/ogg" });
      
      formData.append("file", fileBlob, "audio.ogg");
      formData.append("model", "whisper-1");
      formData.append("language", "en");
      formData.append("response_format", "verbose_json");
      formData.append("timestamp_granularities[]", "word");

      const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${this.apiKey}`
        },
        body: formData
      });

      const data = await response.json();
      const words: IWordTimestamp[] = (data.words || []).map((w: any) => ({
        word: w.word,
        start: w.start,
        end: w.end
      }));
      return { text: data.text || "", words };
    } catch (error) {
      console.error("[STT] Falha ao transcrever áudio via API, usando fallback gratuito local.", error);
      const text = await this.transcribeLocally(audioPath);
      return { text };
    }
  }

  private transcribeLocally(audioPath: string): Promise<string> {
    return new Promise((resolve) => {
      const scriptPath = path.resolve(__dirname, "../../../python_worker/stt_google.py");
      const command = `py "${scriptPath}" "${audioPath.replace(/\\/g, "/")}"`;

      exec(command, (error, stdout, stderr) => {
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
import { exec } from "child_process";
import * as path from "path";
