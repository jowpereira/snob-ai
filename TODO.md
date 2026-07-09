# 📋 TODO List - Atividades de Desenvolvimento do Snob AI

Este cronograma de atividades está estruturado e dividido por grupos/times de desenvolvimento para facilitar a implementação do projeto, adicionando bibliotecas e integrações técnicas recomendadas.

---

## 🛠️ Grupo 1: Backend e Integrações (WhatsApp & Core API)

- [ ] **Configuração Inicial do Projeto**
  - [ ] Inicializar o repositório Git e a estrutura do projeto (Node.js/TS ou Python/FastAPI).
  - [ ] Configurar variáveis de ambiente (`.env.example`) incluindo chaves da OpenAI, ElevenLabs e credenciais de banco.
  - [ ] Configurar TypeScript, ESLint, Prettier e Docker local.
- [ ] **Integração com WhatsApp**
  - [ ] Configurar e testar a conexão com WhatsApp (utilizando biblioteca `Baileys` para controle total ou configurando Webhooks da API oficial do WhatsApp Cloud).
  - [ ] Implementar middleware para capturar mensagens de texto e baixar mídias de áudio (`.ogg`).
  - [ ] Criar gerenciador de arquivos temporários para armazenar arquivos recebidos e enviados (limpeza automática programada).
- [ ] **Desenvolvimento da Camada de Persistência**
  - [ ] Configurar conexão com o banco de dados (PostgreSQL/SQLite) utilizando Prisma ou SQLAlchemy.
  - [ ] Executar migrations para as tabelas `users`, `chat_messages` e `user_errors`.
  - [ ] Implementar repositórios de dados com lógica de janela deslizante (sliding window) para carregar histórico recente de mensagens.
- [ ] **Motor de Orquestração & Fila de Tarefas**
  - [ ] Configurar Redis com BullMQ (ou Celery para Python) para gerenciar o processamento assíncrono das interações e evitar timeouts de webhook.
  - [ ] Implementar fluxo de tentativas automáticas (retry logic) com backoff exponencial para chamadas externas de API.

---

## 🧠 Grupo 2: AI, NLP e Processamento de Áudio (Core Inteligência)

- [ ] **Pipeline de Transcrição (STT - Speech-to-Text)**
  - [ ] Integrar `fluent-ffmpeg` no Node.js (ou `pydub` no Python) para converter áudio `OGG` para `WAV` 16kHz mono.
  - [ ] Integrar com a API Whisper da OpenAI para converter fala em texto sem autocorreção.
- [ ] **Engenharia de Prompt & Persona do Bot**
  - [ ] Elaborar e testar o system prompt para a persona "Snob AI" (estilo requintado, sarcástico e gramaticalmente impecável).
  - [ ] Desenvolver validador gramatical utilizando *Structured Outputs* da OpenAI com o JSON Schema especificado.
  - [ ] Integrar o histórico de erros recorrentes do banco diretamente no prompt do LLM para forçar o aluno a praticar seus pontos fracos.
- [ ] **Serviço de Síntese de Voz (TTS - Text-to-Speech) de Baixa Latência**
  - [ ] Implementar cliente ElevenLabs usando WebSockets (para stream imediato de áudio).
  - [ ] Configurar parâmetros de latência: `optimize_streaming_latency=4` e modelo Flash v2.5.
  - [ ] Implementar cache de mídias para mensagens estáticas e saudações recorrentes em bucket S3/R2 ou disco local.
- [ ] **Métricas de Áudio e Prosódia (Python Worker)**
  - [ ] Criar um worker Python integrado ao projeto que utiliza a biblioteca `Parselmouth` (Praat wrapper).
  - [ ] Implementar algoritmo para extração de Pitch (F0), taxa de articulação (sílabas por segundo) e detecção de silêncios superiores a 0.5 segundos (hesitação).
  - [ ] Retornar estatísticas de prosódia estruturadas para o backend principal via gRPC, HTTP interno ou Redis.

---

## 📊 Grupo 3: Frontend e Visualização (Painel do Administrador & Relatórios)

- [ ] **Mockups e UI Design do Dashboard**
  - [ ] Desenvolver mockups de telas de evolução de fluência, gráficos de prosódia e erros gramaticais comuns.
- [ ] **Implementação do Front-end (Next.js / Vite)**
  - [ ] Criar dashboard moderno e responsivo (estilo Glassmorphism / Dark Mode).
  - [ ] Integrar gráficos de pizza (tipos de erros) e linha (evolução da taxa de articulação e pitch médio).
- [ ] **Mecanismo de Geração de Relatórios**
  - [ ] Desenvolver template HTML/CSS dinâmico para o relatório semanal de desempenho.
  - [ ] Criar script de renderização e exportação para PDF usando Puppeteer ou PDFKit.
  - [ ] Implementar envio automático do relatório semanal PDF para o WhatsApp do aluno.

---

## 🚀 Grupo 4: DevOps, Infraestrutura e Segurança

- [ ] **Infraestrutura em Nuvem (Cloud Setup)**
  - [ ] Configurar provisionamento do servidor principal (ex: Render, AWS EC2, Fly.io) e banco de dados gerenciado.
  - [ ] Configurar bucket Cloudflare R2 ou AWS S3 para armazenamento de longa duração dos áudios das conversas.
- [ ] **Conteinerização (Docker)**
  - [ ] Criar o `Dockerfile` otimizado para o serviço Node.js / Python.
  - [ ] Configurar `docker-compose.yml` local contendo a aplicação, PostgreSQL, Redis e worker de áudio.
- [ ] **Segurança e Privacidade de Dados**
  - [ ] Configurar certificados SSL/HTTPS no Gateway do Webhook para comunicação segura com o WhatsApp.
  - [ ] Implementar limitadores de taxa (Rate Limiting) e cotas de uso mensal de tokens e minutos de áudio para evitar custos excessivos de API.
- [ ] **CI/CD, Monitoramento e Benchmarking**
  - [ ] Configurar pipeline de deploy contínuo (GitHub Actions).
  - [ ] Integrar monitoramento de latência fim-a-fim para verificar se o tempo de resposta se mantém abaixo de 4 segundos.
  - [ ] Monitorar erros de API usando Sentry.
