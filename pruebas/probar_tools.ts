// Prueba las tools como lo haría Claude Desktop: abre el servidor y le habla por MCP.
// Lo ejecuta simular.ps1, con el juego imitado por simulador.lua.
import assert from "node:assert/strict";
import { setTimeout as esperar } from "node:timers/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const cliente = new Client({ name: "pruebas", version: "0.1.0" });
await cliente.connect(
  new StdioClientTransport({
    command: "node",
    args: ["src/servidor.ts"],
    env: { ...process.env, ASESOR_CARPETA: String(process.env.ASESOR_CARPETA) } as Record<string, string>,
  }),
);

async function llamar(tool: string, parametros: Record<string, unknown> = {}): Promise<any> {
  const respuesta: any = await cliente.callTool({ name: tool, arguments: parametros });
  const texto = respuesta.content[0].text;
  if (respuesta.isError) {
    return { fallo: texto };
  }
  return JSON.parse(texto);
}

// Lista de tools
const lista = await cliente.listTools();
const nombres = lista.tools.map((tool) => tool.name);
assert.deepEqual(nombres, ["get_status", "get_faction_summary", "get_armies", "get_threats", "get_army_at", "get_regions", "get_unit_info", "get_technologies", "get_diplomacy"]);

// get_status
const estado = await llamar("get_status");
console.log("get_status", JSON.stringify(estado));
assert.equal(estado.conectado, true);
assert.equal(estado.turno, 7);
assert.equal(estado.estacion, "Primavera");
assert.equal(estado.dificultad, "Difícil");
assert.equal(estado.faccion, "Egipto");

// get_faction_summary
const resumen = await llamar("get_faction_summary");
console.log("get_faction_summary", JSON.stringify(resumen));
assert.equal(resumen.oro, 12345);
assert.equal(resumen.regiones, 1);
assert.equal(resumen.ejercitos, 2);
assert.equal(resumen.flotas, 1);
assert.equal(resumen.guarniciones, 2);
assert.equal(resumen.mantenimiento_total, 2700);
assert.equal(resumen.nivel_de_impuestos, "Normal");

// get_armies
const todos = await llamar("get_armies");
const sinFlotas = await llamar("get_armies", { incluir_flotas: false });
console.log("get_armies", JSON.stringify(todos.ejercitos[0]));
assert.equal(todos.cantidad, 3);
assert.equal(todos.ejercitos[0].fuerza_promedio, 75);
assert.equal(todos.ejercitos[1].region, "En alta mar");
assert.equal(sinFlotas.cantidad, 2);

// get_threats: primero el que sitia, aunque sea más chico
const amenazas = await llamar("get_threats");
console.log("get_threats", JSON.stringify(amenazas.amenazas[0]));
assert.equal(amenazas.cantidad, 2);
assert.equal(amenazas.amenazas[0].general.sitiando, true);
assert.equal(amenazas.amenazas[0].distancia_a_la_ciudad, 5);
assert.equal(amenazas.amenazas[0].distancia_al_ejercito, 4);
// Hay un tercer enemigo en una región vecina, pero fuera del máximo: solo se ve con modo_espia
assert.equal((await llamar("get_threats", { modo_espia: true })).cantidad, 3);
assert.equal((await llamar("get_threats", { alcance: "territorio" })).cantidad, 1);
assert.equal((await llamar("get_threats", { solo_en_guerra: false })).cantidad, 3);
assert.equal((await llamar("get_threats", { solo_en_guerra: false, modo_espia: true })).cantidad, 5);

// get_army_at
const jerusalen = await llamar("get_army_at", { lugar: "emp_judaea_hierosolyma" });
console.log("get_army_at", JSON.stringify({ ...jerusalen, fuerzas: jerusalen.fuerzas.length }));
assert.equal(jerusalen.fuerzas.length, 3);
const alejandria = await llamar("get_army_at", { lugar: "alejandria" });
assert.equal(alejandria.ciudad, "Alejandría");
assert.equal(alejandria.provincia, "Egipto");
assert.equal(alejandria.sitiada, true);
// Ejército, guarnición, flota de la guarnición y el enemigo que sitia
assert.equal(alejandria.fuerzas.length, 4);
assert.equal(alejandria.fuerzas.filter((fuerza: any) => fuerza.tipo === "guarnición").length, 2);
// Ciudad ajena lejos de las propias, pero al lado de un ejército propio
assert.equal((await llamar("get_army_at", { lugar: "Amonios" })).fuerzas.length, 2);
const roma = await llamar("get_army_at", { lugar: "ROMA" });
assert.equal(roma.fuera_de_alcance, true);
assert.equal(roma.duenio, undefined);
assert.equal((await llamar("get_army_at", { lugar: "roma", modo_espia: true })).fuerzas.length, 1);
assert.match((await llamar("get_army_at", { lugar: "Narnia" })).error, /Narnia/);

// get_regions
const regiones = await llamar("get_regions", { detalle_edificios: true });
console.log("get_regions", JSON.stringify(regiones));
assert.equal(regiones.cantidad, 1);
assert.equal(regiones.regiones[0].ciudad, "Alejandría");
assert.equal(regiones.regiones[0].sitiada, true);
assert.equal(regiones.regiones[0].orden_publico, -30);
assert.equal(regiones.regiones[0].espacios_vacios, 1);
assert.deepEqual(regiones.regiones[0].edificios, ["Templo de Tutatis"]);
assert.equal((await llamar("get_regions", { provincia: "egipto" })).regiones[0].edificios, undefined);
assert.deepEqual((await llamar("get_regions", { provincia: "Galia" })).tus_provincias, ["Egipto"]);

// get_unit_info
const info = await llamar("get_unit_info", { unidades: ["principes", "Rom_Principes_Four", "inexistente"] });
console.log("get_unit_info", JSON.stringify(info));
const principes = info.unidades.find((unidad: any) => unidad.clave === "Rom_Principes");
assert.equal(principes.ataque, 47);
assert.equal(principes.costo, 680);
assert.equal(principes.soldados, 160);
assert.equal(info.unidades.find((unidad: any) => unidad.clave === "Rom_Principes_Four").es_naval, true);
assert.equal(info.problemas[0].buscada, "inexistente");
assert.equal(todos.ejercitos[0].unidades[1].soldados, 79);

// get_technologies
const tecnologias = await llamar("get_technologies");
const impuestos = tecnologias.pendientes.find((una: any) => una.rama === "Economía" && una.disponible);
console.log("get_technologies", tecnologias.cantidad_pendientes, JSON.stringify(tecnologias.investigadas), JSON.stringify(impuestos));
assert.equal(tecnologias.cola_de_investigacion_vacia, true);
assert.equal(tecnologias.cantidad_investigadas, 1);
assert.equal(tecnologias.investigadas["Economía"].length, 1);
assert.equal(impuestos.costo, 400);
assert.equal((await llamar("get_technologies", { estado: "investigadas" })).pendientes, undefined);
assert.match(info.aclaracion, /fábrica/);

// get_diplomacy
const diplomacia = await llamar("get_diplomacy");
console.log("get_diplomacy", JSON.stringify(diplomacia));
assert.deepEqual(diplomacia.en_guerra, [{ faccion: "Seléucidas", actitud: -120, tratados: ["Guerra"] }]);
assert.deepEqual(diplomacia.con_tratados, [{ faccion: "Roma", actitud: 45, tratados: ["Tratado comercial"] }]);
assert.equal((await llamar("get_diplomacy", { faccion: "seleucidas" })).actitud, -120);
assert.match((await llamar("get_diplomacy", { faccion: "Narnia" })).error, /Narnia/);

// Dos pedidos a la vez no se pisan
const juntos = await Promise.all([llamar("get_status"), llamar("get_faction_summary")]);
assert.equal(juntos[0].turno, 7);
assert.equal(juntos[1].oro, 12345);

// Con el juego cerrado: el simulador se apaga solo a los 8 segundos
await esperar(8000);
assert.equal((await llamar("get_status")).conectado, false);
assert.match((await llamar("get_armies")).fallo, /no responde/);

console.log("TODAS LAS PRUEBAS PASARON");
await cliente.close();
