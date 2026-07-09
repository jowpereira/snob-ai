// ==========================================
// SNOB AI DASHBOARD CORE LOGIC
// ==========================================

const API_STATUS = "/api/status";
const API_USERS = "/api/users";

let currentUsersData = [];
let selectedUserId = null;

document.addEventListener("DOMContentLoaded", () => {
  // Elementos do DOM
  const qrImage = document.getElementById("qr-image");
  const qrLoading = document.getElementById("qr-loading");
  const connectionSuccess = document.getElementById("connection-success");
  const statusLabel = document.getElementById("status-label");
  const headerStatus = document.getElementById("header-status");
  const studentsList = document.getElementById("students-list");
  const btnDisconnect = document.getElementById("btn-disconnect");
  const btnResetDb = document.getElementById("btn-reset-db");
  
  // Painel de detalhes
  const detailSection = document.getElementById("detail-section");
  const detailUserName = document.getElementById("detail-user-name");
  const btnCloseDetails = document.getElementById("btn-close-details");
  const userErrorsContainer = document.getElementById("user-errors-container");
  const userChatContainer = document.getElementById("user-chat-container");
  const tabButtons = document.querySelectorAll(".tab-btn");

  const weakestPillarBadge = document.getElementById("weakest-pillar-badge");
  const evalProgressLabel = document.getElementById("eval-progress-label");
  const studyPlanText = document.getElementById("study-plan-text");
  
  // Inicia polling de status e conexões (Front-end Vivo)
  pollStatus();
  fetchUsers();
  
  setInterval(pollStatus, 2000); // Polling de conexão a cada 2 segundos
  setInterval(fetchUsers, 3000);  // Polling de alunos a cada 3 segundos

  // Ação de Desconectar WhatsApp
  btnDisconnect.addEventListener("click", async () => {
    if (confirm("Tem certeza que deseja desconectar o WhatsApp atual e conectar outro?")) {
      btnDisconnect.disabled = true;
      btnDisconnect.textContent = "Desconectando...";
      try {
        await fetch("/api/logout", { method: "POST" });
        alert("WhatsApp desconectado com sucesso. Aguardando novo QR Code...");
        pollStatus();
      } catch (err) {
        alert("Erro ao desconectar.");
      } finally {
        btnDisconnect.disabled = false;
        btnDisconnect.textContent = "Desconectar";
      }
    }
  });

  // Ação de Resetar Banco de Dados
  btnResetDb.addEventListener("click", async () => {
    if (confirm("CUIDADO: Isso apagará TODOS os dados dos alunos, conversas e erros do banco de dados, além de desconectar a sessão do WhatsApp. Quer mesmo continuar?")) {
      btnResetDb.disabled = true;
      btnResetDb.textContent = "Resetando...";
      try {
        await fetch("/api/reset-db", { method: "POST" });
        alert("Aplicação resetada com sucesso! O banco de dados foi esvaziado e a sessão limpa.");
        selectedUserId = null;
        detailSection.classList.add("hidden");
        pollStatus();
        fetchUsers();
      } catch (err) {
        alert("Erro ao resetar aplicação.");
      } finally {
        btnResetDb.disabled = false;
        btnResetDb.textContent = "Zerar Tudo";
      }
    }
  });

  // Fechar detalhes do aluno
  btnCloseDetails.addEventListener("click", () => {
    detailSection.classList.add("hidden");
    selectedUserId = null;
  });

  // Gerenciador de Abas de Detalhes
  tabButtons.forEach(button => {
    button.addEventListener("click", () => {
      tabButtons.forEach(btn => btn.classList.remove("active"));
      button.classList.add("active");

      const tabId = button.getAttribute("data-tab");
      document.querySelectorAll(".tab-content").forEach(content => {
        content.classList.remove("active");
      });
      document.getElementById(`tab-${tabId}`).classList.add("active");
    });
  });

  // Função de Polling do Status da Conexão
  async function pollStatus() {
    try {
      const response = await fetch(API_STATUS);
      const data = await response.json();

      // Atualiza os indicadores de cabeçalho
      statusLabel.textContent = data.status;
      statusLabel.className = ""; // Limpa classes
      
      headerStatus.className = "status-indicator";

      if (data.status === "CONNECTED") {
        statusLabel.classList.add("status-connected");
        headerStatus.classList.add("connected");
        headerStatus.querySelector(".status-text").textContent = "Connected";
        
        qrImage.classList.add("hidden");
        qrLoading.classList.add("hidden");
        connectionSuccess.classList.remove("hidden");
        btnDisconnect.classList.remove("hidden");
      } else if (data.status === "CONNECTING") {
        statusLabel.classList.add("status-connecting");
        headerStatus.classList.add("connecting");
        headerStatus.querySelector(".status-text").textContent = "Connecting";
        
        qrImage.classList.add("hidden");
        qrLoading.classList.remove("hidden");
        connectionSuccess.classList.add("hidden");
        btnDisconnect.classList.add("hidden");
      } else {
        statusLabel.classList.add("status-disconnected");
        headerStatus.querySelector(".status-text").textContent = "Disconnected";
        
        connectionSuccess.classList.add("hidden");
        btnDisconnect.classList.add("hidden");

        if (data.qr) {
          qrImage.src = data.qr;
          qrImage.classList.remove("hidden");
          qrLoading.classList.add("hidden");
        } else {
          qrImage.classList.add("hidden");
          qrLoading.classList.remove("hidden");
        }
      }
    } catch (err) {
      console.warn("Failed to fetch connection status.");
    }
  }

  // Função para buscar alunos no SQLite
  async function fetchUsers() {
    try {
      const response = await fetch(API_USERS);
      const users = await response.json();
      currentUsersData = users;
      renderUsersTable(users);
      
      // Atualiza painel do aluno aberto se ele estiver ativo
      if (selectedUserId) {
        const activeUser = users.find(u => u.id === selectedUserId);
        if (activeUser) {
          openUserDetails(activeUser);
        } else {
          selectedUserId = null;
          detailSection.classList.add("hidden");
        }
      }
    } catch (err) {
      console.warn("Failed to fetch users list.");
    }
  }

  // Renderiza a lista de usuários na tabela
  function renderUsersTable(users) {
    if (users.length === 0) {
      studentsList.innerHTML = `
        <tr>
          <td colspan="5" class="empty-state">Nenhum aluno cadastrado no momento.</td>
        </tr>
      `;
      return;
    }

    studentsList.innerHTML = users.map(user => `
      <tr data-user-id="${user.id}">
        <td><strong>${user.name}</strong></td>
        <td>${user.phone_number.split("@")[0]}</td>
        <td><span class="badge">${user.cefr_level}</span></td>
        <td>${user.accent_preference}</td>
        <td>${new Date(user.created_at).toLocaleDateString("pt-BR")}</td>
      </tr>
    `).join("");

    // Registra cliques nas linhas para abrir detalhes
    const rows = studentsList.querySelectorAll("tr");
    rows.forEach(row => {
      row.addEventListener("click", () => {
        const userId = row.getAttribute("data-user-id");
        const user = currentUsersData.find(u => u.id === userId);
        if (user) {
          openUserDetails(user);
        }
      });
    });
  }

  // Abre e renderiza a seção de erros e histórico de chat
  function openUserDetails(user) {
    selectedUserId = user.id;
    detailUserName.textContent = `Aluno: ${user.name} (${user.cefr_level})`;
    detailSection.classList.remove("hidden");

    // Atualiza badges pedagógicas
    const emojiMap = {
      grammar: "📝 Gramática",
      vocabulary: "📖 Vocabulário",
      preposition: "🔗 Preposição",
      concordance: "🤝 Concordância",
      pronunciation: "🗣️ Pronúncia"
    };

    if (user.weakest_pillar) {
      weakestPillarBadge.textContent = emojiMap[user.weakest_pillar] || user.weakest_pillar;
      weakestPillarBadge.className = "badge-pillar active";
    } else {
      weakestPillarBadge.textContent = "Nenhum";
      weakestPillarBadge.className = "badge-pillar";
    }

    evalProgressLabel.textContent = `${user.message_count_since_eval || 0}/15 msgs`;

    if (user.study_plan) {
      studyPlanText.textContent = user.study_plan;
      studyPlanText.style.fontStyle = "normal";
      studyPlanText.style.color = "var(--text-main)";
    } else {
      studyPlanText.textContent = "Nenhum direcionamento de estudos gerado ainda. Complete ciclos de 15 mensagens em conversação para obter avaliações automáticas.";
      studyPlanText.style.fontStyle = "italic";
      studyPlanText.style.color = "var(--text-muted)";
    }

    // 1. Renderiza Erros
    if (user.errors.length === 0) {
      userErrorsContainer.innerHTML = `<p class="empty-state">Nenhum erro gravado para este aluno ainda.</p>`;
    } else {
      userErrorsContainer.innerHTML = user.errors.map(err => `
        <div class="error-item">
          <div class="error-title-row">
            <strong>Incorrect: "${err.incorrect_input}"</strong>
            <span class="error-tag">${err.error_type}</span>
          </div>
          <p class="correction-text">Corrected: "${err.corrected_output}"</p>
          <p><em>Explicação:</em> ${err.explanation}</p>
          <p style="font-size: 10px; color: var(--text-muted); margin-top: 8px;">
            Ocorrências: ${err.occurrences} | Visto por último: ${new Date(err.last_seen).toLocaleString("pt-BR")}
          </p>
        </div>
      `).join("");
    }

    // 2. Renderiza Mensagens de Chat
    if (user.messages.length === 0) {
      userChatContainer.innerHTML = `<p class="empty-state">Sem histórico de mensagens.</p>`;
    } else {
      userChatContainer.innerHTML = user.messages.map(msg => `
        <div class="chat-bubble ${msg.sender}">
          <strong>${msg.sender === "user" ? "Student" : "Bot (Snob)"}:</strong>
          <p>${msg.content}</p>
          <span style="font-size: 8px; color: var(--text-muted); float: right; margin-top: 4px;">
            ${new Date(msg.created_at).toLocaleTimeString("pt-BR")} [${msg.status || "read"}]
          </span>
          <div style="clear: both;"></div>
        </div>
      `).join("");
      
      // Rola o chat para o fim automaticamente
      setTimeout(() => {
        userChatContainer.scrollTop = userChatContainer.scrollHeight;
      }, 50);
    }
  }
});
