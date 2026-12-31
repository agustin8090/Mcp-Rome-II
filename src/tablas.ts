// Lee las tablas de datos fijos del juego (carpeta db de data_rome2.pack).
import { RUTA_PACK_DE_TABLAS } from "./config.ts";
import { leerArchivoDelPack } from "./pack.ts";

const MARCA_IDENTIFICADOR = 0xfffcfefd;
const MARCA_VERSION = 0xfffefdfc;

export type Fila = Record<string, any>;

// Columnas de cada tabla, en el orden en que están guardadas.
// Tipos: i entero, f decimal, b verdadero o falso, s texto, o texto opcional.
// Un guion bajo marca las columnas que no se usan.
const COLUMNAS: Record<string, string> = {
  main_units:
    "_:i _:b _:s _:i es_naval:b unidad_terrestre:s soldados:i _:i _:i unidad_naval:o _:i _:i _:i _:i costo:i _:o _:o " +
    "clave:s mantenimiento:i _:o _:i _:b _:b _:b _:b _:b _:b _:b _:i _:i _:b _:o _:s _:o",
  land_units:
    "_:i municion:i armadura:s _:i _:s carga:i clase:s _:i _:i _:i _:s clave:s _:o _:s ataque:i defensa:i moral:i _:i _:o _:i " +
    "_:o _:i arma:s arma_a_distancia:o _:i escudo:s _:s _:s _:s _:b _:s _:i _:s _:o _:o _:b _:f _:f _:i _:o _:f _:f _:o _:i _:i " +
    "_:b _:o _:s _:s _:s _:f",
  melee_weapons: "_:b _:b _:i contra_grandes:i contra_infanteria:i clave:s danio:i danio_perforante:i _:i _:b _:f _:s _:s",
  missile_weapons: "clave:s _:b proyectil:s _:b",
  projectiles:
    "clave:s _:s _:s _:o _:s _:i _:s alcance:i _:i _:i _:f _:f _:i danio:i danio_perforante:i _:o _:o _:b _:b _:f _:f _:f _:f _:f " +
    "_:i _:i _:i _:o _:o _:s _:f _:b _:o _:b",
  technologies: "clave:s _:s _:i costo:i _:s _:i _:i _:i _:i _:b _:b _:s _:i _:i _:i _:b _:b _:b",
  technology_nodes: "_:o _:o _:i clave:s tecnologia:s rama:s nivel:i",
  technology_node_sets: "campania:o faccion:o cultura:o subcultura:o clave:s categoria:s",
  technology_node_links: "nodo:s _:i requiere:s _:i _:i",
  technology_effects_junction: "tecnologia:s efecto:s alcance:s valor:f",
  unit_armour_types: "valor:i _:b _:s clave:s _:b _:s _:s",
  unit_shield_types: "clave:s defensa:i armadura:i _:s bloqueo_de_proyectiles:i",
};

// Devuelve las filas de la tabla, buscables por clave.
export function leerTabla(nombre: string): Map<string, Fila> {
  const filas = new Map<string, Fila>();
  for (const fila of leerFilas(nombre)) {
    filas.set(fila.clave, fila);
  }
  return filas;
}

export function leerFilas(nombre: string): Fila[] {
  const archivo = abrirTabla(nombre);
  const columnas = COLUMNAS[nombre].split(" ");
  let posicion = saltarCabecera(archivo);

  const cantidad = archivo.readUInt32LE(posicion);
  posicion = posicion + 4;

  const filas: Fila[] = [];
  for (let i = 0; i < cantidad; i++) {
    const fila: Fila = {};

    for (const columna of columnas) {
      const [nombreColumna, tipo] = columna.split(":");
      const leido = leerValor(archivo, posicion, tipo);
      posicion = posicion + leido.largo;

      if (nombreColumna !== "_") {
        fila[nombreColumna] = leido.valor;
      }
    }
    filas.push(fila);
  }

  // Si las columnas están bien, la última fila termina justo en el final del archivo
  if (posicion !== archivo.length) {
    throw new Error("La tabla " + nombre + " cambió de formato: hay que revisar sus columnas");
  }
  return filas;
}

// De la tabla de facciones solo hace falta la subcultura, que está cerca del comienzo de
// cada fila: la clave, 8 bytes y la subcultura, que siempre empieza con "sc_".
export function leerSubculturas(): Record<string, string> {
  const archivo = abrirTabla("factions");
  const inicio = saltarCabecera(archivo);
  const cantidad = archivo.readUInt32LE(inicio);
  const subculturas: Record<string, string> = {};

  for (let posicion = inicio + 4; posicion < archivo.length - 20; posicion++) {
    const largo = archivo.readUInt16LE(posicion);
    const posicionSubcultura = posicion + 2 + largo + 8;
    if (largo < 3 || largo > 60 || posicionSubcultura > archivo.length - 5) {
      continue;
    }

    const faccion = leerTexto(archivo, posicion).valor;
    const subcultura = leerTexto(archivo, posicionSubcultura).valor;
    if (/^\w+$/.test(faccion) && /^sc_\w+$/.test(subcultura)) {
      subculturas[faccion] = subcultura;
    }
  }

  if (Object.keys(subculturas).length !== cantidad) {
    throw new Error("La tabla factions cambió de formato: hay que revisar cómo se lee");
  }
  return subculturas;
}

function abrirTabla(nombre: string): Buffer {
  return leerArchivoDelPack(RUTA_PACK_DE_TABLAS, "db\\" + nombre + "_tables\\" + nombre);
}

// Antes de los datos hay un identificador y una versión, los dos opcionales.
function saltarCabecera(archivo: Buffer): number {
  let posicion = 0;

  if (archivo.readUInt32LE(posicion) === MARCA_IDENTIFICADOR) {
    const letras = archivo.readUInt16LE(posicion + 4);
    posicion = posicion + 6 + letras * 2;
  }
  if (archivo.readUInt32LE(posicion) === MARCA_VERSION) {
    posicion = posicion + 8;
  }
  return posicion + 1;
}

function leerValor(archivo: Buffer, posicion: number, tipo: string) {
  if (tipo === "i") {
    return { valor: archivo.readInt32LE(posicion), largo: 4 };
  }
  if (tipo === "f") {
    return { valor: archivo.readFloatLE(posicion), largo: 4 };
  }
  if (tipo === "b") {
    return { valor: archivo[posicion] === 1, largo: 1 };
  }
  if (tipo === "o") {
    if (archivo[posicion] === 0) {
      return { valor: undefined, largo: 1 };
    }
    const texto = leerTexto(archivo, posicion + 1);
    return { valor: texto.valor, largo: texto.largo + 1 };
  }
  return leerTexto(archivo, posicion);
}

function leerTexto(archivo: Buffer, posicion: number) {
  const largo = archivo.readUInt16LE(posicion);
  const inicio = posicion + 2;
  return { valor: archivo.toString("utf8", inicio, inicio + largo), largo: largo + 2 };
}
