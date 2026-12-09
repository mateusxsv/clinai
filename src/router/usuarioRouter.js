const express = require("express");

const autenticar = require("../middleware/authMiddleware");

const {
    meuPerfil,
    atualizarMeuPerfil
} = require("../controller/usuarioController");

const router = express.Router();

router.get("/", autenticar, meuPerfil);
router.put("/", autenticar, atualizarMeuPerfil);

module.exports = router;