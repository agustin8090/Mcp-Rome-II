// Arma un archivo .pack (formato PFH4), el que usa Rome 2 para los mods.

const TIPO_MOD = 3;
const LARGO_CABECERA = 28;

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
