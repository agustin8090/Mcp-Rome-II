// Nombres en español: traduce las claves internas del juego con sus propios textos.
import { RUTA_PACK_DE_TEXTOS } from "./config.ts";
import { leerArchivoDelPack } from "./pack.ts";

const LARGO_CABECERA = 14;

// Solo se guardan los textos que usan las tools
const PREFIJOS = [
  "names_name_",
  "factions_screen_name_",
  "regions_onscreen_",
  "provinces_onscreen_",
  "land_units_onscreen_name_",
  "naval_units_onscreen_name_",
  "unit_class_onscreen_",
  "random_localisation_strings_string_tax_level_",
  "building_culture_variants_name_",
  "technologies_onscreen_name_",
  "technology_node_sets_localised_name_",
  "effects_description_",
  "campaign_effect_scopes_localised_text_",
];

const textos = new Map<string, string>();

export function cargarTextos(): void {
  const archivo = leerArchivoDelPack(RUTA_PACK_DE_TEXTOS, "text\\localisation.loc");
  const cantidad = archivo.readUInt32LE(10);
  let posicion = LARGO_CABECERA;

  for (let i = 0; i < cantidad; i++) {
    // Cada entrada es: clave, texto y un byte que no se usa
    const clave = leerTexto(archivo, posicion);
    posicion = posicion + 2 + clave.length * 2;
    const texto = leerTexto(archivo, posicion);
    posicion = posicion + 2 + texto.length * 2 + 1;

    if (empiezaConPrefijoUtil(clave)) {
      textos.set(clave, texto);
    }
  }
}

// Largo en 2 bytes y después el texto, con 2 bytes por letra.
function leerTexto(archivo: Buffer, posicion: number): string {
  const largo = archivo.readUInt16LE(posicion);
  const inicio = posicion + 2;
  return archivo.toString("utf16le", inicio, inicio + largo * 2);
}

function empiezaConPrefijoUtil(clave: string): boolean {
  for (const prefijo of PREFIJOS) {
    if (clave.startsWith(prefijo)) {
      return true;
    }
  }
  return false;
}

// Si no hay traducción, devuelve la clave: es mejor que no informar nada.
function traducir(prefijo: string, clave: string): string {
  const texto = textos.get(prefijo + clave);
  if (texto === undefined || texto === "") {
    return clave;
  }
  return texto;
}

export function nombreDeFaccion(clave: string): string {
  return traducir("factions_screen_name_", clave);
}

export function nombreDeRegion(clave: string): string {
  return traducir("regions_onscreen_", clave);
}

export function nombreDeProvincia(clave: string): string {
  return traducir("provinces_onscreen_", clave);
}

export function nombreDeUnidad(clave: string): string {
  return traducir("land_units_onscreen_name_", clave);
}

export function nombreDeBarco(clave: string): string {
  return traducir("naval_units_onscreen_name_", clave);
}

export function nombreDeClase(clave: string): string {
  return traducir("unit_class_onscreen_", clave);
}

// El juego ya entrega la clave completa, por ejemplo names_name_2147337548.
export function nombreDePersona(claveNombre: string, claveApellido: string): string {
  const nombre = traducir("", claveNombre);
  const apellido = traducir("", claveApellido);
  return (nombre + " " + apellido).trim();
}

export function nombreDeImpuestos(categoria: string): string {
  return traducir("random_localisation_strings_string_tax_level_", categoria);
}

// El mismo edificio cambia de nombre según la cultura de la facción.
// En ciudades conquistadas puede haber edificios que esa cultura no tiene:
// ahí se usa el nombre que le da cualquier otra.
export function nombreDeEdificio(clave: string, cultura: string): string {
  const prefijo = "building_culture_variants_name_" + clave;

  const nombrePropio = textos.get(prefijo + cultura);
  if (nombrePropio !== undefined && nombrePropio !== "") {
    return nombrePropio;
  }

  for (const [claveDeTexto, nombre] of textos) {
    if (claveDeTexto.startsWith(prefijo + "rom_") && nombre !== "") {
      return nombre;
    }
  }
  return clave;
}

export function nombreDeTecnologia(clave: string): string {
  return traducir("technologies_onscreen_name_", clave);
}

export function nombreDeRama(clave: string): string {
  return traducir("technology_node_sets_localised_name_", clave);
}

// Los efectos traen un hueco para el valor, por ejemplo "%+n %% a los impuestos".
export function textoDeEfecto(clave: string, valor: number): string {
  const texto = textos.get("effects_description_" + clave);
  if (texto === undefined) {
    return "";
  }

  let conSigno = String(Math.round(valor * 100) / 100);
  if (valor > 0) {
    conSigno = "+" + conSigno;
  }
  return texto.replace("%+n", conSigno).replace("%n", conSigno).replaceAll("%%", "%");
}

// Dónde se aplica un efecto, por ejemplo "(todas las regiones)".
export function textoDeAlcance(clave: string): string {
  const texto = textos.get("campaign_effect_scopes_localised_text_" + clave);
  if (texto === undefined) {
    return "";
  }
  return texto;
}
