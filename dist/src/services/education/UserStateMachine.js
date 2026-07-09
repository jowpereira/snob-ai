"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserStateMachine = void 0;
class UserStateMachine {
    // Perguntas padrão para o diagnóstico de nivelamento inicial
    static DIAGNOSTIC_QUESTIONS = [
        "Could you please introduce yourself and tell me why you want to improve your English?",
        "Describe what you did yesterday from morning until night. (Testing past tenses)",
        "What are your plans for the next holiday or vacation? (Testing future tenses and intentions)",
        "If you could live anywhere in the world, where would you choose and why? (Testing conditionals)",
        "Imagine you are in a restaurant and they brought you the wrong dish. What exactly would you say to the waiter? (Testing politeness and situational dialogue)"
    ];
    /**
     * Processa a transição de estado da conversação baseado nas respostas e comandos.
     */
    handleStateTransition(user, textInput) {
        const trimmedInput = textInput.trim().toLowerCase();
        // 1. Comando para forçar Roleplay
        if (trimmedInput.startsWith("/roleplay")) {
            const context = textInput.substring(10).trim();
            user.conversation_mode = "ROLEPLAY";
            user.current_roleplay_context = context || "job interview";
            user.diagnostic_step = 0;
            return {
                botReply: `*Starting Roleplay mode.* 🎭\nContext: ${user.current_roleplay_context}\n\nLet's begin. Say something in this context, and don't break character.`
            };
        }
        // 2. Comando para voltar à Conversa Livre
        if (trimmedInput === "/free" || trimmedInput === "/freetalk") {
            user.conversation_mode = "FREE_TALK";
            user.current_roleplay_context = null;
            user.diagnostic_step = 0;
            return {
                botReply: "*Returning to Free Talk mode.* 🧐 Ask me anything, or let's just chat about your day."
            };
        }
        // 3. Comando para rodar Diagnóstico
        if (trimmedInput === "/diagnostic" || trimmedInput === "/test") {
            user.conversation_mode = "DIAGNOSTIC";
            user.diagnostic_step = 1;
            user.current_roleplay_context = null;
            return {
                botReply: `*Starting CEFR Leveling Diagnostic.* 📊\nI will ask you 5 questions to evaluate your English skills.\n\n*Question 1/5:* ${UserStateMachine.DIAGNOSTIC_QUESTIONS[0]}`
            };
        }
        // 4. Lógica interna do modo Diagnóstico
        if (user.conversation_mode === "DIAGNOSTIC") {
            const currentStep = user.diagnostic_step;
            if (currentStep >= 5) {
                // Diagnóstico concluído, avalia o nível e volta para o Free Talk
                user.conversation_mode = "FREE_TALK";
                user.diagnostic_step = 0;
                return {
                    promptOverride: `The student has completed the 5-question diagnostic. 
Analyze all their responses and determine:
1. Their final CEFR Level (A1, A2, B1, B2, C1, or C2).
2. Their weakest pillar ("grammar", "vocabulary", "preposition", "concordance", or "pronunciation").
3. An initial personalized study plan in Portuguese (maximum 3 sentences) focusing on their weakest area.
4. A sarcastic/mocking comment in Portuguese about their diagnostic performance.

You MUST respond in JSON with this exact schema:
{
  "cefr_level": "A1|A2|B1|B2|C1|C2",
  "weakest_pillar": "grammar|vocabulary|preposition|concordance|pronunciation",
  "study_plan": "string in PT-BR",
  "sarcastic_bot_comment": "string in PT-BR"
}`
                };
            }
            else {
                // Avança para a próxima pergunta
                user.diagnostic_step = currentStep + 1;
                const nextQuestion = UserStateMachine.DIAGNOSTIC_QUESTIONS[currentStep];
                return {
                    botReply: `*Question ${user.diagnostic_step}/5:* ${nextQuestion}`
                };
            }
        }
        return {};
    }
}
exports.UserStateMachine = UserStateMachine;
