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

## Tools

| Tool | Qué contesta |
|---|---|
| `get_status` | Si el juego responde, campaña, turno, estación, dificultad y facción |
| `get_faction_summary` | Oro, comida, impuestos, comercio, mantenimiento, regiones, ejércitos, flotas y guarniciones |
| `get_armies` | Ejércitos y flotas propios: general, posición, mantenimiento y unidades con su % de fuerza |
| `get_threats` | Ejércitos ajenos en el territorio propio o cerca, ordenados por peligro |
| `get_army_at` | Qué fuerzas hay en una ciudad o región |

El detalle de parámetros y del origen de cada dato está en [docs/tools_implementadas.xlsx](docs/tools_implementadas.xlsx).

**Alcance:** el juego no permite consultar la niebla de guerra. Para aproximarla, solo se informa lo que está en el territorio propio o a 40 puntos o menos de una ciudad o ejército del jugador. El parámetro `modo_espia` ignora ese límite.

### Pendientes

- **Fase 2:** `get_regions`, `get_diplomacy`, `get_technologies`, `export_snapshot`.
- **Fase 3:** `get_unit_info`, `get_building_info`, `get_recruitable_units`.

## Requisitos

- Windows, con Total War: Rome II Emperor Edition. Probado en la versión vanilla, en español y en la campaña principal.
- Node.js 24, que ejecuta TypeScript sin compilar.
- Claude Desktop.

## Instalación

1. Instalar las dependencias:

   ```
   npm install
   ```

2. Poner la ruta del juego en `CARPETA_JUEGO`, dentro de [src/config.ts](src/config.ts).

3. Con el juego cerrado, instalar el mod:

   ```
   npm run instalar
   ```

   Agrega dos cosas a la carpeta del juego, sin modificar archivos originales: `data/asesor_rome2.pack` y la carpeta `asesor_rome2`.

4. En el launcher, abrir el Mod Manager y activar `asesor_rome2`. Si avisa que hay mods desactualizados, elegir "Ignorar esta advertencia".

5. En Claude Desktop, ir a Configuración → Desarrollador, editar la configuración y agregar:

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

6. Cerrar Claude Desktop por completo y volver a abrirlo.

**Para desinstalar:** borrar `data/asesor_rome2.pack` y la carpeta `asesor_rome2` del juego, y sacar `asesor-rome2` de la configuración de Claude Desktop.

## Comandos

| Comando | Para qué sirve |
|---|---|
| `npm run instalar` | Copia los scripts Lua y arma el mod. Con el juego cerrado |
| `npm run actualizar` | Copia solo los scripts Lua. Se puede usar con el juego abierto |
| `npm run diagnostico -- 60` | Consulta al juego durante 60 segundos y muestra cuánto tarda en contestar |
| `npm run simular` | Corre las pruebas con el juego cerrado |

`consultas.lua` se vuelve a leer en cada pedido, así que sus cambios se aplican sin recargar la partida. Los de `asesor.lua` se aplican al volver a cargar la campaña, y los del lado Node al reiniciar Claude Desktop.

`npm run simular` imita el juego con un intérprete Lua y prueba las tools por MCP. Usa el `lua51.dll` que trae OBS Studio, en `C:\Program Files\obs-studio`. También lee los textos del juego, así que necesita que esté instalado.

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
  partida.ts         Forma de los datos que manda Lua
  config.ts          Rutas
pruebas/             Simulador del juego y pruebas de las tools
docs/                Planilla de tools
```

## Límites conocidos

- Durante una batalla, en el menú o mientras se pasa el turno, el juego puede no responder.
- No informa movimiento restante, porque el dato que da el juego no es confiable.
- No informa si un ejército está enfermo ni qué tapa la niebla de guerra: el juego no lo expone.
- No informa ejércitos en alta mar.
- Las distancias son en línea recta y no contemplan caminos, montañas ni mar.
- Los barcos salen con su nombre interno.

## Cuidado al modificar los scripts Lua

- **No usar `string.find`.** En el Lua de Rome II no entiende patrones y, llamada con cuatro parámetros, deja al motor en mal estado: el timer se corta y el juego se cierra más tarde, por ejemplo con el siguiente clic. El simulador la prohíbe para detectarlo.
- Los números son `float` de 4 bytes: los grandes, como la hora en segundos, pierden precisión.
- No consultar la partida antes de `FirstTickAfterWorldCreated`: todavía no terminó de armarse.
- Guardar la partida antes de probar un método nuevo del juego.

## Referencias

- [twr2docs](https://bukowa.github.io/twr2docs): documentación de la API Lua de Rome II, hecha por la comunidad.
- [ConsulScriptum](https://github.com/bukowa/ConsulScriptum): consola de scripting para Rome II, útil como referencia.
