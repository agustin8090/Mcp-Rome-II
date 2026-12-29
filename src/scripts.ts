// Copia los scripts Lua a la carpeta de intercambio del juego.
import fs from "node:fs";
import path from "node:path";
import { CARPETA_INTERCAMBIO, CARPETA_LUA } from "./config.ts";

const SCRIPTS = ["asesor.lua", "consultas.lua"];

export function copiarScripts(): void {
  fs.mkdirSync(CARPETA_INTERCAMBIO, { recursive: true });

  for (const script of SCRIPTS) {
    fs.copyFileSync(path.join(CARPETA_LUA, script), path.join(CARPETA_INTERCAMBIO, script));
  }
}
