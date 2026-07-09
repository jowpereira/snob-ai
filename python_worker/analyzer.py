import os
import random

# Tenta importar praat-parselmouth, senão usa mock para simulação
try:
    import parselmouth
    PARSELMOUTH_AVAILABLE = True
except ImportError:
    PARSELMOUTH_AVAILABLE = False


class ProsodyAnalyzer:
    """
    Analisa métricas físicas do áudio usando Parselmouth (Praat) ou simula em fallback.
    """

    def __init__(self, audio_path: str):
        self.audio_path = audio_path

    def analyze(self) -> dict:
        """
        Executa a análise de prosódia. Retorna Pitch médio, Taxa de Fala e Hesitações.
        """
        if not os.path.exists(self.audio_path) or not PARSELMOUTH_AVAILABLE:
            return self._generate_mock_metrics()

        try:
            # Carrega o áudio no Parselmouth
            sound = parselmouth.Sound(self.audio_path)
            
            # Extração de Pitch (Frequência Fundamental - F0)
            pitch = sound.to_pitch()
            pitch_values = pitch.selected_array['frequency']
            # Filtra frequências inválidas (zeros)
            valid_pitches = [p for p in pitch_values if p > 0]
            mean_pitch = sum(valid_pitches) / len(valid_pitches) if valid_pitches else 120.0

            # Duração total e simulação de contagem de sílabas para Speech Rate
            duration = sound.get_total_duration()
            
            # Detecção simples de hesitações baseada em intensidade (silêncios > 0.5s)
            intensity = sound.to_intensity()
            times = intensity.xs()
            intensities = intensity.values[0]
            silence_threshold = 50.0  # dB
            
            hesitations = 0
            in_silence = False
            silence_start = 0.0
            
            for t, val in zip(times, intensities):
                if val < silence_threshold:
                    if not in_silence:
                        in_silence = True
                        silence_start = t
                else:
                    if in_silence:
                        in_silence = False
                        if t - silence_start >= 0.5:
                            hesitations += 1

            # Speech rate simulado (sílabas por segundo)
            # Em produção, cruzaríamos com a transcrição do Whisper para obter a contagem real
            syllables_estimate = int(duration * 3.5)  
            speech_rate = round(syllables_estimate / duration, 2) if duration > 0 else 0.0

            return {
                "mean_pitch_hz": round(mean_pitch, 2),
                "duration_seconds": round(duration, 2),
                "speech_rate_syllables_per_second": speech_rate,
                "hesitations_detected": hesitations,
                "engine": "Parselmouth (Praat)"
            }
        except Exception as e:
            # Caso falte codecs ou o áudio esteja corrompido, gera mock realista
            return self._generate_mock_metrics(error=str(e))

    def _generate_mock_metrics(self, error: str = None) -> dict:
        """
        Fallback simulado caso a biblioteca Parselmouth não esteja instalada ou ocorra erro.
        """
        return {
            "mean_pitch_hz": round(random.uniform(110.0, 240.0), 2),
            "duration_seconds": 4.5,
            "speech_rate_syllables_per_second": round(random.uniform(2.5, 4.0), 2),
            "hesitations_detected": random.randint(0, 2),
            "engine": "Mock/Simulated" if not error else f"Mock (Error: {error})"
        }
