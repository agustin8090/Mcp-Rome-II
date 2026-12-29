// Lee y arma archivos .pack (formato PFH4), donde Rome 2 guarda sus datos y los mods.
import fs from "node:fs";

const TIPO_MOD = 3;
const LARGO_CABECERA = 28;
const INDICE_CON_FECHAS = 0x40;

export interface ArchivoDelPack {
  ruta: string; // con barras invertidas, por ejemplo lua_scripts\all_scripted.lua
  contenido: Buffer;
}

export function armarPack(archivos: ArchivoDelPack[]): Buffer {
  // Índice: tamaño y ruta de cada archivo, la ruta termina en un byte cero
  const partesIndice: Buffer[] = [];
  const contenidos: Buffer[] = [];

  for (const archivo of archivos) {
    const largo = Buffer.alloc(4);
    largo.writeUInt32LE(archivo.contenido.length, 0);

    partesIndice.push(largo);
    partesIndice.push(Buffer.from(archivo.ruta + "\0", "latin1"));
    contenidos.push(archivo.contenido);
  }

  const indice = Buffer.concat(partesIndice);

  // Cabecera
  const fechaEnSegundos = Math.floor(Date.now() / 1000);
  const cabecera = Buffer.alloc(LARGO_CABECERA);
  cabecera.write("PFH4", 0, "latin1");
  cabecera.writeUInt32LE(TIPO_MOD, 4);
  cabecera.writeUInt32LE(0, 8); // packs de los que depende
  cabecera.writeUInt32LE(0, 12); // tamaño del índice de dependencias
  cabecera.writeUInt32LE(archivos.length, 16);
  cabecera.writeUInt32LE(indice.length, 20);
  cabecera.writeUInt32LE(fechaEnSegundos, 24);

  return Buffer.concat([cabecera, indice, ...contenidos]);
}

// Busca un archivo dentro de un .pack y devuelve su contenido, sin leer el pack entero.
export function leerArchivoDelPack(rutaPack: string, rutaBuscada: string): Buffer {
  const pack = fs.openSync(rutaPack, "r");

  try {
    // Cabecera
    const cabecera = leerBytes(pack, 0, LARGO_CABECERA);
    const opciones = cabecera.readUInt32LE(4);
    const largoDependencias = cabecera.readUInt32LE(12);
    const cantidadArchivos = cabecera.readUInt32LE(16);
    const largoIndice = cabecera.readUInt32LE(20);
    const tieneFechas = (opciones & INDICE_CON_FECHAS) !== 0;

    // Índice: los contenidos vienen después, uno atrás del otro y en el mismo orden
    const inicioIndice = LARGO_CABECERA + largoDependencias;
    const indice = leerBytes(pack, inicioIndice, largoIndice);
    let posicionIndice = 0;
    let posicionContenido = inicioIndice + largoIndice;

    for (let i = 0; i < cantidadArchivos; i++) {
      const largo = indice.readUInt32LE(posicionIndice);
      posicionIndice = posicionIndice + 4;
      if (tieneFechas) {
        posicionIndice = posicionIndice + 4;
      }

      const finRuta = indice.indexOf(0, posicionIndice);
      const ruta = indice.toString("latin1", posicionIndice, finRuta);
      posicionIndice = finRuta + 1;

      if (ruta === rutaBuscada) {
        return leerBytes(pack, posicionContenido, largo);
      }
      posicionContenido = posicionContenido + largo;
    }
  } finally {
    fs.closeSync(pack);
  }

  throw new Error("No se encontró " + rutaBuscada + " en " + rutaPack);
}

function leerBytes(archivo: number, posicion: number, largo: number): Buffer {
  const bytes = Buffer.alloc(largo);
  fs.readSync(archivo, bytes, 0, largo, posicion);
  return bytes;
}
