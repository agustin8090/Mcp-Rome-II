// Arma los árboles de tecnologías a partir de las tablas del juego.
import { leerFilas, leerSubculturas, leerTabla } from "./tablas.ts";
import type { Fila } from "./tablas.ts";
import type { ArbolDeTecnologias, DatosDeTecnologias, Tecnologia } from "./tecnologias.ts";
import { nombreDeRama, nombreDeTecnologia, textoDeAlcance, textoDeEfecto } from "./textos.ts";

export function extraerTecnologias(): DatosDeTecnologias {
  const tecnologias = leerTabla("technologies");
  const nodos = leerTabla("technology_nodes");
  const requisitosPorNodo = agrupar(leerFilas("technology_node_links"), "nodo");
  const efectosPorTecnologia = agrupar(leerFilas("technology_effects_junction"), "tecnologia");

  // Cada árbol es una rama (economía, tácticas...) de una facción, subcultura o cultura
  const arboles = new Map<string, ArbolDeTecnologias>();
  for (const rama of leerTabla("technology_node_sets").values()) {
    arboles.set(rama.clave, {
      clave: rama.clave,
      nombre: nombreDeRama(rama.clave),
      categoria: rama.categoria,
      campania: rama.campania,
      faccion: rama.faccion,
      subcultura: rama.subcultura,
      cultura: rama.cultura,
      tecnologias: [],
    });
  }

  for (const nodo of nodos.values()) {
    const arbol = arboles.get(nodo.rama);
    const datos = tecnologias.get(nodo.tecnologia);
    if (arbol === undefined || datos === undefined) {
      continue;
    }

    const requisitos: string[] = [];
    for (const enlace of requisitosPorNodo.get(nodo.clave) ?? []) {
      const nodoAnterior = nodos.get(enlace.requiere);
      if (nodoAnterior !== undefined) {
        requisitos.push(nodoAnterior.tecnologia);
      }
    }

    const tecnologia: Tecnologia = {
      clave: nodo.tecnologia,
      nombre: nombreDeTecnologia(nodo.tecnologia),
      nivel: nodo.nivel,
      costo: datos.costo,
      requisitos: requisitos,
      efectos: describirEfectos(efectosPorTecnologia.get(nodo.tecnologia) ?? []),
    };
    arbol.tecnologias.push(tecnologia);
  }

  return { subculturas: leerSubculturas(), arboles: [...arboles.values()] };
}

function agrupar(filas: Fila[], columna: string): Map<string, Fila[]> {
  const grupos = new Map<string, Fila[]>();
  for (const fila of filas) {
    const grupo = grupos.get(fila[columna]);
    if (grupo === undefined) {
      grupos.set(fila[columna], [fila]);
    } else {
      grupo.push(fila);
    }
  }
  return grupos;
}

function describirEfectos(efectos: Fila[]): string[] {
  const textos: string[] = [];

  for (const efecto of efectos) {
    const texto = textoDeEfecto(efecto.efecto, efecto.valor);
    if (texto !== "") {
      textos.push((texto + " " + textoDeAlcance(efecto.alcance)).trim());
    }
  }
  return textos;
}
