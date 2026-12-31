// Genera los datos fijos: datos/unidades.json y datos/tecnologias.json.
// Se corre una vez, y de nuevo si el juego se actualiza. No necesita el juego abierto.
import fs from "node:fs";
import path from "node:path";
import { RUTA_TECNOLOGIAS, RUTA_UNIDADES } from "./config.ts";
import { extraerTecnologias } from "./extraerTecnologias.ts";
import { leerTabla } from "./tablas.ts";
import { cargarTextos, nombreDeBarco, nombreDeUnidad } from "./textos.ts";
import type { DatosDeUnidad } from "./unidades.ts";

cargarTextos();

const unidades = leerTabla("main_units");
const terrestres = leerTabla("land_units");
const armas = leerTabla("melee_weapons");
const armasADistancia = leerTabla("missile_weapons");
const proyectiles = leerTabla("projectiles");
const armaduras = leerTabla("unit_armour_types");
const escudos = leerTabla("unit_shield_types");

const resultado: DatosDeUnidad[] = [];

for (const unidad of unidades.values()) {
  // Los datos de combate están repartidos: se juntan por clave, como un JOIN
  const terrestre = buscar(terrestres, unidad.unidad_terrestre);
  const arma = buscar(armas, terrestre.arma);
  const armadura = buscar(armaduras, terrestre.armadura);
  const escudo = buscar(escudos, terrestre.escudo);

  const datos: DatosDeUnidad = {
    clave: unidad.clave,
    nombre: nombreDeUnidad(unidad.unidad_terrestre),
    clase: terrestre.clase,
    es_naval: unidad.es_naval,
    soldados: unidad.soldados,
    costo: unidad.costo,
    mantenimiento: unidad.mantenimiento,
    ataque: terrestre.ataque,
    defensa: terrestre.defensa + escudo.defensa,
    armadura: armadura.valor + escudo.armadura,
    moral: terrestre.moral,
    carga: terrestre.carga,
    danio: arma.danio + arma.danio_perforante,
    danio_perforante: arma.danio_perforante,
    contra_infanteria: arma.contra_infanteria,
    contra_grandes: arma.contra_grandes,
    bloqueo_de_proyectiles: escudo.bloqueo_de_proyectiles,
  };

  if (unidad.es_naval) {
    datos.nombre = datos.nombre + " (" + nombreDeBarco(unidad.unidad_naval) + ")";
  }

  if (terrestre.arma_a_distancia !== undefined) {
    const armaADistancia = buscar(armasADistancia, terrestre.arma_a_distancia);
    const proyectil = buscar(proyectiles, armaADistancia.proyectil);
    datos.a_distancia = {
      danio: proyectil.danio + proyectil.danio_perforante,
      danio_perforante: proyectil.danio_perforante,
      alcance: proyectil.alcance,
      municion: terrestre.municion,
    };
  }

  resultado.push(datos);
}

fs.mkdirSync(path.dirname(RUTA_UNIDADES), { recursive: true });
fs.writeFileSync(RUTA_UNIDADES, JSON.stringify(resultado, null, 1));
console.log("Unidades: " + resultado.length + " en " + RUTA_UNIDADES);

const tecnologias = extraerTecnologias();
fs.writeFileSync(RUTA_TECNOLOGIAS, JSON.stringify(tecnologias, null, 1));
console.log("Ramas de tecnologías: " + tecnologias.arboles.length + " en " + RUTA_TECNOLOGIAS);

function buscar(tabla: Map<string, any>, clave: string) {
  const fila = tabla.get(clave);
  if (fila === undefined) {
    throw new Error("No se encontró " + clave + " en las tablas del juego");
  }
  return fila;
}
