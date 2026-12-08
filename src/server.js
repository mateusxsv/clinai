require("dotenv").config();

const app = require("./app");
const connectDatabase = require("./config/database");
const { createServer } = require("http");
const { configurarTranscricaoLive } = require("./servico/transcricaoLive");

connectDatabase();

const PORT = process.env.PORT || 3000;
const server = createServer(app);

configurarTranscricaoLive(server);

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});

