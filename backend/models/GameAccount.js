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
}, { timestamps: true });

module.exports = mongoose.model('GameAccount', gameAccountSchema);
