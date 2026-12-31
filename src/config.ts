// Rutas del proyecto y del juego.
import path from "node:path";

const CARPETA_JUEGO = "D:/steam}/steamapps/common/Total War Rome II";
const CARPETA_PROYECTO = path.join(import.meta.dirname, "..");

export const CARPETA_LUA = path.join(CARPETA_PROYECTO, "lua");
export const RUTA_UNIDADES = path.join(CARPETA_PROYECTO, "datos", "unidades.json");

export const RUTA_TECNOLOGIAS = path.join(CARPETA_PROYECTO, "datos", "tecnologias.json");
export const RUTA_PACK_DE_TABLAS = path.join(CARPETA_JUEGO, "data", "data_rome2.pack");
export const RUTA_PACK_DE_TEXTOS = path.join(CARPETA_JUEGO, "data", "local_sp.pack");
export const RUTA_PACK = path.join(CARPETA_JUEGO, "data", "asesor_rome2.pack");

// Carpeta donde Node y Lua se dejan los archivos. Se puede cambiar para simular el juego.
export let CARPETA_INTERCAMBIO = path.join(CARPETA_JUEGO, "asesor_rome2");

if (process.env.ASESOR_CARPETA !== undefined) {
  CARPETA_INTERCAMBIO = process.env.ASESOR_CARPETA;
}
