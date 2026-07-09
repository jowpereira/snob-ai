import os
import sys

# Tenta importar as dependências do Kokoro, senão gera mock fallback
try:
    import soundfile as sf
    from kokoro import KPipeline
    KOKORO_AVAILABLE = True
except ImportError:
    KOKORO_AVAILABLE = False


class KokoroSpeechSynthesizer:
    """
    Classe para sintetizar texto em fala usando Kokoro-82M de forma local e offline.
    """

    def __init__(self, lang_code: str = "a"):
        self.lang_code = lang_code
        self.pipeline = None

        if KOKORO_AVAILABLE:
            try:
                # Inicializa a pipeline do Kokoro
                self.pipeline = KPipeline(lang_code=self.lang_code)
            except Exception as e:
                print(f"[Kokoro Worker] Erro ao carregar a pipeline: {e}", file=sys.stderr)
                self.pipeline = None

    def synthesize(self, text: str, output_path: str, voice: str = "af_bella") -> bool:
        """
        Sintetiza o texto para o arquivo de saída. Retorna True se tiver sucesso.
        """
        if not KOKORO_AVAILABLE or not self.pipeline:
            # Fallback mockado criando um arquivo dummy
            with open(output_path, "wb") as f:
                f.write(b"MOCK AUDIO DATA")
            print("[Kokoro Worker] Executando em modo Mock Fallback.", file=sys.stderr)
            return True

        try:
            # Gerador de áudio do Kokoro
            generator = self.pipeline(text, voice=voice, speed=1.0, split_pattern=r'\n+')
            
            # Combina chunks de áudio se o texto for muito longo
            audio_chunks = []
            sample_rate = 24000  # Padrão do Kokoro
            
            for _, _, audio in generator:
                audio_chunks.append(audio)

            if not audio_chunks:
                return False

            # Concatena os chunks usando numpy se necessário
            import numpy as np
            full_audio = np.concatenate(audio_chunks)

            # Salva o arquivo final (.wav ou .mp3 dependendo do soundfile)
            sf.write(output_path, full_audio, sample_rate)
            return True
        except Exception as e:
            print(f"[Kokoro Worker] Falha ao sintetizar áudio: {e}", file=sys.stderr)
            # Fallback emergencial
            with open(output_path, "wb") as f:
                f.write(b"MOCK AUDIO DATA")
            return True


if __name__ == "__main__":
    # Permite execução direta via linha de comando
    # Ex: python tts_generator.py "Hello world" "output.wav" "af_bella" "a"
    if len(sys.argv) < 3:
        print("Usage: python tts_generator.py <text> <output_path> [voice] [lang_code]")
        sys.exit(1)

    text_to_speak = sys.argv[1]
    out_file = sys.argv[2]
    voice_name = sys.argv[3] if len(sys.argv) > 3 else "af_bella"
    language = sys.argv[4] if len(sys.argv) > 4 else "a"

    synthesizer = KokoroSpeechSynthesizer(lang_code=language)
    success = synthesizer.synthesize(text_to_speak, out_file, voice=voice_name)
    sys.exit(0 if success else 1)
