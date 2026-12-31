// Estadísticas fijas de las unidades, leídas de datos/unidades.json.
import fs from "node:fs";
import { RUTA_UNIDADES } from "./config.ts";
import type { Unidad } from "./partida.ts";

// Opciones de tamaño de unidades del juego, respecto del máximo
const ESCALAS = [1, 0.75, 0.5, 0.25];
const MARGEN_DE_REDONDEO = 0.02;

export interface DatosDeUnidad {
  clave: string;
  nombre: string;
  clase: string;
  es_naval: boolean;
  soldados: number; // con el tamaño de unidades en el máximo
  costo: number;
  mantenimiento: number;
  ataque: number;
  defensa: number;
  armadura: number;
  moral: number;
  carga: number;
  danio: number;
  danio_perforante: number;
  contra_infanteria: number;
  contra_grandes: number;
  bloqueo_de_proyectiles: number;
  a_distancia?: { danio: number; danio_perforante: number; alcance: number; municion: number };
}

const unidades = new Map<string, DatosDeUnidad>();

// Si falta el archivo, las demás tools siguen andando.
export function cargarUnidades(): void {
  if (!fs.existsSync(RUTA_UNIDADES)) {
    return;
  }

  const lista: DatosDeUnidad[] = JSON.parse(fs.readFileSync(RUTA_UNIDADES, "utf8"));
  for (const unidad of lista) {
    unidades.set(unidad.clave, unidad);
  }
}

export function hayUnidadesCargadas(): boolean {
  return unidades.size > 0;
}

export function buscarUnidad(clave: string): DatosDeUnidad | undefined {
  return unidades.get(clave);
}

export function listarUnidades(): DatosDeUnidad[] {
  return [...unidades.values()];
}

// El tamaño de unidades cambia de una campaña a otra y el juego no lo informa. Se deduce:
// con la escala correcta, el porcentaje de fuerza de cada unidad da soldados enteros.
// Si ninguna escala sirve, o sirve más de una, devuelve undefined.
export function deducirEscala(unidades: Unidad[]): number | undefined {
  const posibles = ESCALAS.filter((escala) => sirveLaEscala(unidades, escala));

  if (posibles.length === 1) {
    return posibles[0];
  }
  return undefined;
}

function sirveLaEscala(unidades: Unidad[], escala: number): boolean {
  for (const unidad of unidades) {
    const datos = buscarUnidad(unidad.clave);
    if (datos === undefined || datos.es_naval) {
      continue;
    }

    const soldados = (datos.soldados * escala * unidad.fuerza) / 100;
    if (Math.abs(soldados - Math.round(soldados)) > MARGEN_DE_REDONDEO) {
      return false;
    }
  }
  return true;
}
