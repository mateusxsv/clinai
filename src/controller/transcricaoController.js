const { criarTicketTranscricao } = require("../servico/transcricaoTickets");

function emitirTicketTranscricao(req, res) {
  const userId = req.usuario?._id;
  if (!userId) {
    return res.status(401).json({ mensagem: "Usuário não autenticado." });
  }

  res.set("Cache-Control", "no-store, private");
  return res.json({ ticket: criarTicketTranscricao(userId) });
}

module.exports = { emitirTicketTranscricao };

