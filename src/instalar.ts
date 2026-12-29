// Instala el asesor en el juego: crea la carpeta de intercambio, copia los scripts y arma el mod.
import fs from "node:fs";
import path from "node:path";
import { CARPETA_INTERCAMBIO, CARPETA_LUA, RUTA_PACK } from "./config.ts";
import { armarPack } from "./pack.ts";
import { copiarScripts } from "./scripts.ts";

// Carpeta de intercambio con los scripts del asesor
copiarScripts();

// all_scripted.lua con la ruta real de la carpeta
const carpetaParaLua = CARPETA_INTERCAMBIO.replaceAll("\\", "/") + "/";
const plantilla = fs.readFileSync(path.join(CARPETA_LUA, "all_scripted.lua"), "utf8");
const scriptDeEntrada = plantilla.replace("__CARPETA_ASESOR__", carpetaParaLua);

// Mod
const pack = armarPack([
  { ruta: "lua_scripts\\all_scripted.lua", contenido: Buffer.from(scriptDeEntrada, "utf8") },
]);

let rutaPack = RUTA_PACK;
if (process.env.ASESOR_PACK !== undefined) {
  rutaPack = process.env.ASESOR_PACK;
}
fs.writeFileSync(rutaPack, pack);

console.log("Carpeta de intercambio: " + CARPETA_INTERCAMBIO);
console.log("Mod: " + rutaPack);
