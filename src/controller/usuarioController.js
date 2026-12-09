const Paciente = require("../model/Paciente");
const Medico = require("../model/Medico");

async function meuPerfil(req, res) {
    try {

        if (req.usuario.tipo === "paciente") {

            const paciente = await Paciente.findById(
                req.usuario.paciente
            );

            if (!paciente) {
                return res.status(404).json({
                    message: "Paciente não encontrado"
                });
            }

            return res.status(200).json({
                id: paciente._id,
                name: paciente.nome,
                email: req.usuario.email,
                birth: paciente.dataNascimento || "",
                phone: paciente.telefone || "",
                role: "patient",

                health: {
                    chronic: paciente.historico?.doencasCronicas || "",
                    allergies: paciente.historico?.alergias || "",
                    reaction: paciente.historico?.reacoes || "",
                    medications: paciente.historico?.medicamentos || "",
                    surgeries: paciente.historico?.cirurgias || "",
                    support: paciente.historico?.apoio || ""
                }
            });
        }

        if (req.usuario.tipo === "medico") {

            const medico = await Medico.findById(
                req.usuario.medico
            );

            return res.status(200).json({
                id: medico._id,
                name: medico.nome,
                email: req.usuario.email,
                birth: "",
                phone: "",
                role: "doctor",

                health: {
                    chronic: "",
                    allergies: "",
                    reaction: "",
                    medications: "",
                    surgeries: "",
                    support: ""
                }
            });
        }

        res.status(403).json({
            message: "Perfil não disponível"
        });

    } catch (error) {
        res.status(500).json({
            message: "Erro ao buscar perfil",
            error: error.message
        });
    }
}


async function atualizarMeuPerfil(req, res) {
    try {
        if (req.usuario.tipo !== "paciente") {
            return res.status(403).json({
                message: "Apenas pacientes podem atualizar este perfil"
            });
        }

        const paciente = await Paciente.findById(req.usuario.paciente);

        if (!paciente) {
            return res.status(404).json({
                message: "Paciente não encontrado"
            });
        }

        const { name, email, birth, phone, health } = req.body;

        if (email && email !== req.usuario.email) {
            const Usuario = require("../model/Usuario");

            const emailExistente = await Usuario.findOne({ email });

            if (emailExistente) {
                return res.status(409).json({
                    message: "E-mail já cadastrado"
                });
            }

            req.usuario.email = email;
            await req.usuario.save();
        }

        if (name !== undefined) {
            paciente.nome = name;
            req.usuario.nome = name;
            await req.usuario.save();
        }

        if (birth !== undefined) {
            paciente.dataNascimento = birth;
        }

        if (phone !== undefined) {
            paciente.telefone = phone;
        }

        if (health) {
            paciente.historico = {
                doencasCronicas: health.chronic || "",
                alergias: health.allergies || "",
                reacoes: health.reaction || "",
                medicamentos: health.medications || "",
                cirurgias: health.surgeries || "",
                apoio: health.support || ""
            };
        }

        await paciente.save();

        return res.status(200).json({
            id: paciente._id,
            name: paciente.nome,
            email: req.usuario.email,
            birth: paciente.dataNascimento || "",
            phone: paciente.telefone || "",
            role: "patient",
            health: {
                chronic: paciente.historico?.doencasCronicas || "",
                allergies: paciente.historico?.alergias || "",
                reaction: paciente.historico?.reacoes || "",
                medications: paciente.historico?.medicamentos || "",
                surgeries: paciente.historico?.cirurgias || "",
                support: paciente.historico?.apoio || ""
            }
        });

    } catch (error) {
        return res.status(500).json({
            message: "Erro ao atualizar perfil",
            error: error.message
        });
    }
}

module.exports = {
    meuPerfil,
    atualizarMeuPerfil
};