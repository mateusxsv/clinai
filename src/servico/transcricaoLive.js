const { WebSocketServer, WebSocket } = require("ws");
const { consumirTicketTranscricao } = require("./transcricaoTickets");

const origemPadrao = new Set([
  "https://clinai-front.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
const sessoesAtivas = new Set();
for (const origem of (process.env.CLINAI_ALLOWED_ORIGINS || "").split(",")) {
  if (origem.trim()) origemPadrao.add(origem.trim());
}

function enviar(socket, mensagem) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(mensagem));
  }
}

function mensagemErroGemini(error) {
  const codigo = Number(error?.status ?? error?.code);
  if ([400, 401, 403, 404, 429].includes(codigo)) {
    return "O serviço de transcrição recusou a solicitação. Confira a chave, o modelo e a cota do Gemini no Render.";
  }
  return "Não foi possível conectar à transcrição. Tente novamente ou escreva seu relato.";
}

function configurarTranscricaoLive(server) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 4096,
    perMessageDeflate: false,
  });

  server.on("upgrade", (request, socket, head) => {
    let pathname;
    try {
      pathname = new URL(request.url, "http://localhost").pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname !== "/ws/ai/transcricao") {
      socket.destroy();
      return;
    }

    if (!origemPadrao.has(request.headers.origin)) {
      socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (client) => {
      wss.emit("connection", client);
    });
  });

  wss.on("connection", (socket) => {
    const timerAutenticacao = setTimeout(() => socket.close(4401, "Ticket expirado"), 5000);

    socket.once("message", async (data, isBinary) => {
      clearTimeout(timerAutenticacao);
      if (isBinary) {
        socket.close(4401, "Autenticação necessária");
        return;
      }

      let pedido;
      try {
        pedido = JSON.parse(data.toString());
      } catch {
        socket.close(4401, "Ticket inválido");
        return;
      }

      const userId = consumirTicketTranscricao(pedido.ticket);
      if (!userId) {
        socket.close(4401, "Ticket inválido ou expirado");
        return;
      }
      if (sessoesAtivas.has(userId)) {
        socket.close(4429, "Transcrição já está ativa");
        return;
      }
      sessoesAtivas.add(userId);
      socket.once("close", () => sessoesAtivas.delete(userId));

      await iniciarSessaoGemini(socket);
    });

    socket.on("close", () => clearTimeout(timerAutenticacao));
    socket.on("error", () => clearTimeout(timerAutenticacao));
  });
}

async function iniciarSessaoGemini(socket) {
  if (!process.env.GEMINI_API_KEY) {
    enviar(socket, { type: "error", message: "A transcrição ainda não está configurada no servidor." });
    socket.close(1011, "Transcrição não configurada");
    return;
  }

  let session;
  let encerrada = false;
  let solicitouParada = false;
  let timerConexao;
  let timerFinal;
  let timerLimite;
  let buffers = [];
  let bytesPendentes = 0;

  const limpar = () => {
    clearTimeout(timerConexao);
    clearTimeout(timerFinal);
    clearTimeout(timerLimite);
    if (session) {
      try {
        session.close();
      } catch {
        // O encerramento do WebSocket do Gemini já pode ter ocorrido.
      }
    }
  };

  const encerrar = () => {
    if (encerrada) return;
    encerrada = true;
    limpar();
    enviar(socket, { type: "complete" });
    if (socket.readyState === WebSocket.OPEN) socket.close(1000, "Transcrição concluída");
  };

  const falhar = (mensagem) => {
    if (encerrada) return;
    encerrada = true;
    limpar();
    enviar(socket, { type: "error", message: mensagem });
    if (socket.readyState === WebSocket.OPEN) socket.close(1011, "Falha na transcrição");
  };

  const enviarAudioPendente = () => {
    if (!bytesPendentes || !session || encerrada) return;
    const audio = Buffer.concat(buffers, bytesPendentes);
    buffers = [];
    bytesPendentes = 0;
    session.sendRealtimeInput({
      audio: {
        data: audio.toString("base64"),
        mimeType: "audio/pcm;rate=16000",
      },
    });
  };

  const parar = () => {
    if (solicitouParada || encerrada) return;
    solicitouParada = true;
    clearTimeout(timerLimite);
    try {
      enviarAudioPendente();
      session?.sendRealtimeInput({ audioStreamEnd: true });
      timerFinal = setTimeout(encerrar, 2500);
    } catch {
      falhar("A transcrição foi interrompida. Confira o texto reconhecido ou tente gravar novamente.");
    }
  };

  const receberDoNavegador = (data, isBinary) => {
    if (encerrada) return;
    if (isBinary) {
      if (solicitouParada || !session || data.length !== 640) {
        falhar("O formato da transmissão de áudio é inválido. Tente gravar novamente.");
        return;
      }
      buffers.push(Buffer.from(data));
      bytesPendentes += data.length;
      if (bytesPendentes >= 3200) {
        try {
          enviarAudioPendente();
        } catch {
          falhar("A conexão com a transcrição foi interrompida. Tente novamente.");
        }
      }
      return;
    }

    let comando;
    try {
      comando = JSON.parse(data.toString());
    } catch {
      falhar("Comando de transcrição inválido.");
      return;
    }
    if (comando.type === "stop") parar();
  };

  socket.on("message", receberDoNavegador);
  socket.on("close", () => {
    if (!encerrada) {
      encerrada = true;
      limpar();
    }
  });
  socket.on("error", () => {
    if (!encerrada) {
      encerrada = true;
      limpar();
    }
  });

  try {
    const { GoogleGenAI } = await import("@google/genai");
    const cliente = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: "v1beta",
    });
    timerConexao = setTimeout(() => {
      falhar("O serviço de transcrição demorou para iniciar. Tente novamente em instantes.");
    }, 25_000);

    session = await cliente.live.connect({
      model: process.env.GEMINI_TRANSCRIPTION_MODEL || "gemini-3.5-transcribe-live",
      config: {
        responseModalities: ["TEXT"],
        inputAudioTranscription: {
          languageCodes: [],
          mode: "VERBATIM",
        },
      },
      callbacks: {
        onmessage(message) {
          const content = message.serverContent;
          if (content?.interimInputTranscription?.text) {
            enviar(socket, {
              type: "transcript",
              text: content.interimInputTranscription.text,
              final: false,
            });
          }
          if (content?.inputTranscription?.text) {
            enviar(socket, {
              type: "transcript",
              text: content.inputTranscription.text,
              final: true,
            });
            if (solicitouParada) {
              clearTimeout(timerFinal);
              timerFinal = setTimeout(encerrar, 500);
            }
          }
        },
        onerror(event) {
          falhar(mensagemErroGemini(event?.error || event));
        },
        onclose(event) {
          if (!encerrada && !solicitouParada) {
            falhar(event?.reason || "A conexão com a transcrição foi encerrada. Tente novamente.");
          }
        },
      },
    });
    clearTimeout(timerConexao);
    if (encerrada || socket.readyState !== WebSocket.OPEN) {
      session.close();
      return;
    }

    enviar(socket, { type: "ready" });
    timerLimite = setTimeout(parar, 65_000);
    if (solicitouParada) parar();
  } catch (error) {
    clearTimeout(timerConexao);
    falhar(mensagemErroGemini(error));
  }
}

module.exports = { configurarTranscricaoLive };

