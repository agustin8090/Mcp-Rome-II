// Servidor MCP: es el programa que abre Claude Desktop.
// No usar console.log acá: la salida estándar es el canal de comunicación con Claude.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { cargarTextos } from "./textos.ts";
import {
  DISTANCIA_MAXIMA,
  obtenerAmenazas,
  obtenerEjercitos,
  obtenerEstado,
  obtenerFuerzaEnLugar,
  obtenerRegiones,
  obtenerResumen,
} from "./tools.ts";

const SOLO_LECTURA = { readOnlyHint: true };

const servidor = new McpServer(
  { name: "asesor-rome2", version: "0.1.0" },
  {
    instructions:
      "Consejero de guerra para la partida de Total War: Rome II que el usuario está jugando. " +
      "Todas las tools son de solo lectura. Empezá por get_faction_summary, que es la consulta más liviana. " +
      "Los datos cambian mientras el usuario juega: volvé a consultar antes de aconsejar.",
  },
);

// Convierte el resultado de una tool en la respuesta que espera Claude.
async function responder(consulta: Promise<unknown>) {
  try {
    const resultado = await consulta;
    return { content: [{ type: "text" as const, text: JSON.stringify(resultado) }] };
  } catch (error) {
    let mensaje = String(error);
    if (error instanceof Error) {
      mensaje = error.message;
    }
    return { isError: true, content: [{ type: "text" as const, text: mensaje }] };
  }
}

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

servidor.registerTool(
  "get_status",
  {
    description: "Verifica que el juego responda. Devuelve campaña, turno, estación, dificultad y facción del jugador.",
    annotations: SOLO_LECTURA,
  },
  () => responder(obtenerEstado()),
);

servidor.registerTool(
  "get_faction_summary",
  {
    description:
      "Resumen económico y general de la facción del jugador: oro, comida, impuestos, comercio, " +
      "mantenimiento, cantidad de regiones, ejércitos, flotas y guarniciones.",
    annotations: SOLO_LECTURA,
  },
  () => responder(obtenerResumen()),
);

servidor.registerTool(
  "get_armies",
  {
    description:
      "Lista los ejércitos y flotas del jugador: general, rango, región, coordenadas, " +
      "mantenimiento y unidades con su porcentaje de fuerza. No incluye guarniciones: para eso está get_army_at. " +
      "No informa el movimiento restante, porque el dato del juego no es confiable.",
    inputSchema: {
      incluir_flotas: z.boolean().default(true).describe("Incluye las flotas además de los ejércitos"),
    },
    annotations: SOLO_LECTURA,
  },
  (parametros) => responder(obtenerEjercitos(parametros.incluir_flotas)),
);

servidor.registerTool(
  "get_threats",
  {
    description:
      "Detecta ejércitos ajenos en el territorio del jugador o cerca, ordenados por peligro (mayor puntaje, más peligroso). " +
      "Las distancias son en línea recta. El juego no permite consultar la niebla de guerra: por defecto informa " +
      "las regiones propias y lo que esté a " +
      DISTANCIA_MAXIMA +
      " puntos o menos de una ciudad o ejército del jugador.",
    inputSchema: {
      alcance: z
        .enum(["territorio", "vecinas"])
        .default("vecinas")
        .describe("Busca solo en las regiones propias, o también en las limítrofes"),
      solo_en_guerra: z.boolean().default(true).describe("En false suma también ejércitos neutrales y aliados cercanos"),
      modo_espia: z
        .boolean()
        .default(false)
        .describe("Muestra todo el mapa. Equivale a hacer trampa: usar solo si el usuario lo pide"),
    },
    annotations: SOLO_LECTURA,
  },
  (parametros) => responder(obtenerAmenazas(parametros.alcance, parametros.solo_en_guerra, parametros.modo_espia)),
);

servidor.registerTool(
  "get_army_at",
  {
    description:
      "Muestra qué fuerzas hay en una ciudad o región puntual, propia o ajena: dueño, si está sitiada, ejércitos y guarnición. " +
      "Si está a más de " +
      DISTANCIA_MAXIMA +
      " puntos de las ciudades y ejércitos del jugador, avisa en vez de revelar el dato.",
    inputSchema: {
      lugar: z.string().min(1).describe("Nombre o key de la ciudad o región"),
      modo_espia: z
        .boolean()
        .default(false)
        .describe("Permite ver ciudades lejanas. Equivale a hacer trampa: usar solo si el usuario lo pide"),
    },
    annotations: SOLO_LECTURA,
  },
  (parametros) => responder(obtenerFuerzaEnLugar(parametros.lugar, parametros.modo_espia)),
);

servidor.registerTool(
  "get_regions",
  {
    description:
      "Estado de las regiones del jugador, de peor a mejor orden público: si está sitiada, orden público, riqueza, " +
      "ingresos por impuestos, edificios y espacios vacíos. La comida es de toda la facción: ver get_faction_summary.",
    inputSchema: {
      provincia: z.string().min(1).optional().describe("Filtra por provincia. Sin este dato trae todas"),
      detalle_edificios: z.boolean().default(false).describe("Agrega el nombre de cada edificio"),
    },
    annotations: SOLO_LECTURA,
  },
  (parametros) => responder(obtenerRegiones(parametros.provincia, parametros.detalle_edificios)),
);

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------

cargarTextos();
await servidor.connect(new StdioServerTransport());
