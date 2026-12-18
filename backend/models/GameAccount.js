const mongoose = require('mongoose');

// Conta do jogo configurável DENTRO do dashboard (login Playwright = storageState)
const gameAccountSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: { type: String, default: '', trim: true },
  state: { type: mongoose.Schema.Types.Mixed, default: null }, // Playwright storageState (JSON)
  enabled: { type: Boolean, default: true },
  notes: { type: String, default: '', maxlength: 500 },
  proxy: { type: String, default: '' }, // IP próprio da conta — ex: http://user:pass@host:port (vazio = IP do servidor)
  vida: { type: String, default: '' },  // arquétipo em gamebot/vidas.json: trabalhador|empreendedor|muxima|investidor|milionario
  lastRun: { type: mongoose.Schema.Types.Mixed, default: null }, // último ciclo da estação
  // N-m6 — plano de actividade gerido pelo dashboard
  plano: {
    modo: { type: String, enum: ['', 'trabalhar', 'minijogos', 'evoluir', 'bilionario'], default: '' },
    duracaoMin: { type: Number, default: 60, min: 5, max: 720 },
    inicio: { type: Date, default: null },
    fim: { type: Date, default: null },
    estado: { type: String, default: '' },        // activo|concluido|parado|erro
    progresso: { type: mongoose.Schema.Types.Mixed, default: null } // relatório vivo do planos.js
  },
  // N-m9 — pedido "jogar negócio" vindo do dashboard (a estação limpa após executar)
  jogarEmpresa: { type: Boolean, default: false },
  jogarNome: { type: String, default: '' }, // N-m9: negócio alvo do Jogar (ex.: "Fresquinha")
  // N-m12 — CENTRO DE DEFINIÇÕES: ordem/tempo/limites das acções automatizadas
  config: { type: mongoose.Schema.Types.Mixed, default: null },
  // N-m10 — tarefa imediata do dashboard (recolher prémio / recolher lucro de UM negócio / abrir app); estação executa e limpa
  tarefa: {
    tipo: { type: String, default: '' }, // recolher-premio | recolher-premios | recolher-negocio | abrir-app
    alvo: { type: String, default: '' }, // id do prémio (bau/roda/tarefa:0…) | nome do negócio | id do app
    quando: { type: Date, default: null }
  },
}, { timestamps: true });

module.exports = mongoose.model('GameAccount', gameAccountSchema);
