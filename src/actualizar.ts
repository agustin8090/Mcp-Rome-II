// Actualiza solo los scripts Lua. Se puede usar con el juego abierto:
// consultas.lua se aplica en el siguiente pedido y asesor.lua al volver a cargar la campaña.
import { CARPETA_INTERCAMBIO } from "./config.ts";
import { copiarScripts } from "./scripts.ts";

copiarScripts();
console.log("Scripts actualizados en " + CARPETA_INTERCAMBIO);
