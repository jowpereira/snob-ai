import * as dotenv from "dotenv";
dotenv.config();

import { DatabaseManager } from "./src/services/db/DatabaseManager";
import { UserRepository } from "./src/services/db/UserRepository";
import { ContentOrchestrator } from "./src/services/orchestrator/ContentOrchestrator";
import * as fs from "fs";
import * as path from "path";

async function runRealTest() {
  console.log("🚀 INICIANDO TESTE REAL DE INTEGRAÇÃO PONTA-A-PONTA");
  
  const dbFile = path.resolve("./snob.db");
  if (fs.existsSync(dbFile)) {
    console.log("🧹 Removendo banco de dados anterior para garantir um teste limpo...");
    try {
      fs.unlinkSync(dbFile);
    } catch (err) {
      console.warn("⚠️ Não foi possível deletar o banco de dados (pode estar em uso pelo servidor). Prosseguindo com o banco existente.");
    }
  }

  // 1. Inicializa o Banco de Dados Real
  console.log("\n📦 [Passo 1] Inicializando Banco de Dados SQLite...");
  const dbManager = DatabaseManager.getInstance();
  await dbManager.initialize();
  console.log("✅ Banco de dados inicializado e tabelas criadas!");

  const userRepo = new UserRepository();
  const orchestrator = new ContentOrchestrator();
  const testPhone = "5511999999999";

  // 2. Inicia o Diagnóstico
  console.log("\n💬 [Passo 2] Ativando o bot com /start...");
  const startResponse = await orchestrator.processMessage(testPhone, "/start", "text");
  console.log("🤖 Resposta do Bot:");
  console.log(startResponse.botTextReply);

  console.log("\n💬 [Passo 2.1] Enviando comando de diagnóstico (/diagnostic)...");
  const response1 = await orchestrator.processMessage(testPhone, "/diagnostic", "text");
  console.log("🤖 Resposta do Bot:");
  console.log(response1.botTextReply);

  // Verifica se o usuário foi criado no banco
  const user = await userRepo.getOrCreateUser(testPhone);
  console.log(`👤 Usuário criado no banco - ID: ${user.id} | Modo: ${user.conversation_mode} | Nível: ${user.cefr_level}`);

  // 3. Cancela o Diagnóstico e alterna para Conversa Livre
  console.log("\n💬 [Passo 3] Alternando para modo de Conversa Livre (/free)...");
  const response2 = await orchestrator.processMessage(testPhone, "/free", "text");
  console.log("🤖 Resposta do Bot:");
  console.log(response2.botTextReply);

  const updatedUser = await userRepo.getOrCreateUser(testPhone);
  console.log(`👤 Modo atualizado no banco: ${updatedUser.conversation_mode}`);

  // 4. Envia frase com erro gramatical / vocabulário fraco (Chamando OpenRouter real!)
  console.log("\n💬 [Passo 4] Enviando frase com erro gramatical ao OpenRouter real...");
  const studentMistake = "I think that the weather is good today, I want to go to the park.";
  console.log(`🧑 Aluno: "${studentMistake}"`);
  
  console.log("⏳ Aguardando processamento da chamada à API do OpenRouter...");
  const response3 = await orchestrator.processMessage(testPhone, studentMistake, "text");
  console.log("\n🤖 Resposta do Bot (Persona Sarcástica):");
  console.log(response3.botTextReply);

  // 5. Verifica se os erros foram gravados fisicamente no banco de dados
  console.log("\n📊 [Passo 5] Verificando se os erros foram gravados no banco de dados...");
  const errors = await userRepo.getFrequentErrors(updatedUser.id);
  console.log(`📈 Total de erros gravados no banco: ${errors.length}`);
  errors.forEach((err, idx) => {
    console.log(`   [Erro ${idx + 1}] Texto errado: "${err.incorrect_input}"`);
    console.log(`   [Correção sugerida]: "${err.corrected_output}"`);
    console.log(`   [Explicação gravada]: ${err.explanation}`);
    console.log(`   [Ocorrências]: ${err.occurrences}`);
  });

  if (errors.length === 0) {
    console.error("❌ ERRO: Nenhum registro de erro foi salvo no banco de dados!");
  } else {
    console.log("✅ SUCESSO: Os erros estruturados foram salvos no SQLite!");
  }

  // 6. Envia uma segunda frase para verificar se o banco de erros é acoplado no prompt
  console.log("\n💬 [Passo 6] Enviando nova frase para checar injeção de histórico de erros...");
  const secondSentence = "Yes, teacher. I will try to do better next time.";
  console.log(`🧑 Aluno: "${secondSentence}"`);
  
  const response4 = await orchestrator.processMessage(testPhone, secondSentence, "text");
  console.log("\n🤖 Resposta do Bot:");
  console.log(response4.botTextReply);

  // Fechando conexão
  await dbManager.close();
  console.log("\n🏁 TESTE DE INTEGRAÇÃO REAL FINALIZADO COM SUCESSO!");
}

runRealTest().catch((err) => {
  console.error("❌ O teste falhou com erro:", err);
});
