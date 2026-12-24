
const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 3000;

let fila = [];
let partidas = new Map();

app.get("/", (req, res) => {
    res.json({
        jogo: "Zombie Shooter 2",
        servidor: "online",
        jogadoresNaFila: fila.length
    });
});

function enviar(socket, dados) {
    if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(dados));
    }
}

function removerDaFila(socket) {
    fila = fila.filter(j => j !== socket);
}

function procurarPartida(socket) {
    if (socket.partida) return;

    removerDaFila(socket);

    while (fila.length > 0) {
        const adversario = fila.shift();

        if (
            adversario !== socket &&
            adversario.readyState === WebSocket.OPEN &&
            !adversario.partida
        ) {
            const sala = crypto.randomUUID();

            socket.partida = sala;
            adversario.partida = sala;

            partidas.set(sala, [socket, adversario]);

            enviar(adversario, {
                tipo: "partida_encontrada",
                sala: sala,
                jogador: 1,
                totalJogadores: 2
            });

            enviar(socket, {
                tipo: "partida_encontrada",
                sala: sala,
                jogador: 2,
                totalJogadores: 2
            });

            return;
        }
    }

    fila.push(socket);

    enviar(socket, {
        tipo: "procurando",
        mensagem: "Procurando outro jogador..."
    });
}

function sairDaPartida(socket) {
    removerDaFila(socket);

    const sala = socket.partida;
    if (!sala) return;

    const jogadores = partidas.get(sala) || [];

    partidas.delete(sala);
    socket.partida = null;

    jogadores.forEach(jogador => {
        if (jogador !== socket) {
            jogador.partida = null;

            enviar(jogador, {
                tipo: "adversario_desconectou"
            });
        }
    });
}

wss.on("connection", socket => {
    socket.partida = null;

    enviar(socket, {
        tipo: "conectado",
        jogo: "Zombie Shooter 2"
    });

    socket.on("message", mensagem => {
        try {
            const dados = JSON.parse(mensagem.toString());

            if (dados.tipo === "procurar_partida") {
                procurarPartida(socket);
            }

            if (dados.tipo === "cancelar_busca") {
                sairDaPartida(socket);
            }

        } catch (erro) {
            enviar(socket, {
                tipo: "erro",
                mensagem: "Mensagem inválida"
            });
        }
    });

    socket.on("close", () => {
        sairDaPartida(socket);
    });

    socket.on("error", () => {
        sairDaPartida(socket);
    });
});

server.listen(PORT, "0.0.0.0");
