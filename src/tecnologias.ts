// Árboles de tecnologías, leídos de datos/tecnologias.json.
import fs from "node:fs";
import { RUTA_TECNOLOGIAS } from "./config.ts";

export interface Tecnologia {
  clave: string;
  nombre: string;
  nivel: number;
  costo: number;
  requisitos: string[];
  efectos: string[];
}

export interface ArbolDeTecnologias {
  clave: string;
  nombre: string;
  categoria: string;
  // Para quién es. Los que faltan sirven para cualquiera
  campania?: string;
  faccion?: string;
  subcultura?: string;
  cultura?: string;
  tecnologias: Tecnologia[];
}

export interface DatosDeTecnologias {
  subculturas: Record<string, string>;
  arboles: ArbolDeTecnologias[];
}

let datos: DatosDeTecnologias | undefined;

// Si falta el archivo, las demás tools siguen andando.
export function cargarTecnologias(): void {
  if (fs.existsSync(RUTA_TECNOLOGIAS)) {
    datos = JSON.parse(fs.readFileSync(RUTA_TECNOLOGIAS, "utf8"));
  }
}

// Usa los árboles más específicos que existan: de la facción, de su subcultura o de su cultura.
export function buscarArboles(campania: string, faccion: string, cultura: string): ArbolDeTecnologias[] {
  if (datos === undefined) {
    throw new Error("Falta datos/tecnologias.json. Se genera con: npm run extraer");
  }

  const subcultura = datos.subculturas[faccion];
  const deLaCampania = datos.arboles.filter((arbol) => arbol.campania === campania);
  const generales = datos.arboles.filter((arbol) => arbol.campania === undefined);

  for (const arboles of [deLaCampania, generales]) {
    const deLaFaccion = arboles.filter((arbol) => arbol.faccion === faccion);
    if (deLaFaccion.length > 0) {
      return deLaFaccion;
    }

    const deLaSubcultura = arboles.filter((arbol) => arbol.faccion === undefined && arbol.subcultura === subcultura);
    if (deLaSubcultura.length > 0) {
      return deLaSubcultura;
    }

    const deLaCultura = arboles.filter((arbol) => arbol.faccion === undefined && arbol.cultura === cultura);
    if (deLaCultura.length > 0) {
      return deLaCultura;
    }
  }

  throw new Error("No se encontró el árbol de tecnologías de " + faccion);
}
