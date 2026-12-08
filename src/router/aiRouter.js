const express = require("express");
const autenticar = require("../middleware/authMiddleware");
const { analisarPreTriagem } = require("../controller/aiController");
const { emitirTicketTranscricao } = require("../controller/transcricaoController");

const router = express.Router();

router.post("/pre-triagem", autenticar, analisarPreTriagem);
router.post("/transcricao-ticket", autenticar, emitirTicketTranscricao);

module.exports = router;

