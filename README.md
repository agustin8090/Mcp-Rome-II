# Asesor de guerra para Total War: Rome II

Servidor MCP que lee en vivo una partida de Rome II y le permite a Claude responder preguntas sobre ella:

> *¿Cómo viene mi economía?*
> *¿Hay algún ejército enemigo cerca?*
> *¿Qué tiene el enemigo en Brundisium?*

Es de **solo lectura**: no modifica la partida. Es un proyecto personal, pensado para una sola PC.

## Cómo funciona

```
Claude Desktop  ⇄  servidor MCP (Node)  ⇄  archivos  ⇄  script Lua dentro del juego
```

1. Claude llama a una tool y Node deja un pedido en la carpeta de intercambio (`pedido.txt`).
2. Un script Lua, cargado como mod, revisa esa carpeta una vez por segundo.
3. El script consulta la partida con la API de scripting del propio juego y escribe `respuesta.json`.
4. Node lee la respuesta, traduce los nombres al español, hace los cálculos y le contesta a Claude.

El juego sigue respondiendo aunque su ventana esté en segundo plano.

Los datos que no cambian durante la partida, como las estadísticas de unidades y los árboles de tecnologías, no pasan por Lua: `npm run extraer` los lee de las tablas del juego y los guarda en `datos/`. Esa carpeta no se sube al repo.

## Tools

| Tool | Qué contesta |
|---|---|
| `get_status` | Si el juego responde, campaña, turno, estación, dificultad y facción |
| `get_faction_summary` | Oro, comida, impuestos, comercio, mantenimiento, regiones, ejércitos, flotas y guarniciones |
| `get_armies` | Ejércitos y flotas propios: general, posición, mantenimiento y unidades con sus soldados y % de fuerza |
| `get_threats` | Ejércitos ajenos en el territorio propio o cerca, ordenados por peligro |
| `get_army_at` | Qué fuerzas hay en una ciudad o región |
| `get_regions` | Orden público, riqueza, ingresos, asedios y edificios de las regiones propias |
| `get_diplomacy` | Guerras, alianzas, comercio, pactos y actitud de las demás facciones |
| `get_technologies` | Tecnologías investigadas y pendientes, con costo, efectos y requisitos |
| `get_unit_info` | Estadísticas de fábrica de cada tipo de unidad. Funciona con el juego cerrado |

El detalle de parámetros, las funciones del juego que usa cada tool y el origen de cada dato están en [docs/tools_implementadas.xlsx](docs/tools_implementadas.xlsx).

**Alcance:** el juego no permite consultar la niebla de guerra. Para aproximarla, solo se informa lo que está en el territorio propio o a 40 puntos o menos de una ciudad o ejército del jugador. El parámetro `modo_espia` ignora ese límite.

### Pendientes

- **Fase 2:** `export_snapshot`.
- **Fase 3:** `get_building_info`, `get_recruitable_units`.

## Requisitos

- Claude Desktop.

## Instalación

1. Instalar las dependencias:

   ```
   npm install
   ```

2. Poner la ruta del juego en `CARPETA_JUEGO`, dentro de [src/config.ts](src/config.ts).

3. Generar los datos fijos en `datos/`:

   ```
   npm run extraer
   ```

4. Con el juego cerrado, instalar el mod:

   ```
   npm run instalar
   ```

   Agrega dos cosas a la carpeta del juego, sin modificar archivos originales: `data/asesor_rome2.pack` y la carpeta `asesor_rome2`.

5. En el launcher, abrir el Mod Manager y activar `asesor_rome2`. Si avisa que hay mods desactualizados, elegir "Ignorar esta advertencia".

6. En Claude Desktop, ir a Configuración → Desarrollador, editar la configuración y agregar:

   ```json
   {
     "mcpServers": {
       "asesor-rome2": {
         "command": "node",
         "args": ["C:\\ruta\\al\\proyecto\\src\\servidor.ts"]
       }
     }
   }
   ```

7. Cerrar Claude Desktop por completo y volver a abrirlo.

**Para desinstalar:** borrar `data/asesor_rome2.pack` y la carpeta `asesor_rome2` del juego, y sacar `asesor-rome2` de la configuración de Claude Desktop.

## Comandos

| Comando | Para qué sirve |
|---|---|
| `npm run instalar` | Copia los scripts Lua y arma el mod. Con el juego cerrado |
| `npm run extraer` | Regenera `datos/`. Hace falta si el juego se actualiza |
| `npm run actualizar` | Copia solo los scripts Lua. Se puede usar con el juego abierto |
| `npm run diagnostico -- 60` | Consulta al juego durante 60 segundos y muestra cuánto tarda en contestar |
| `npm run simular` | Corre las pruebas con el juego cerrado |

`consultas.lua` se vuelve a leer en cada pedido, así que sus cambios se aplican sin recargar la partida. Los de `asesor.lua` se aplican al volver a cargar la campaña, y los del lado Node al reiniciar Claude Desktop.

`npm run simular` imita el juego con un intérprete Lua y prueba las tools por MCP. Usa el `lua51.dll` que trae OBS Studio, en `C:\Program Files\obs-studio`. También usa los textos del juego y los archivos de `datos/`, así que necesita el juego instalado y haber corrido `npm run extraer`.

## Estructura

```
lua/
  all_scripted.lua   Punto de entrada del mod: el original del juego más la carga del asesor
  asesor.lua         Timer y lectura de pedidos
  consultas.lua      Consultas permitidas y armado del JSON
src/
  servidor.ts        Servidor MCP y definición de las tools
  tools.ts           Lógica de cada tool: traducción, distancias y peligro
  puente.ts          Ida y vuelta de archivos con el juego
  textos.ts          Nombres en español, leídos de los archivos del juego
  pack.ts            Lectura y armado de archivos .pack
  tablas.ts          Lectura de las tablas del juego
  extraer.ts         Genera datos/ a partir de las tablas
  unidades.ts        Estadísticas de unidades y cálculo de soldados
  tecnologias.ts     Árbol de tecnologías de cada facción
  partida.ts         Forma de los datos que manda Lua
  config.ts          Rutas
pruebas/             Simulador del juego y pruebas de las tools
docs/                Planilla de tools
```

## Límites conocidos

- El menú de Escape pausa el juego y también al asesor. Durante una batalla o mientras se pasa el turno tampoco responde.
- No informa movimiento restante, porque el dato que da el juego no es confiable.
- No informa si un ejército está enfermo ni qué tapa la niebla de guerra: el juego no lo expone.
- No informa ejércitos en alta mar.
- `get_diplomacy` puede nombrar facciones que el jugador todavía no descubrió.
- Las distancias son en línea recta y no contemplan caminos, montañas ni mar.
- No informa sanidad ni miseria: el juego devuelve 0 en todas las regiones.
- Las estadísticas de unidades son de fábrica: no incluyen tecnologías, mejoras ni experiencia.
- La cantidad de soldados se omite cuando no hay unidades incompletas para deducir el tamaño de unidades de la campaña.

## Referencias

- [twr2docs](https://bukowa.github.io/twr2docs): documentación de la API Lua de Rome II, hecha por la comunidad.
- [ConsulScriptum](https://github.com/bukowa/ConsulScriptum): consola de scripting para Rome II, útil como referencia.
