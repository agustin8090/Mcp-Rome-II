// Fase 0: pide el estado una y otra vez y muestra cuánto tarda el juego en contestar.
// Uso: npm run diagnostico -- 60   (cantidad de segundos, 60 si no se indica)
import { setTimeout as esperar } from "node:timers/promises";
import { consultarJuego } from "./puente.ts";

const LIMITE_POR_CONSULTA = 5000;
const PAUSA_ENTRE_CONSULTAS = 1000;

let segundos = 60;
if (process.argv[2] !== undefined) {
  segundos = Number(process.argv[2]);
}

let respondidas = 0;
let fallidas = 0;
const final = Date.now() + segundos * 1000;

while (Date.now() < final) {
  const inicio = Date.now();
  const respuesta = await consultarJuego("estado", LIMITE_POR_CONSULTA);
  const demora = Date.now() - inicio;
  const hora = new Date().toLocaleTimeString("es-AR", { hour12: false });

  if (respuesta.error === undefined) {
    respondidas = respondidas + 1;
  } else {
    fallidas = fallidas + 1;
  }

  console.log(hora + "  " + demora + " ms  " + JSON.stringify(respuesta));
  await esperar(PAUSA_ENTRE_CONSULTAS);
}

console.log("Respondidas: " + respondidas + "  Fallidas: " + fallidas);
