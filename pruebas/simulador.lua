-- Imita lo mínimo de Rome 2 para probar el asesor con el juego cerrado.
-- simular.ps1 define SIMULADOR_ENTRADA (all_scripted.lua ya instalado) y SIMULADOR_SEGUNDOS.

-- Eventos y módulos que carga all_scripted.lua
local eventos = {
	FirstTickAfterWorldCreated = {},
	TimeTrigger = {},
	FactionTurnStart = {},
	SavingGame = {}
}

local function modulo_vacio()
	return {}
end

package.preload["data.lua_scripts.export_triggers"] = function() return { events = eventos } end
package.preload["data.lua_scripts.export_ancillaries"] = modulo_vacio
package.preload["data.lua_scripts.export_historic_characters"] = modulo_vacio
package.preload["data.lua_scripts.export_missions"] = modulo_vacio
package.preload["data.lua_scripts.export_encyclopedia"] = modulo_vacio
package.preload["data.lua_scripts.export_experience"] = modulo_vacio
package.preload["data.lua_scripts.export_political_triggers"] = modulo_vacio

-- Facciones
local function crear_faccion(nombre, es_humana, oro)
	local faccion = {}
	function faccion:name() return nombre end
	function faccion:is_human() return es_humana end
	function faccion:treasury() return oro end
	return faccion
end

local facciones = {
	crear_faccion("rom_rome", false, 9000),
	crear_faccion("rom_ptolemaics", true, 12345)
}

local lista_facciones = {}
function lista_facciones:num_items() return #facciones end
function lista_facciones:item_at(i) return facciones[i + 1] end

-- Mundo y modelo
local mundo = {}
function mundo:faction_list() return lista_facciones end

local modelo = {}
function modelo:world() return mundo end
function modelo:turn_number() return 7 end
function modelo:campaign_name(nombre) return nombre == "main_rome" end

-- Timers del juego
local timers = {}
local interfaz = {}
function interfaz:model() return modelo end
function interfaz:add_time_trigger(id, segundos)
	table.insert(timers, { id = id, hora = os.clock() + segundos })
end

local function disparar(nombre, contexto)
	for i = 1, #eventos[nombre] do
		eventos[nombre][i](contexto)
	end
end

local function disparar_timers_vencidos()
	local pendientes = timers
	timers = {}

	for i = 1, #pendientes do
		if os.clock() >= pendientes[i].hora then
			disparar("TimeTrigger", { string = pendientes[i].id })
		else
			table.insert(timers, pendientes[i])
		end
	end
end

-- Partida simulada
dofile(SIMULADOR_ENTRADA)
scripting = { game_interface = interfaz }
disparar("FactionTurnStart", { string = "rom_rome" })
disparar("FirstTickAfterWorldCreated", {})
disparar("TimeTrigger", { string = "rom_intro_mission_rome" })
disparar("SavingGame", {})

local final = os.clock() + SIMULADOR_SEGUNDOS
while os.clock() < final do
	disparar_timers_vencidos()
	SIMULADOR_PAUSA()
end
