import { exec } from "child_process";
import * as path from "path";
import * as fs from "fs";

export interface IProsodyMetrics {
  mean_pitch_hz: number;
  duration_seconds: number;
  speech_rate_syllables_per_second: number;
  hesitations_detected: number;
  engine: string;
}

export interface IProsodyService {
  analyzeAudio(audioPath: string): Promise<IProsodyMetrics>;
}

export class PythonProsodyService implements IProsodyService {
  private pythonScriptPath: string;

  constructor(scriptPath: string = "") {
    this.pythonScriptPath = scriptPath 
      ? path.resolve(scriptPath) 
      : path.resolve(__dirname, "../../../python_worker/analyzer.py");
  }

  /**
   * Invoca o script do Python para analisar prosódia e velocidade da fala.
   */
  async analyzeAudio(audioPath: string): Promise<IProsodyMetrics> {
    const absoluteAudioPath = path.resolve(audioPath);

    return new Promise((resolve) => {
      // Comando para invocar o interpretador chamando a classe do script (usando py no Windows)
      const command = `py -c "from python_worker.analyzer import ProsodyAnalyzer; import json; print(json.dumps(ProsodyAnalyzer('${absoluteAudioPath.replace(/\\/g, "/")}').analyze()))"`;

      exec(command, { cwd: path.resolve(__dirname, "../../../") }, (error, stdout, stderr) => {
        if (error) {
          console.warn("[Prosody] Falha ao executar o analisador Python. Usando fallback de simulação.", stderr);
          resolve(this.getFallbackMetrics());
          return;
        }

        try {
          const parsed = JSON.parse(stdout.trim()) as IProsodyMetrics;
          resolve(parsed);
        } catch (parseError) {
          console.warn("[Prosody] Falha ao decodificar JSON do script Python. Retornando mock.", parseError);
          resolve(this.getFallbackMetrics());
        }
      });
    });
  }

  private getFallbackMetrics(): IProsodyMetrics {
    return {
      mean_pitch_hz: 185.3,
      duration_seconds: 4.8,
      speech_rate_syllables_per_second: 3.1,
      hesitations_detected: 1,
      engine: "Fallback Node Mock"
    };
  }
}
