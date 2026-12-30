// Lógica de las tools: pide los datos crudos al juego, los traduce y calcula lo que falta.
import type { Fuerza, Mapa, Region, RegionPropia, Unidad } from "./partida.ts";
import { consultarJuego, JUEGO_NO_RESPONDE } from "./puente.ts";
import {
  nombreDeClase,
  nombreDeEdificio,
  nombreDeFaccion,
  nombreDeImpuestos,
  nombreDePersona,
  nombreDeProvincia,
  nombreDeRegion,
  nombreDeUnidad,
} from "./textos.ts";

// Puntos para ordenar las amenazas
const PUNTOS_POR_SITIAR = 40;
const PUNTOS_POR_INVADIR = 20;
const PUNTOS_POR_CERCANIA = 20;

// Lo ajeno que esté más lejos que esto de tus ciudades y ejércitos no se informa,
// salvo que esté en tu territorio. Imita a la niebla de guerra, que el juego no deja consultar.
export const DISTANCIA_MAXIMA = 40;

// El juego informa la estación con un número, en este orden
const ESTACIONES = ["Primavera", "Verano", "Otoño", "Invierno"];

const DIFICULTADES: Record<string, string> = {
  "1": "Fácil",
  "0": "Normal",
  "-1": "Difícil",
  "-2": "Muy difícil",
  "-3": "Legendaria",
};

// ---------------------------------------------------------------------------
// get_status
// ---------------------------------------------------------------------------

export async function obtenerEstado() {
  let estado;

  try {
    estado = await consultarJuego("estado");
  } catch (error) {
    // Acá que el juego no conteste es una respuesta válida, no una falla
    if (error instanceof Error && error.message === JUEGO_NO_RESPONDE) {
      return { conectado: false, motivo: JUEGO_NO_RESPONDE };
    }
    throw error;
  }

  let dificultad = DIFICULTADES[String(estado.dificultad)];
  if (dificultad === undefined) {
    dificultad = "Desconocida (" + estado.dificultad + ")";
  }

  return {
    conectado: true,
    campania: estado.campania,
    turno: estado.turno,
    estacion: ESTACIONES[estado.estacion],
    dificultad: dificultad,
    faccion: nombreDeFaccion(estado.faccion),
    es_tu_turno: estado.es_tu_turno,
  };
}

// ---------------------------------------------------------------------------
// get_faction_summary
// ---------------------------------------------------------------------------

export async function obtenerResumen() {
  const resumen = await consultarJuego("faccion");

  // El juego a veces informa 0 % aunque haya ejércitos con costo: en ese caso el dato no sirve
  let porcentaje: number | undefined = redondear(resumen.porcentaje_mantenimiento);
  if (porcentaje === 0 && resumen.mantenimiento > 0) {
    porcentaje = undefined;
  }

  return {
    faccion: nombreDeFaccion(resumen.faccion),
    oro: resumen.oro,
    comida: resumen.comida,
    hay_escasez_de_comida: resumen.hay_escasez,
    nivel_de_impuestos: nombreDeImpuestos(String(resumen.categoria_impuestos)),
    comercio: redondear(resumen.comercio),
    mantenimiento_total: resumen.mantenimiento,
    porcentaje_de_gasto_en_mantenimiento: porcentaje,
    regiones: resumen.regiones,
    ejercitos: resumen.ejercitos,
    flotas: resumen.flotas,
    guarniciones: resumen.guarniciones,
    ejercitos_enemigos_en_tu_territorio: resumen.ejercitos_invasores,
  };
}

// ---------------------------------------------------------------------------
// get_armies
// ---------------------------------------------------------------------------

export async function obtenerEjercitos(incluirFlotas: boolean) {
  const respuesta = await consultarJuego("ejercitos");
  const ejercitos = [];

  for (const fuerza of respuesta.fuerzas as Fuerza[]) {
    // Las guarniciones no se pueden mover: se consultan con get_army_at
    if (fuerza.es_guarnicion) {
      continue;
    }
    if (fuerza.es_flota && !incluirFlotas) {
      continue;
    }
    ejercitos.push(describirFuerza(fuerza));
  }

  return { cantidad: ejercitos.length, ejercitos: ejercitos };
}

// ---------------------------------------------------------------------------
// get_threats
// ---------------------------------------------------------------------------

export async function obtenerAmenazas(alcance: string, soloEnGuerra: boolean, modoEspia: boolean) {
  const mapa = await pedirMapa(modoEspia);
  const amenazas = [];

  for (const fuerza of mapa.fuerzas) {
    if (!esPosibleAmenaza(fuerza, mapa, soloEnGuerra)) {
      continue;
    }

    const region = buscarRegion(mapa, fuerza.region);
    const enTuTerritorio = region !== undefined && region.alcance === "propia";
    if (alcance === "territorio" && !enTuTerritorio && !modoEspia) {
      continue;
    }

    if (!modoEspia && !estaALaVista(mapa, fuerza)) {
      continue;
    }

    const ciudad = buscarCiudadPropiaMasCercana(mapa, fuerza.general);
    const ejercito = buscarEjercitoPropioMasCercano(mapa, fuerza.general);
    const amenaza = {
      peligro: calcularPeligro(mapa, fuerza, enTuTerritorio),
      en_tu_territorio: enTuTerritorio,
      en_guerra: mapa.en_guerra_con.includes(fuerza.faccion),
      ciudad_propia_mas_cercana: ciudad.nombre,
      distancia_a_la_ciudad: ciudad.distancia,
      ejercito_propio_mas_cercano: ejercito.nombre,
      distancia_al_ejercito: ejercito.distancia,
      ...describirFuerza(fuerza),
    };
    amenazas.push(amenaza);
  }

  amenazas.sort((a, b) => b.peligro - a.peligro);

  return {
    alcance_consultado: describirAlcance(alcance, modoEspia),
    en_guerra_con: mapa.en_guerra_con.map(nombreDeFaccion),
    cantidad: amenazas.length,
    amenazas: amenazas,
  };
}

function esPosibleAmenaza(fuerza: Fuerza, mapa: Mapa, soloEnGuerra: boolean): boolean {
  if (fuerza.faccion === mapa.jugador) {
    return false;
  }

  // Las guarniciones no salen de su ciudad
  if (fuerza.es_guarnicion) {
    return false;
  }

  if (soloEnGuerra) {
    return mapa.en_guerra_con.includes(fuerza.faccion);
  }
  return true;
}

// Cuanto más grande, más cerca y más agresivo, más puntos.
function calcularPeligro(mapa: Mapa, fuerza: Fuerza, enTuTerritorio: boolean): number {
  let puntos = contarUnidadesCompletas(fuerza.unidades);

  if (enTuTerritorio) {
    puntos = puntos + PUNTOS_POR_INVADIR;
  }
  if (enTuTerritorio && fuerza.general !== undefined && fuerza.general.sitiando) {
    puntos = puntos + PUNTOS_POR_SITIAR;
  }

  const distancia = calcularDistanciaAlJugador(mapa, fuerza.general);
  const cercania = Math.max(0, 1 - distancia / DISTANCIA_MAXIMA);
  puntos = puntos + PUNTOS_POR_CERCANIA * cercania;

  return redondear(puntos);
}

function describirAlcance(alcance: string, modoEspia: boolean): string {
  if (modoEspia) {
    return "Todo el mapa (modo espía)";
  }
  if (alcance === "territorio") {
    return "Solo tus regiones";
  }
  return "Tus regiones, y hasta " + DISTANCIA_MAXIMA + " puntos de tus ciudades y ejércitos. No se informa lo que esté en alta mar.";
}

// ---------------------------------------------------------------------------
// get_army_at
// ---------------------------------------------------------------------------

export async function obtenerFuerzaEnLugar(lugar: string, modoEspia: boolean) {
  const mapa = await pedirMapa(modoEspia);
  const encontradas = buscarRegionesPorNombre(mapa, lugar);

  if (encontradas.length === 0) {
    return { error: "No hay ninguna región o ciudad llamada «" + lugar + "» en esta campaña." };
  }
  if (encontradas.length > 1) {
    const opciones = encontradas.map((region) => nombreDeRegion(region.clave));
    return { error: "Hay más de una región que coincide. Indicá cuál.", opciones: opciones };
  }

  const region = encontradas[0];
  const ciudadALaVista = region.alcance === "propia" || calcularDistanciaAlJugador(mapa, region) <= DISTANCIA_MAXIMA;
  if (!modoEspia && !ciudadALaVista) {
    return {
      ciudad: nombreDeRegion(region.clave),
      fuera_de_alcance: true,
      aviso:
        "Está a más de " + DISTANCIA_MAXIMA + " puntos de tus ciudades y ejércitos, así que no se informa qué hay ahí. " +
        "Para verla igual existe modo_espia.",
    };
  }

  const fuerzas = [];
  for (const fuerza of mapa.fuerzas) {
    if (fuerza.region !== region.clave) {
      continue;
    }
    if (modoEspia || estaALaVista(mapa, fuerza)) {
      fuerzas.push(describirFuerza(fuerza));
    }
  }

  return {
    ciudad: nombreDeRegion(region.clave),
    provincia: nombreDeProvincia(String(region.provincia)),
    duenio: nombreDeFaccion(String(region.duenio)),
    es_tuya: region.duenio === mapa.jugador,
    en_guerra_con_el_duenio: mapa.en_guerra_con.includes(String(region.duenio)),
    sitiada: region.sitiada,
    fuerzas: fuerzas,
  };
}

// Si un nombre coincide exacto se usa ese; si no, los que contengan el texto buscado.
function buscarRegionesPorNombre(mapa: Mapa, lugar: string): Region[] {
  const buscado = normalizar(lugar);
  const parciales: Region[] = [];

  for (const region of mapa.regiones) {
    const nombre = normalizar(nombreDeRegion(region.clave));

    if (nombre === buscado || region.clave === lugar) {
      return [region];
    }
    if (nombre.includes(buscado)) {
      parciales.push(region);
    }
  }

  return parciales;
}

// ---------------------------------------------------------------------------
// get_regions
// ---------------------------------------------------------------------------

export async function obtenerRegiones(provincia: string | undefined, detalleEdificios: boolean) {
  const respuesta = await consultarJuego("regiones");
  const regiones = [];
  const provincias = new Set<string>();

  for (const region of respuesta.regiones as RegionPropia[]) {
    const nombreProvincia = nombreDeProvincia(region.provincia);
    provincias.add(nombreProvincia);

    if (provincia !== undefined && !coincideProvincia(region, provincia)) {
      continue;
    }
    regiones.push(describirRegionPropia(region, respuesta.cultura, detalleEdificios));
  }

  if (provincia !== undefined && regiones.length === 0) {
    return { error: "No tenés regiones en la provincia «" + provincia + "».", tus_provincias: [...provincias] };
  }

  // Primero las que tienen peor orden público
  regiones.sort((a, b) => a.orden_publico - b.orden_publico);
  return { cantidad: regiones.length, regiones: regiones };
}

function coincideProvincia(region: RegionPropia, buscada: string): boolean {
  return region.provincia === buscada || normalizar(nombreDeProvincia(region.provincia)) === normalizar(buscada);
}

function describirRegionPropia(region: RegionPropia, cultura: string, detalleEdificios: boolean) {
  let edificios: string[] | undefined;
  if (detalleEdificios) {
    edificios = region.edificios.map((clave) => nombreDeEdificio(clave, cultura));
  }

  return {
    ciudad: nombreDeRegion(region.clave),
    provincia: nombreDeProvincia(region.provincia),
    sitiada: region.sitiada,
    orden_publico: redondear(region.orden_publico),
    riqueza: redondear(region.riqueza),
    ingresos_por_impuestos: redondear(region.impuestos),
    cantidad_de_edificios: region.edificios.length,
    espacios_vacios: region.espacios - region.edificios.length,
    edificios: edificios,
  };
}

// ---------------------------------------------------------------------------
// Distancias: en línea recta, no contemplan caminos, montañas ni mar
// ---------------------------------------------------------------------------

interface Punto {
  x?: number;
  y?: number;
}

// Si falta alguna posición devuelve infinito, o sea "lejísimos".
function calcularDistancia(desde: Punto | undefined, hasta: Punto | undefined): number {
  if (desde === undefined || desde.x === undefined || desde.y === undefined) {
    return Infinity;
  }
  if (hasta === undefined || hasta.x === undefined || hasta.y === undefined) {
    return Infinity;
  }
  return Math.hypot(desde.x - hasta.x, desde.y - hasta.y);
}

function buscarCiudadPropiaMasCercana(mapa: Mapa, punto: Punto | undefined) {
  let nombre: string | undefined;
  let menorDistancia = Infinity;

  for (const region of mapa.regiones) {
    if (region.alcance !== "propia") {
      continue;
    }

    const distancia = calcularDistancia(region, punto);
    if (distancia < menorDistancia) {
      menorDistancia = distancia;
      nombre = nombreDeRegion(region.clave);
    }
  }

  return { nombre: nombre, distancia: redondear(menorDistancia) };
}

function buscarEjercitoPropioMasCercano(mapa: Mapa, punto: Punto | undefined) {
  let nombre: string | undefined;
  let menorDistancia = Infinity;

  for (const fuerza of mapa.fuerzas) {
    if (fuerza.faccion !== mapa.jugador || fuerza.es_guarnicion || fuerza.general === undefined) {
      continue;
    }

    const distancia = calcularDistancia(fuerza.general, punto);
    if (distancia < menorDistancia) {
      menorDistancia = distancia;
      nombre = nombreDePersona(fuerza.general.nombre, fuerza.general.apellido);
    }
  }

  return { nombre: nombre, distancia: redondear(menorDistancia) };
}

// Distancia a lo más cercano que tenga el jugador, sea una ciudad o un ejército.
function calcularDistanciaAlJugador(mapa: Mapa, punto: Punto | undefined): number {
  const ciudad = buscarCiudadPropiaMasCercana(mapa, punto);
  const ejercito = buscarEjercitoPropioMasCercano(mapa, punto);
  return Math.min(ciudad.distancia, ejercito.distancia);
}

function estaALaVista(mapa: Mapa, fuerza: Fuerza): boolean {
  if (fuerza.faccion === mapa.jugador) {
    return true;
  }

  const region = buscarRegion(mapa, fuerza.region);
  if (region !== undefined && region.alcance === "propia") {
    return true;
  }

  return calcularDistanciaAlJugador(mapa, fuerza.general) <= DISTANCIA_MAXIMA;
}

// ---------------------------------------------------------------------------
// Funciones compartidas
// ---------------------------------------------------------------------------

async function pedirMapa(modoEspia: boolean): Promise<Mapa> {
  if (modoEspia) {
    return await consultarJuego("mapa_completo");
  }
  return await consultarJuego("mapa_cercano");
}

function buscarRegion(mapa: Mapa, clave: string | undefined): Region | undefined {
  for (const region of mapa.regiones) {
    if (region.clave === clave) {
      return region;
    }
  }
  return undefined;
}

function describirFuerza(fuerza: Fuerza) {
  let tipo = "ejército";
  if (fuerza.es_guarnicion) {
    tipo = "guarnición";
  } else if (fuerza.es_flota) {
    tipo = "flota";
  }

  let region = "En alta mar";
  if (fuerza.region !== undefined) {
    region = nombreDeRegion(fuerza.region);
  }

  return {
    tipo: tipo,
    faccion: nombreDeFaccion(fuerza.faccion),
    region: region,
    dentro_de_la_ciudad: fuerza.en_ciudad,
    general: describirGeneral(fuerza),
    mantenimiento: fuerza.mantenimiento,
    cantidad_de_unidades: fuerza.unidades.length,
    fuerza_promedio: calcularFuerzaPromedio(fuerza.unidades),
    unidades: fuerza.unidades.map(describirUnidad),
  };
}

function describirGeneral(fuerza: Fuerza) {
  if (fuerza.general === undefined || fuerza.es_guarnicion) {
    return undefined;
  }

  // No se informa el movimiento restante: el juego devuelve 100 con la barra vacía
  // y 0 dentro de las ciudades, así que llevaría a consejos equivocados
  return {
    nombre: nombreDePersona(fuerza.general.nombre, fuerza.general.apellido),
    rango: fuerza.general.rango,
    coordenadas: [fuerza.general.x, fuerza.general.y],
    sitiando: fuerza.general.sitiando,
  };
}

function describirUnidad(unidad: Unidad) {
  return {
    nombre: nombreDeUnidad(unidad.clave),
    clase: nombreDeClase(unidad.clase),
    porcentaje_de_fuerza: redondear(unidad.fuerza),
  };
}

function calcularFuerzaPromedio(unidades: Unidad[]): number {
  if (unidades.length === 0) {
    return 0;
  }

  let suma = 0;
  for (const unidad of unidades) {
    suma = suma + unidad.fuerza;
  }
  return redondear(suma / unidades.length);
}

// Dos unidades al 50 % cuentan como una completa.
function contarUnidadesCompletas(unidades: Unidad[]): number {
  let suma = 0;
  for (const unidad of unidades) {
    suma = suma + unidad.fuerza / 100;
  }
  return suma;
}

function redondear(numero: number): number {
  return Math.round(numero);
}

// Sin mayúsculas ni acentos, para comparar nombres.
function normalizar(texto: string): string {
  const separado = texto.trim().toLowerCase().normalize("NFD");
  return separado.replace(/[\u0300-\u036f]/g, "");
}
