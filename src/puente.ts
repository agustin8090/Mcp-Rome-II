// Puente con el juego: deja un pedido en la carpeta y espera la respuesta de Lua.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { CARPETA_INTERCAMBIO } from "./config.ts";

const LIMITE_EN_MS = 5000;
const MILISEGUNDOS_ENTRE_LECTURAS = 100;
const RUTA_PEDIDO = path.join(CARPETA_INTERCAMBIO, "pedido.txt");
const RUTA_PARAMETROS = path.join(CARPETA_INTERCAMBIO, "parametros.txt");
const RUTA_RESPUESTA = path.join(CARPETA_INTERCAMBIO, "respuesta.json");

export const JUEGO_NO_RESPONDE =
  "El juego no responde. Puede estar cerrado, en una batalla, pasando el turno o con el menú de Escape abierto, que lo pausa.";

let hayPedidoEnCurso = false;

// Devuelve los datos de la consulta. Si el juego no contesta o informa un error, lanza una excepción.
// Los parámetros van en un archivo aparte, uno por línea.
export async function consultarJuego(consulta: string, parametros: string[] = []): Promise<any> {
  // La carpeta tiene lugar para un solo pedido: si Claude hace varios juntos, esperan su turno
  while (hayPedidoEnCurso) {
    await esperar(MILISEGUNDOS_ENTRE_LECTURAS);
  }

  hayPedidoEnCurso = true;
  try {
    const id = randomUUID();
    fs.writeFileSync(RUTA_PARAMETROS, parametros.join("\n"));
    escribirPedido(id, consulta);
    return await esperarRespuesta(id);
  } finally {
    fs.rmSync(RUTA_PARAMETROS, { force: true });
    hayPedidoEnCurso = false;
  }
}

// Se escribe con otro nombre y se renombra al final, así Lua nunca lee a medias.
function escribirPedido(id: string, consulta: string): void {
  const rutaTemporal = path.join(CARPETA_INTERCAMBIO, "pedido_" + id + ".tmp");
  fs.writeFileSync(rutaTemporal, id + "\n" + consulta + "\n");
  fs.renameSync(rutaTemporal, RUTA_PEDIDO);
}

async function esperarRespuesta(id: string): Promise<any> {
  const limite = Date.now() + LIMITE_EN_MS;

  while (Date.now() < limite) {
    if (fs.existsSync(RUTA_RESPUESTA)) {
      const respuesta = JSON.parse(fs.readFileSync(RUTA_RESPUESTA, "utf8"));
      fs.rmSync(RUTA_RESPUESTA);

      // Si el id no coincide, es la respuesta tardía de un pedido anterior
      if (respuesta.id === id) {
        if (respuesta.datos.error !== undefined) {
          throw new Error("El juego informó un error: " + respuesta.datos.error);
        }
        return respuesta.datos;
      }
    }
    await esperar(MILISEGUNDOS_ENTRE_LECTURAS);
  }

  // Se retira el pedido para que el juego no lo conteste más tarde
  fs.rmSync(RUTA_PEDIDO, { force: true });
  throw new Error(JUEGO_NO_RESPONDE);
}
