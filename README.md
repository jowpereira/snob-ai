# 🧐 Snob AI - Seu Tutor de Inglês Ácido e Implacável no WhatsApp

> [!WARNING]
> **Aviso de Sensibilidade:** Este bot contém uma persona sarcástica, esnobe e de altíssimo padrão. Se você não aguenta críticas sinceras e puxões de orelha sobre sua pronúncia ou gramática, talvez o Duolingo seja mais adequado para você. 😉

---

## 📖 O que é o Snob AI?

O **Snob AI** é um tutor de conversação de inglês integrado diretamente ao WhatsApp. Ele foi desenhado para quem cansou de aplicativos infantis de repetição e busca atingir a fluência real através de conversas dinâmicas, correções em tempo real e análises profundas de pronúncia.

Ao contrário de outros bots amigáveis, o **Snob AI** adota uma persona refinada, exigente e levemente ácida. Ele não deixará passar nenhum erro de concordância, tempo verbal ou vício de linguagem. Se você falar de forma simplista, ele o desafiará a usar vocabulário mais sofisticado.

---

## 💬 Exemplo de Interação (A Persona em Ação)

> **Aluno:** *"I think that the weather is good today, I want to go to the park."*
>
> **Snob AI 🧐:** *"Oh, 'good'? How... elementary of you. Let's polish that dull vocabulary, shall we? You could say: 'The weather is absolutely splendid today, prompting me to visit the park.'*
>
> *By the way, you had a slight hesitation of 1.2 seconds before 'park'. Speak with conviction! Your grammar was correct, but your word choices are as flat as a weekday tea. Try repeating the sentence using 'splendid' in your next audio."*

---

## 🎯 Para que Serve?

1. **Destravar a Conversação (Speaking & Listening):** Prática fluida e diária por áudio e texto em um ambiente livre de julgamentos humanos, mas com exigência máxima.
2. **Correção Ativa e Gramática Implacável:** Cada frase enviada é analisada e devolvida com correções gramaticais precisas e alternativas elegantes de vocabulário.
3. **Análise de Prosódia & Pronúncia:** Análise detalhada da entonação, ritmo, pitch e pausas para aproximar a fala do aluno à de um nativo (via `Parselmouth`/`Praat` no backend).
4. **Simulação de Contextos Reais (Roleplay):** Treino direcionado para entrevistas de emprego, reuniões de negócios ou situações cotidianas desafiadoras.
5. **Gamificação e Evolução Contínua:** Sistema de nivelamento dinâmico (A1 a C2) que ajusta o tom e a complexidade do bot conforme você evolui.

---

## 🗺️ Fluxo de Funcionamento (Alto Nível)

O diagrama abaixo ilustra o ciclo de interação multimodal do usuário com o Snob AI:

```mermaid
graph TD
    %% Estilos de nós e conexões
    classDef userNode fill:#25D366,stroke:#128C7E,stroke-width:2px,color:#fff;
    classDef systemNode fill:#075E54,stroke:#054c44,stroke-width:2px,color:#fff;
    classDef aiNode fill:#4F46E5,stroke:#3730A3,stroke-width:2px,color:#fff;
    classDef dbNode fill:#F59E0B,stroke:#D97706,stroke-width:2px,color:#fff;

    %% Elementos do Fluxo
    User([Aluno no WhatsApp]) -->|Envia Texto/Áudio| Webhook[Webhook Gateway]
    Webhook --> Routing{Tipo de Input?}
    
    %% Ramificação de Áudio
    Routing -->|Áudio| STT[Whisper STT - Transcrição]
    STT --> AudioAnalysis[Análise de Prosódia - Parselmouth]
    AudioAnalysis --> NLP
    
    %% Ramificação de Texto
    Routing -->|Texto| NLP[Orquestrador de IA - GPT-4o]
    
    %% Processamento de IA e Dados
    NLP <--> DB[(Banco de Dados - SQLite/Postgres)]
    NLP --> Gramatica[Validação & Correção Gramatical]
    NLP --> Persona[Motor de Persona - Sarcasmo & Desafio]
    
    %% Geração de Resposta
    Gramatica --> OutGen[Gerador de Resposta]
    Persona --> OutGen
    OutGen --> TTS[Text-to-Speech - ElevenLabs WebSocket]
    TTS --> SendZap[Envio da Resposta no WhatsApp]
    SendZap --> User

    %% Aplicação das classes
    class User userNode;
    class Webhook,Routing,SendZap systemNode;
    class STT,AudioAnalysis,NLP,Gramatica,Persona,OutGen,TTS aiNode;
    class DB dbNode;
```

---

## 🧱 Arquitetura de Módulos Lógicos

O Snob AI foi concebido seguindo um padrão de arquitetura modular desacoplada:

```mermaid
graph LR
    subgraph Interface_WhatsApp [Camada de Comunicação]
        Baileys[Baileys / WhatsApp API]
        MediaHandler[Manipulador de Mídias]
    end

    subgraph Core_Orchestrator [Cérebro do Sistema]
        Queue[Fila de Mensagens - BullMQ]
        StateEngine[Máquina de Estados de Fluência]
        ContextManager[Gerenciador de Contexto]
    end

    subgraph AI_Processing_Layer [Camada de Inteligência Artificial]
        LLM[GPT-4o - Cognição & Persona]
        STT_Engine[Whisper - Transcrição]
        TTS_Engine[ElevenLabs - Voz Stream]
        Prosody[Python Worker - Parselmouth / Praat]
    end

    subgraph Persistence [Camada de Dados]
        Database[(PostgreSQL / SQLite)]
        Storage[(Object Storage - Áudios S3/R2)]
    end

    Interface_WhatsApp <--> Core_Orchestrator
    Core_Orchestrator <--> AI_Processing_Layer
    Core_Orchestrator <--> Persistence
```

---

## 🛠️ Tecnologias Recomendadas

* **Backend:** Node.js (TypeScript) ou Python (FastAPI) para lidar de forma assíncrona com os Webhooks.
* **Integração WhatsApp:** `Baileys` (biblioteca open-source autohospedada) ou `Official WhatsApp Cloud API`.
* **Transcrição (STT):** OpenAI Whisper (API ou execução local com `whisper.cpp` para corte de custos).
* **Análise de Prosódia:** `Parselmouth` (Python Wrapper para o software Praat) para extração de Pitch (F0) e Speech Rate.
* **Cognição & Correção:** OpenAI GPT-4o / Claude 3.5 Sonnet com *Structured Outputs* (JSON Schema).
* **Síntese de Voz (TTS):** ElevenLabs WebSocket API (Modelo Flash v2.5 / `optimize_streaming_latency=4` para baixíssima latência).
* **Banco de Dados:** PostgreSQL ou SQLite com suporte a JSON para armazenar histórico e erros recorrentes.
