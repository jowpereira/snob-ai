export interface IDetectedError {
  wrong_part: string;
  error_category: "grammar" | "vocabulary" | "preposition" | "concordance" | "pronunciation";
  explanation: string;
}

export interface IPronunciationFocus {
  target_word: string;
  phonetic_ipa: string;
  phonetic_approx: string;
  common_br_mistake: string;
  drill_sentence: string;
}

export interface IStudyDirection {
  current_focus: "grammar" | "vocabulary" | "preposition" | "concordance" | "pronunciation";
  micro_task: string;
  why: string;
}

export interface ITutorResponse {
  has_errors: boolean;
  detected_errors: IDetectedError[];
  corrected_sentence: string;
  sophisticated_alternative: string;
  sarcastic_bot_comment: string;
  pronunciation_focus?: IPronunciationFocus;
  study_direction: IStudyDirection;
}

export interface ITutorLLM {
  evaluateSentence(sentence: string, userLevel: string): Promise<ITutorResponse>;
}

export class SarcasticTutorLLM implements ITutorLLM {
  private openRouterApiKey: string;
  private modelEndpoint: string;
  private cachedModels: string[] = [];
  private lastFetchedTime: number = 0;
  private readonly CACHE_TTL_MS = 60 * 60 * 1000; // 1 hora cache

  constructor(apiKey: string = "") {
    this.openRouterApiKey = (apiKey || process.env.OPENROUTER_API_KEY || "").trim();
    this.modelEndpoint = "https://openrouter.ai/api/v1/chat/completions";
  }

  /**
   * Obtém a lista atualizada de modelos gratuitos diretamente da API do OpenRouter.
   */
  private async fetchAvailableFreeModels(): Promise<string[]> {
    const now = Date.now();
    if (this.cachedModels.length > 0 && (now - this.lastFetchedTime) < this.CACHE_TTL_MS) {
      return this.cachedModels;
    }

    try {
      console.log("[LLM] Buscando lista atual de modelos gratuitos no OpenRouter...");
      const response = await fetch("https://openrouter.ai/api/v1/models");
      if (!response.ok) {
        throw new Error(`Erro HTTP ao buscar modelos: ${response.status}`);
      }
      const data = await response.json();
      if (!data || !Array.isArray(data.data)) {
        throw new Error("Resposta inválida do endpoint de modelos do OpenRouter");
      }

      // Filtra os IDs dos modelos que são gratuitos
      const freeModelIds: string[] = data.data
        .filter((model: any) => {
          const isFreePrice = Number(model.pricing?.prompt) === 0 && Number(model.pricing?.completion) === 0;
          return isFreePrice || model.id.endsWith(":free");
        })
        .map((model: any) => model.id);

      // Prioriza os melhores modelos gerais de chat com suporte a JSON / instrução
      const priorityModels = freeModelIds.filter(id => 
        id.includes("llama-3.3") || 
        id.includes("gemma-4") || 
        id.includes("llama-3.1") || 
        id.includes("llama-3.2") || 
        id.includes("qwen3")
      );

      const otherFreeModels = freeModelIds.filter(id => !priorityModels.includes(id));

      // Ordena: Prioritários -> Outros -> wildcard 'openrouter/free'
      const orderedModels = [
        ...priorityModels,
        ...otherFreeModels,
        "openrouter/free"
      ];

      // Remove duplicados e remove o próprio wildcard se já estiver adicionado, deixando-o por último
      const uniqueModels = Array.from(new Set(orderedModels.filter(id => id !== "openrouter/free")));
      uniqueModels.push("openrouter/free");

      this.cachedModels = uniqueModels;
      this.lastFetchedTime = now;
      console.log(`[LLM] Roteador dinâmico de modelos gratuitos carregado: ${this.cachedModels.length} modelos em cache. Principais: ${this.cachedModels.slice(0, 5).join(", ")}`);
      return this.cachedModels;
    } catch (err) {
      console.warn("[LLM] Falha ao listar modelos dinamicamente. Usando fallbacks estáticos.", err);
      // Fallback estático caso a chamada de rede falhe
      return [
        "meta-llama/llama-3.3-70b-instruct:free",
        "google/gemma-4-31b-it:free",
        "meta-llama/llama-3.2-3b-instruct:free",
        "qwen/qwen3-coder:free",
        "openrouter/free"
      ];
    }
  }

  /**
   * Avalia a sentença do aluno simulando a API do OpenRouter
   * ou chamando-a de verdade se houver API key configurada.
   */
  async evaluateSentence(sentence: string, userLevel: string = "B1", apiMessages?: any[]): Promise<ITutorResponse> {
    if (!this.openRouterApiKey) {
      return this.generateMockResponse(sentence, userLevel);
    }

    const modelsToTry = await this.fetchAvailableFreeModels();
    let lastError: any = null;

    for (const model of modelsToTry) {
      try {
        console.log(`[LLM] Calling OpenRouter with model: ${model}`);
        const response = await fetch(this.modelEndpoint, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${this.openRouterApiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://github.com/snob-ai",
            "X-Title": "Arnaldo's Bot"
          },
          body: JSON.stringify({
            model: model,
            response_format: { type: "json_object" },
            messages: apiMessages || [
              {
                role: "system",
                content: this.getSystemPrompt(userLevel)
              },
              {
                role: "user",
                content: `Analyze this sentence: "${sentence}"`
              }
            ]
          })
        });

        const data = await response.json();
        if (!response.ok || !data.choices || data.choices.length === 0) {
          console.warn(`[OpenRouter Warning with model ${model}]:`, data);
          const errMsg = data.error?.message || `Invalid response structure for model ${model}`;
          throw new Error(errMsg);
        }
        let rawText = data.choices[0].message.content || "";
        rawText = rawText.trim();
        if (rawText.startsWith("```json")) {
          rawText = rawText.substring(7);
        } else if (rawText.startsWith("```")) {
          rawText = rawText.substring(3);
        }
        if (rawText.endsWith("```")) {
          rawText = rawText.substring(0, rawText.length - 3);
        }
        rawText = rawText.trim();

        const parsed = JSON.parse(rawText) as ITutorResponse;
        console.log(`[LLM] Success with model: ${model}`);
        return parsed;
      } catch (error) {
        lastError = error;
        console.warn(`[LLM] Model ${model} failed. Trying next... Error:`, error);
      }
    }

    console.error("All OpenRouter models failed. Throwing error...", lastError);
    throw new Error(`Todos os modelos gratuitos do OpenRouter falharam ao processar a requisição. Último erro: ${lastError?.message || lastError}`);
  }

  /**
   * Executa a avaliação de desempenho periódica baseada no histórico de conversas do aluno.
   */
  public async runPeriodicEvaluation(apiMessages: any[]): Promise<{ cefr_level: string; weakest_pillar: string; study_plan: string; sarcastic_comment: string }> {
    if (!this.openRouterApiKey) {
      return {
        cefr_level: "B1",
        weakest_pillar: "preposition",
        study_plan: "Você precisa parar de confundir 'in', 'on' e 'at'. Pratique descrevendo locais físicos e datas com essas preposições.",
        sarcastic_comment: "Sua performance foi... tolerável. Você conseguiu subir de nível, milagrosamente."
      };
    }

    const modelsToTry = await this.fetchAvailableFreeModels();
    let lastError: any = null;

    for (const model of modelsToTry) {
      try {
        console.log(`[LLM] Rodando Avaliação Periódica com modelo: ${model}`);
        const response = await fetch(this.modelEndpoint, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${this.openRouterApiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://github.com/snob-ai",
            "X-Title": "Arnaldo's Bot"
          },
          body: JSON.stringify({
            model: model,
            response_format: { type: "json_object" },
            messages: apiMessages
          })
        });

        const data = await response.json();
        if (!response.ok || !data.choices || data.choices.length === 0) {
          console.warn(`[OpenRouter Warning with model ${model} in eval]:`, data);
          const errMsg = data.error?.message || `Invalid response structure for model ${model}`;
          throw new Error(errMsg);
        }
        let rawText = data.choices[0].message.content || "";
        rawText = rawText.trim();
        if (rawText.startsWith("```json")) {
          rawText = rawText.substring(7);
        } else if (rawText.startsWith("```")) {
          rawText = rawText.substring(3);
        }
        if (rawText.endsWith("```")) {
          rawText = rawText.substring(0, rawText.length - 3);
        }
        rawText = rawText.trim();

        const parsed = JSON.parse(rawText) as { cefr_level: string; weakest_pillar: string; study_plan: string; sarcastic_comment: string };
        return parsed;
      } catch (error) {
        lastError = error;
        console.warn(`[LLM] Periodic eval failed with model ${model}. Trying next...`, error);
      }
    }

    console.error("All OpenRouter models failed for periodic evaluation. Throwing error...", lastError);
    throw new Error(`Todos os modelos gratuitos do OpenRouter falharam na avaliação periódica. Último erro: ${lastError?.message || lastError}`);
  }

  private getSystemPrompt(userLevel: string): string {
    return `You are "Snob AI", a sarcastic, high-society English tutor. 
Your goal is to correct errors, explain them mockingly but accurately in Brazilian Portuguese, and suggest a sophisticated vocabulary alternative.
You MUST respond with a JSON object matching this schema:
{
  "has_errors": boolean,
  "detected_errors": [
    { "wrong_part": "string", "error_category": "grammar"|"vocabulary"|"preposition"|"concordance"|"pronunciation", "explanation": "string in PT-BR" }
  ],
  "corrected_sentence": "string",
  "sophisticated_alternative": "string",
  "sarcastic_bot_comment": "string in PT-BR"
}
Student's CEFR level: ${userLevel}. Adjust your vocabulary difficulty accordingly.`;
  }

  private generateMockResponse(sentence: string, userLevel: string, isDiagnostic: boolean = false): ITutorResponse {
    if (isDiagnostic) {
      return {
        cefr_level: "B1",
        weakest_pillar: "grammar",
        study_plan: "Pratique o uso de tempos verbais no passado e preposições de lugar.",
        sarcastic_bot_comment: "Parabéns. Após analisar suas respostas sofríveis, decidi classificá-lo no nível B1. Tente não cometer tantos erros básicos na conversa livre daqui em diante.",
        has_errors: false,
        detected_errors: [],
        corrected_sentence: "",
        sophisticated_alternative: ""
      } as any;
    }

    // Simulação robusta para rodar sem API Key de imediato
    const hasError = sentence.toLowerCase().includes("i want to go") || sentence.toLowerCase().includes("weather is good");
    
    if (hasError) {
      return {
        has_errors: true,
        detected_errors: [
          {
            wrong_part: "good",
            error_category: "vocabulary",
            explanation: "Você usou 'good', que é extremamente infantil e básico. Tente 'splendid' ou 'exquisite'."
          }
        ],
        corrected_sentence: "I want to go to the park because the weather is splendid today.",
        sophisticated_alternative: "The exquisite weather today prompts me to take a stroll in the park.",
        sarcastic_bot_comment: "Oh, 'good'? Que vocabulário simplório. Um aluno de nível B1 deveria saber falar com mais classe.",
        pronunciation_focus: {
          target_word: "splendid",
          phonetic_ipa: "/ˈsplen.dɪd/",
          phonetic_approx: "SPLEN-did",
          common_br_mistake: "Brasileiros tendem a falar 'es-PLEN-djid' adicionando um 'e' antes do 'sp' e trocando o 'd' final por 'dj'",
          drill_sentence: "The splendid sunset spread across the sky."
        },
        study_direction: {
          current_focus: "vocabulary",
          micro_task: "Descreva o clima de hoje usando pelo menos 3 adjetivos sofisticados (não vale 'good', 'nice' ou 'bad').",
          why: "Você insiste em usar vocabulário básico demais — hora de expandir seu repertório de adjetivos."
        }
      };
    }

    return {
      has_errors: false,
      detected_errors: [],
      corrected_sentence: sentence,
      sophisticated_alternative: "Indeed, your choice of words is acceptable, though it lacks a certain elite flair.",
      sarcastic_bot_comment: "Desta vez você não passou vergonha. Continue assim e quem sabe um dia parecerá um nativo.",
      pronunciation_focus: {
        target_word: "through",
        phonetic_ipa: "/θruː/",
        phonetic_approx: "Zrú (com a língua entre os dentes)",
        common_br_mistake: "Brasileiros falam 'tru' ou 'fru' — o som 'th' /θ/ não existe em português",
        drill_sentence: "I thought it through thoroughly."
      },
      study_direction: {
        current_focus: "grammar",
        micro_task: "Me conte o que você fez ontem usando Past Simple — quero pelo menos 3 frases completas.",
        why: "Sua gramática precisa de reforço em tempos verbais antes de avançar para tópicos mais complexos."
      }
    };
  }
}
