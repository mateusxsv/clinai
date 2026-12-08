const { gerarAnalisePreTriagem } = require("../servico/geminiPreTriagem");

const tamanhoMaximoAudio = 4 * 1024 * 1024;
const tiposAudioPermitidos = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/m4a",
  "audio/mpeg",
  "audio/aac",
  "audio/wav",
]);

function limitarTexto(valor, tamanho = 1000) {
  return typeof valor === "string" ? valor.trim().slice(0, tamanho) : "";
}

function prepararHistorico(value) {
  if (!value || typeof value !== "object") return {};
  return {
    chronic: limitarTexto(value.chronic, 500),
    allergies: limitarTexto(value.allergies, 500),
    reaction: limitarTexto(value.reaction, 500),
    medications: limitarTexto(value.medications, 500),
    surgeries: limitarTexto(value.surgeries, 500),
    support: limitarTexto(value.support, 500),
  };
}

function prepararAudio(value) {
  if (value === undefined || value === null) return undefined;
  if (!value || typeof value !== "object") {
    const error = new Error("Áudio inválido");
    error.status = 400;
    throw error;
  }
  const mimeType = limitarTexto(value.mimeType, 40).toLowerCase();
  const data = typeof value.data === "string" ? value.data : "";
  const tamanhoBase64Maximo = Math.ceil(tamanhoMaximoAudio / 3) * 4;
  if (
    !tiposAudioPermitidos.has(mimeType) ||
    !data ||
    data.length > tamanhoBase64Maximo ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(data)
  ) {
    const error = new Error("Formato ou tamanho de áudio inválido");
    error.status = 400;
    throw error;
  }
  const buffer = Buffer.from(data, "base64");
  if (!buffer.length || buffer.length > tamanhoMaximoAudio) {
    const error = new Error("O áudio deve ter até 4 MB");
    error.status = 400;
    throw error;
  }
  return { mimeType, data };
}

async function analisarPreTriagem(req, res) {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      mensagem: "A análise com IA ainda não está configurada neste ambiente.",
    });
  }

  const body = req.body || {};
  const report = body.report;
  if (!report || typeof report !== "object" || Array.isArray(report)) {
    return res.status(400).json({ mensagem: "Informe o relato da pré-triagem." });
  }

  try {
    const audio = prepararAudio(body.audio);
    const complaint = limitarTexto(report.complaint, 3000);
    if (!complaint && !audio) {
      return res.status(400).json({
        mensagem: "Escreva ou grave um relato para continuar.",
      });
    }

    const sintomas = Array.isArray(report.symptoms)
      ? report.symptoms
          .filter((item) => typeof item === "string")
          .slice(0, 12)
          .map((item) => limitarTexto(item, 100))
      : [];
    const especialidades = Array.isArray(body.specialties)
      ? [...new Set(
          body.specialties
            .filter((item) => typeof item === "string")
            .slice(0, 40)
            .map((item) => limitarTexto(item, 80))
            .filter(Boolean),
        )]
      : [];

    const entrada = {
      report: {
        complaint,
        symptoms: sintomas,
        audioTranscript: limitarTexto(report.audioTranscript, 2000),
        onset: limitarTexto(report.onset, 300),
        location: limitarTexto(report.location, 300),
        evolution: limitarTexto(report.evolution, 100),
        pain: report.painProvided === true && Number.isFinite(Number(report.pain))
          ? Math.max(0, Math.min(10, Number(report.pain)))
          : null,
        other: limitarTexto(report.other, 1000),
        medication: limitarTexto(report.medication, 500),
        pregnancy: limitarTexto(report.pregnancy, 80),
      },
      health: prepararHistorico(body.health),
      specialties: especialidades,
      audio,
    };

    const resultado = await gerarAnalisePreTriagem(entrada);
    return res.status(200).json(resultado);
  } catch (error) {
    if (error.status === 400) {
      return res.status(400).json({ mensagem: error.message });
    }
    return res.status(502).json({
      mensagem: "Não foi possível analisar o relato agora. Tente novamente ou continue sem IA.",
    });
  }
}

module.exports = { analisarPreTriagem };
