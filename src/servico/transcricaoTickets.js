const { randomBytes } = require("crypto");

const validadeMs = 90_000;
const tickets = new Map();

function criarTicketTranscricao(userId) {
  const agora = Date.now();
  for (const [ticket, dados] of tickets) {
    if (dados.expiraEm <= agora) tickets.delete(ticket);
  }

  const ticket = randomBytes(32).toString("base64url");
  tickets.set(ticket, {
    userId: String(userId),
    expiraEm: agora + validadeMs,
  });
  return ticket;
}

function consumirTicketTranscricao(ticket) {
  if (typeof ticket !== "string") return null;
  const dados = tickets.get(ticket);
  tickets.delete(ticket);
  if (!dados || dados.expiraEm <= Date.now()) return null;
  return dados.userId;
}

module.exports = { criarTicketTranscricao, consumirTicketTranscricao };

