-- Asesor de guerra: parte fija que corre dentro de Rome 2.
-- Revisa una vez por segundo si Node dejó un pedido y se lo pasa a consultas.lua.
-- La variable global ASESOR_CARPETA la define all_scripted.lua.

local ARCHIVO_PEDIDO = ASESOR_CARPETA .. "pedido.txt"
local ARCHIVO_CONSULTAS = ASESOR_CARPETA .. "consultas.lua"
local ARCHIVO_LOG = ASESOR_CARPETA .. "asesor.log"
local SEGUNDOS_ENTRE_REVISIONES = 1

local id_timer = ""
local cantidad_timers = 0
local timer_confirmado = false


-------------------------------------------------------------------------------
-- Registro de lo que va pasando
-------------------------------------------------------------------------------

local function anotar(texto)
	local archivo = io.open(ARCHIVO_LOG, "a")
	if archivo == nil then
		return
	end

	archivo:write(os.date("[%Y-%m-%d %H:%M:%S] ") .. texto .. "\n")
	archivo:close()
end


-------------------------------------------------------------------------------
-- Conexión con el juego
-------------------------------------------------------------------------------

-- Los scripts oficiales dejan la conexión en la variable global "scripting".
-- Si una campaña no la define, se mira el módulo oficial por su nombre exacto.
-- No se usa require ni se recorre package.loaded, para no interferir con el juego.
local function buscar_interfaz_del_juego()
	if scripting ~= nil and scripting.game_interface ~= nil then
		return scripting.game_interface
	end

	local modulo = package.loaded["lua_scripts.EpisodicScripting"]
	if modulo ~= nil and modulo.game_interface ~= nil then
		return modulo.game_interface
	end

	return nil
end


-------------------------------------------------------------------------------
-- Pedidos
-------------------------------------------------------------------------------

local function leer_pedido()
	local archivo = io.open(ARCHIVO_PEDIDO, "r")
	if archivo == nil then
		return nil
	end

	-- Primera línea: id. Segunda línea: nombre de la consulta.
	local pedido = {}
	pedido.id = archivo:read("*l")
	pedido.consulta = archivo:read("*l")
	archivo:close()
	os.remove(ARCHIVO_PEDIDO)

	if pedido.id == nil or pedido.consulta == nil then
		anotar("Pedido incompleto, se descarta")
		return nil
	end

	return pedido
end

-- consultas.lua se carga de nuevo en cada pedido. Así se la puede modificar
-- sin volver a cargar la campaña.
local function atender_pedido()
	local pedido = leer_pedido()
	if pedido == nil then
		return
	end

	local responder = dofile(ARCHIVO_CONSULTAS)
	responder(pedido, buscar_interfaz_del_juego(), anotar)
end


-------------------------------------------------------------------------------
-- Timer: revisa la carpeta una vez por segundo
-------------------------------------------------------------------------------

local function programar_revision()
	local interfaz = buscar_interfaz_del_juego()
	if interfaz == nil then
		anotar("No se pudo programar el timer: falta game_interface")
		return
	end

	interfaz:add_time_trigger(id_timer, SEGUNDOS_ENTRE_REVISIONES)
end

-- Cada arranque usa un id nuevo, así se ignoran timers viejos de otra carga.
-- La hora va como texto: el Lua del juego redondea los números grandes.
local function arrancar_timer(motivo)
	cantidad_timers = cantidad_timers + 1
	id_timer = "asesor_" .. os.date("%d%H%M%S") .. "_" .. cantidad_timers

	anotar("Timer iniciado (" .. motivo .. ")")
	programar_revision()
end

local function al_cumplirse_timer(context)
	if context.string ~= id_timer then
		return
	end

	if not timer_confirmado then
		timer_confirmado = true
		anotar("El timer funciona")
	end

	local salio_bien, motivo = pcall(atender_pedido)
	if not salio_bien then
		anotar("Error al atender un pedido: " .. tostring(motivo))
	end

	programar_revision()
end


-------------------------------------------------------------------------------
-- Eventos del juego
-------------------------------------------------------------------------------

-- Recién acá la partida está armada. Los eventos de turno pueden llegar antes,
-- por eso el asesor no los usa.
local function al_cargar_campania(context)
	arrancar_timer("campania cargada")
end

local function al_guardar(context)
	anotar("Partida guardada")
end

local function agregar_evento(nombre, funcion)
	local lista = events[nombre]
	if lista == nil then
		anotar("El juego no tiene el evento " .. nombre)
		return
	end

	table.insert(lista, funcion)
end

agregar_evento("FirstTickAfterWorldCreated", al_cargar_campania)
agregar_evento("TimeTrigger", al_cumplirse_timer)
agregar_evento("SavingGame", al_guardar)

anotar("Asesor cargado")
