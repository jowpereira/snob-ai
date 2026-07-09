# 📝 Documento de Especificação Técnica: Snob AI

Este documento detalha os requisitos funcionais, não funcionais, arquitetura de dados, barramento de inteligência artificial e pipeline de voz do **Snob AI**, o tutor de inglês de alto padrão integrado ao WhatsApp.

---

## 1. Requisitos Funcionais (RF)

### Grupo A: Interface e Comunicação (WhatsApp)
* **RF01 - Recepção e Tratamento Multimodal:** O sistema deve receber e diferenciar mensagens de texto e áudio enviadas pelo usuário no WhatsApp.
  * **Critério de Aceite:** Mídias nos formatos `.ogg` (padrão WhatsApp), `.mp3` ou `.m4a` devem ser baixadas e convertidas com sucesso.
* **RF02 - Resposta em Áudio Ultra-realista (TTS):** Para cada interação por áudio do usuário, o bot deve responder com um áudio sintetizado em inglês nativo e sotaque adequado.
  * **Critério de Aceite:** O usuário pode configurar a voz e o sotaque digitando comandos como `/sotaque uk` (British) ou `/sotaque us` (American).
* **RF03 - Tradução de Emergência e Suporte em Português:** Se o aluno enviar um comando como `/traduzir [termo]` ou usar português em um momento de bloqueio, o bot deve dar a tradução e alternativas mais sofisticadas em inglês.
* **RF04 - Lembretes de Prática Diária (Push Notifications):** Disparo de mensagens cobrando o engajamento diário usando a persona esnobe.
  * **Critério de Aceite:** Configuração de horário preferencial (ex: 18:00). Caso o usuário ignore, a persona deve ser ainda mais sarcástica nas cobranças subsequentes.

### Grupo B: Inteligência Artificial & Processamento de Voz (AI & NLP)
* **RF05 - Transcrição de Áudio de Alta Precisão (STT):** O pipeline deve transcrever o áudio para texto, identificando a pronúncia exata e preservando eventuais erros gramaticais cometidos no áudio (sem auto-correção na transcrição).
* **RF06 - Análise de Pronúncia e Prosódia (Comparação de Áudio):** O sistema deve processar o arquivo de áudio do aluno extraindo métricas de ritmo, entonação e pitch para comparar com parâmetros nativos.
  * **Critério de Aceite:** Indicar anomalias textualmente (ex: *"Você alongou demais a vogal em 'sheet', soando perigosamente como outro termo..."*).
* **RF07 - Validador e Corretor Gramatical Estruturado (JSON Mode):** O input do aluno (transcrito ou texto) passará por análise de LLM. O bot gerará uma correção estruturada baseada em:
  1. *Versão Original*
  2. *Erros Identificados* (Classificados por severidade)
  3. *Versão Corrigida*
  4. *Versão "Snob" (Sofisticada)*
  5. *Explicação sarcástica e gramatical*
* **RF08 - Roleplays Situacionais Customizados:** Comando `/roleplay [tipo]` para iniciar simulações que exigem vocabulário específico (ex: entrevista técnica de programação, alfândega, restaurante fino, negociação de aumento de salário).

### Grupo C: Motor de Ensino e Análise de Dados
* **RF09 - Nivelamento Inicial Dinâmico:** Avaliação diagnóstica com 5 perguntas curtas baseadas no padrão CEFR (A1 a C2).
* **RF10 - Banco de Erros Recorrentes (Error Tracker):** Registro de erros frequentes de gramática e fonética para reintroduzi-los nos prompts subsequentes de conversação de modo a forçar o aprendizado.
* **RF11 - Relatório de Desempenho Semanal:** Geração automática e envio de sumários de evolução de vocabulário e prosódia em formato PDF.

---

## 2. Requisitos Não Funcionais (RNF)

### Grupo D: Desempenho, Escalabilidade e Custos
* **RNF01 - Latência Fim-a-Fim (Time-to-Response):** O ciclo completo para mensagens de áudio deve ocorrer em **menos de 4 segundos**.
  * Para atingir isso, deve-se adotar o modelo **ElevenLabs Reader/Flash** (como o Flash v2.5) e configurar o parâmetro `optimize_streaming_latency=3` ou `optimize_streaming_latency=4` (sem normalizador de texto para ganho de milissegundos).
* **RNF02 - Custo-Efetividade no Processamento:** 
  * Áudios curtos ou silêncios devem ser descartados localmente (via Node-VAD ou biblioteca similar de Voice Activity Detection).
  * O histórico de mensagens deve utilizar uma janela deslizante (sliding window) restrita a no máximo 15 mensagens no prompt do LLM para evitar consumo excessivo de tokens.
  * Cache local de áudio TTS de frases padrão geradas pelo bot (saudações, avisos de erro).

### Grupo E: Arquitetura de Software e Padrões de Design
* **RNF03 - Arquitetura de Fila Assíncrona (BullMQ + Redis):** Mensagens do WhatsApp Webhook devem ser inseridas em fila imediatamente para evitar timeouts de requisições HTTPS e lidar com picos de tráfego concorrente.
* **RNF04 - Abstração de Modelos (Design Pattern: Adapter):** Camadas de STT, TTS e LLM devem seguir contratos/interfaces bem definidas.
* **RNF05 - Isolamento de Contexto e Segurança:** Uso de SQLite (para ambiente de desenvolvimento local/pequena escala) ou PostgreSQL (produção). Os dados pessoais e histórico devem estar atrelados rigidamente ao número de celular (JID) do WhatsApp do usuário.

---

## 3. Integração Tecnológica e Ferramentas

### 🎤 Mapeamento de Prosódia & Pronúncia (Python/Parselmouth)
Para analisar a voz do usuário e compará-la ao padrão de nativos, o backend delegará a análise física do áudio a um worker Python especializado utilizando a biblioteca **Parselmouth** (wrapper do consagrado software científico de fonética **Praat**). 

O script extrairá:
1. **F0 (Frequência Fundamental - Pitch):** Para mapear curvas de entonação (perguntas vs. afirmações).
2. **Taxa de Articulação (Speech Rate):** Contagem de sílabas faladas por segundo de tempo de fala ativo.
3. **Pausas Excessivas (Hesitation):** Duração de silêncios superiores a 0.5s para medir a hesitação do aluno.

### 🤖 Validador Gramatical (JSON Schema para Structured Outputs)
Para garantir que as correções gramaticais sejam limpas e fáceis de tratar no backend, o LLM (GPT-4o) deve retornar uma estrutura baseada no seguinte JSON Schema:

```json
{
  "type": "object",
  "properties": {
    "has_errors": { "type": "boolean" },
    "detected_errors": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "wrong_part": { "type": "string" },
          "error_category": { "type": "string", "enum": ["grammar", "vocabulary", "preposition", "concordance", "pronunciation"] },
          "explanation": { "type": "string" }
        },
        "required": ["wrong_part", "error_category", "explanation"]
      }
    },
    "corrected_sentence": { "type": "string" },
    "sophisticated_alternative": { "type": "string" },
    "sarcastic_bot_comment": { "type": "string" }
  },
  "required": ["has_errors", "detected_errors", "corrected_sentence", "sophisticated_alternative", "sarcastic_bot_comment"]
}
```

---

## 4. Modelo de Dados Sugerido (Esquema SQL)

```sql
-- Cadastro de Usuários e Preferências
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(100),
    cefr_level VARCHAR(2) DEFAULT 'A1', -- A1, A2, B1, B2, C1, C2
    accent_preference VARCHAR(5) DEFAULT 'US', -- US, UK, AU
    daily_reminder_time TIME DEFAULT '18:00:00',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Histórico de Mensagens do Chat
CREATE TABLE chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    sender VARCHAR(10) NOT NULL, -- 'user' ou 'bot'
    message_type VARCHAR(10) NOT NULL, -- 'text' ou 'audio'
    content TEXT NOT NULL, -- Transcrição ou texto
    audio_url VARCHAR(255), -- Armazenamento S3/R2 do áudio
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Histórico de Erros Recorrentes (Para reforço pedagógico)
CREATE TABLE user_errors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    error_type VARCHAR(20) NOT NULL, -- 'pronunciation' ou 'grammar'
    incorrect_input TEXT NOT NULL,
    corrected_output TEXT NOT NULL,
    explanation TEXT,
    occurrences INT DEFAULT 1,
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## 5. Pipeline de Execução de Mensagens de Voz (Baixa Latência)

O fluxo abaixo descreve as etapas de otimização de rede e inteligência para garantir a melhor experiência:

```
[Áudio OGG no WhatsApp] 
        │
        ▼ (Conversão FFMPEG local no Node.js)
[Áudio WAV - 16kHz Mono]
        │
        ├─► [Processamento de Métricas Físicas no Worker Python via Parselmouth/Praat]
        ▼ (OpenAI Whisper API / Whisper.cpp local)
[Texto Transcrito]
        │
        ▼ (GPT-4o usando o prompt de Persona + Histórico de Mensagens e Erros)
[Orquestração LLM] ──► Retorna: JSON de Correção + Resposta em Inglês
        │
        ├─► [Persiste Erros e Histórico no PostgreSQL]
        ▼ (ElevenLabs WebSocket Streaming - Flash v2.5 / optimize_streaming_latency=4)
[Transmissão de Áudio Chunk-by-Chunk via Stream]
        │
        ▼ (Envio para o WhatsApp do Usuário via Webhook Gateway)
[Mensagem de Áudio Final Recebida pelo Usuário]
```
