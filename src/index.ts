import * as dotenv from "dotenv";
dotenv.config();

import { DatabaseManager } from "./services/db/DatabaseManager";
import { WhatsAppService } from "./services/whatsapp/WhatsAppService";

async function main() {
  console.log("🌟 INICIANDO CONFIGURAÇÕES DO SNOB AI...");

  try {
    // 1. Inicializa o Banco de Dados SQLite
    console.log("📦 Conectando ao Banco de Dados SQLite...");
    const dbManager = DatabaseManager.getInstance();
    await dbManager.initialize();
    console.log("✅ Banco de dados conectado com sucesso!");

    // 2. Inicializa o Serviço do WhatsApp
    console.log("🔌 Iniciando cliente do WhatsApp (Baileys)...");
    const waService = new WhatsAppService();
    await waService.start();
    
  } catch (error) {
    console.error("❌ Falha crítica ao iniciar a aplicação:", error);
    process.exit(1);
  }
}

main();
