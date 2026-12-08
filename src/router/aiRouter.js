const express = require("express");
const autenticar = require("../middleware/authMiddleware");
const { analisarPreTriagem } = require("../controller/aiController");

const router = express.Router();

router.post("/pre-triagem", autenticar, analisarPreTriagem);

module.exports = router;
