const { gerarAnalisePreTriagem } = require("../servico/geminiPreTriagem");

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
    const complaint = limitarTexto(report.complaint, 3000);
    const audioTranscript = limitarTexto(report.audioTranscript, 2000);
    if (!complaint && !audioTranscript) {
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
        audioTranscript,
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
    };

    const resultado = await gerarAnalisePreTriagem(entrada);
    return res.status(200).json(resultado);
  } catch (error) {
    if (error.status === 400) {
      return res.status(400).json({ mensagem: error.message });
    }
    console.error("Falha na análise de pré-triagem:", {
      name: error?.name,
      status: error?.status,
      code: error?.code,
    });
    return res.status(502).json({
      mensagem: "A análise demorou ou falhou. Suas respostas foram mantidas; tente novamente em instantes.",
    });
  }
}

module.exports = { analisarPreTriagem };

