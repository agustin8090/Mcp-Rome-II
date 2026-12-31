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

-- string.find deja mal al motor real: acá se prohíbe para detectar si alguien lo usa.
string.find = function()
	error("No usar string.find: cierra el juego")
end

-- Crea un objeto con métodos que devuelven siempre el mismo valor, como los del juego.
-- Llamar a un método que no está definido da error, igual que en Rome 2.
local function crear_objeto(valores)
	local objeto = {}
	for nombre, valor in pairs(valores) do
		objeto[nombre] = function() return valor end
	end
	return objeto
end

local function crear_lista(elementos)
	local lista = {}
	function lista:num_items() return #elementos end
	function lista:item_at(i) return elementos[i + 1] end
	return lista
end

-- Facciones: el jugador es Egipto, en guerra con los seléucidas y neutral con Roma
local function crear_faccion(nombre, es_humana)
	local faccion = crear_objeto({
		name = nombre, is_human = es_humana, treasury = 12345, 
		total_food = 7, has_food_shortage = false, tax_level = 50, tax_category = 2, culture = "rom_Hellenistic", trade_value = 321.4,
		upkeep_expenditure_percent = 61.7, num_enemy_trespassing_armies = 1, difficulty_level = -1
	})
	function faccion:faction_attitudes()
		return { rom_seleucid = -120.4, rom_rome = 45 }
	end
	function faccion:research_queue_idle() return true end
	function faccion:has_technology(clave)
		return clave == "rom_egypt_civil_economy_administration_reforms"
	end
	faccion.fuerzas = {}
	faccion.regiones = {}
	function faccion:region_list() return crear_lista(faccion.regiones) end
	function faccion:military_force_list() return crear_lista(faccion.fuerzas) end
	function faccion:treaty_details()
		return {
			rom_seleucid = { "current_treaty_at_war", culture = "rom_Hellenistic" },
			rom_rome = { "current_treaty_trade_agreement", culture = "rom_Roman" }
		}
	end
	return faccion
end

local egipto = crear_faccion("rom_ptolemaics", true)
local seleucidas = crear_faccion("rom_seleucid", false)
local roma = crear_faccion("rom_rome", false)

-- Regiones: Alejandría (propia), Jerusalén (vecina), Roma (lejana)
local function crear_region(nombre, provincia, duenio, x, y, sitiada)
	local region = crear_objeto({
		name = nombre, province_name = provincia, owning_faction = duenio,
		settlement = crear_objeto({ logical_position_x = x, logical_position_y = y }),
		garrison_residence = crear_objeto({ is_under_siege = sitiada }),
		public_order = -30, region_wealth = 1200, tax_income = 340.6,
		slot_list = crear_lista({
			crear_objeto({ has_building = true, building = crear_objeto({ name = "barb_religious_gaul_toutatis_3" }) }),
			crear_objeto({ has_building = false })
		})
	})
	region.vecinas = {}
	function region:adjacent_region_list() return crear_lista(region.vecinas) end
	table.insert(duenio.regiones, region)
	return region
end

local alejandria = crear_region("emp_aegyptos_alexandria", "emp_aegyptos", egipto, 100, 100, true)
local jerusalen = crear_region("emp_judaea_hierosolyma", "emp_judaea", seleucidas, 120, 130, false)
local ciudad_de_roma = crear_region("emp_latium_roma", "emp_latium", roma, 10, 300, false)
local amonios = crear_region("rom_libue_siwa", "rome_main_libue", roma, 60, 10, false)
table.insert(alejandria.vecinas, jerusalen)
table.insert(jerusalen.vecinas, alejandria)

-- Ejércitos. Las guarniciones tienen general, están en una ciudad y no cuestan mantenimiento.
local function crear_fuerza(faccion, region, opciones)
	local unidades = {}
	for i = 1, #opciones.fuerza_unidades do
		table.insert(unidades, crear_objeto({
			unit_key = "Rom_Principes", unit_class = "inf_mel",
			percentage_proportion_of_full_strength = opciones.fuerza_unidades[i]
		}))
	end

	local mantenimiento = 900
	if opciones.guarnicion then
		mantenimiento = 0
	end

	local fuerza = crear_objeto({
		is_navy = opciones.es_flota == true, upkeep = mantenimiento, has_general = true,
		has_garrison_residence = opciones.guarnicion == true,
		garrison_residence = crear_objeto({ region = region }),
		unit_list = crear_lista(unidades)
	})

	local general = crear_objeto({
		get_forename = "names_name_2147337548", get_surname = "", rank = 3,
		has_region = opciones.en_mar ~= true, region = region,
		logical_position_x = opciones.x, logical_position_y = opciones.y,
		action_points_remaining_percent = 75, is_besieging = opciones.sitiando == true
	})
	function fuerza:general_character() return general end

	table.insert(faccion.fuerzas, fuerza)
end

crear_fuerza(egipto, alejandria, { x = 101, y = 100, fuerza_unidades = { 100, 49.375 } })
crear_fuerza(egipto, alejandria, { x = 80, y = 90, es_flota = true, en_mar = true, fuerza_unidades = { 80 } })
crear_fuerza(egipto, alejandria, { x = 100, y = 100, guarnicion = true, fuerza_unidades = { 100 } })
crear_fuerza(egipto, alejandria, { x = 99, y = 99, guarnicion = true, es_flota = true, en_mar = true, fuerza_unidades = { 40 } })
crear_fuerza(seleucidas, jerusalen, { x = 120, y = 130, fuerza_unidades = { 100, 100, 100, 100 } })
crear_fuerza(seleucidas, alejandria, { x = 103, y = 104, sitiando = true, fuerza_unidades = { 90 } })
crear_fuerza(seleucidas, jerusalen, { x = 120, y = 130, guarnicion = true, fuerza_unidades = { 100, 100 } })
crear_fuerza(seleucidas, jerusalen, { x = 190, y = 190, fuerza_unidades = { 100 } })
crear_fuerza(egipto, amonios, { x = 62, y = 12, fuerza_unidades = { 100 } })
crear_fuerza(roma, amonios, { x = 60, y = 10, guarnicion = true, fuerza_unidades = { 100 } })
crear_fuerza(roma, jerusalen, { x = 118, y = 125, fuerza_unidades = { 100 } })
crear_fuerza(roma, ciudad_de_roma, { x = 10, y = 300, fuerza_unidades = { 100 } })

-- Mundo y modelo
local mapa_de_regiones = crear_objeto({
	region_list = crear_lista({ alejandria, jerusalen, ciudad_de_roma, amonios })
})
local mundo = crear_objeto({
	faction_list = crear_lista({ roma, egipto, seleucidas }),
	region_manager = mapa_de_regiones
})
local modelo = crear_objeto({
	world = mundo, turn_number = 7, season = 0, is_player_turn = true
})
function modelo:campaign_name(nombre) return nombre == "main_rome" end

-- Timers del juego. Van más rápido que los reales para que la prueba sea corta.
local VELOCIDAD = 0.1
local timers = {}
local interfaz = {}
function interfaz:model() return modelo end
function interfaz:add_time_trigger(id, segundos)
	table.insert(timers, { id = id, hora = os.clock() + segundos * VELOCIDAD })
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
