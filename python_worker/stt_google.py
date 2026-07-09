import sys
import os
import speech_recognition as sr

def transcribe_audio(file_path):
    if not os.path.exists(file_path):
        print(f"Error: File not found at {file_path}", file=sys.stderr)
        sys.exit(1)
        
    r = sr.Recognizer()
    try:
        with sr.AudioFile(file_path) as source:
            audio_data = r.record(source)
        
        # Redireciona temporariamente o stdout para o stderr para evitar que
        # logs internos da biblioteca sujem a saída padrão de dados.
        old_stdout = sys.stdout
        sys.stdout = sys.stderr
        
        text = r.recognize_google(audio_data, language="en-US")
        
        # Restaura stdout e exibe apenas o texto limpo
        sys.stdout = old_stdout
        
        # Garante que pegamos apenas a última linha não vazia caso ainda printe algo
        clean_text = str(text).strip()
        print(clean_text)
        sys.exit(0)
    except sr.UnknownValueError:
        print("Error: Google Speech Recognition could not understand audio", file=sys.stderr)
        sys.exit(2)
    except sr.RequestError as e:
        print(f"Error: Could not request results; {e}", file=sys.stderr)
        sys.exit(3)
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        sys.exit(4)

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: py stt_google.py <path_to_wav>", file=sys.stderr)
        sys.exit(1)
    transcribe_audio(sys.argv[1])
