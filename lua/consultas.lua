-- Consultas del asesor: qué se puede preguntar y cómo se arma la respuesta.
-- Es de solo lectura: únicamente llama a métodos de consulta del juego.
-- asesor.lua carga este archivo en cada pedido.
--
-- CUIDADO: no usar string.find en estos scripts. En el Lua del juego no entiende
-- patrones y, con cuatro parámetros (texto, buscado, 1, true), deja al motor en mal
-- estado: el timer se corta y el juego se cierra en el siguiente clic.

local ARCHIVO_RESPUESTA = ASESOR_CARPETA .. "respuesta.json"
local ARCHIVO_PARAMETROS = ASESOR_CARPETA .. "parametros.txt"

local CAMPANIAS = {
	"main_rome",
	"main_emperor",
	"main_gaul",
	"main_punic",
	"main_greek",
	"main_3c",
	"main_invasion"
}


-------------------------------------------------------------------------------
-- Conversión a JSON
-------------------------------------------------------------------------------

-- Los nombres se repiten mucho, así que se guarda cada texto ya convertido.
local textos_convertidos = {}

local function convertir_texto(texto)
	local resultado = ""

	for i = 1, string.len(texto) do
		local letra = string.sub(texto, i, i)

		if letra == "\\" or letra == "\"" then
			resultado = resultado .. "\\" .. letra
		elseif letra == "\n" or letra == "\r" or letra == "\t" then
			resultado = resultado .. " "
		else
			resultado = resultado .. letra
		end
	end

	return "\"" .. resultado .. "\""
end

local function texto_a_json(texto)
	if textos_convertidos[texto] == nil then
		textos_convertidos[texto] = convertir_texto(texto)
	end

	return textos_convertidos[texto]
end

-- Se declara antes porque una tabla puede tener otras tablas adentro.
local valor_a_json

local function lista_a_json(lista)
	local partes = {}

	for i = 1, #lista do
		table.insert(partes, valor_a_json(lista[i]))
	end

	return "[" .. table.concat(partes, ",") .. "]"
end

local function objeto_a_json(objeto)
	local partes = {}

	for clave, valor in pairs(objeto) do
		table.insert(partes, texto_a_json(clave) .. ":" .. valor_a_json(valor))
	end

	return "{" .. table.concat(partes, ",") .. "}"
end

local function es_lista(tabla)
	local esta_vacia = next(tabla) == nil
	return esta_vacia or #tabla > 0
end

valor_a_json = function(valor)
	if type(valor) == "number" or type(valor) == "boolean" then
		return tostring(valor)
	end

	if type(valor) == "string" then
		return texto_a_json(valor)
	end

	if type(valor) == "table" then
		if es_lista(valor) then
			return lista_a_json(valor)
		end
		return objeto_a_json(valor)
	end

	return "null"
end


-------------------------------------------------------------------------------
-- Partida
-------------------------------------------------------------------------------

local function buscar_faccion_del_jugador(modelo)
	local facciones = modelo:world():faction_list()

	for i = 0, facciones:num_items() - 1 do
		local faccion = facciones:item_at(i)
		if faccion:is_human() then
			return faccion
		end
	end

	error("No se encontro la faccion del jugador")
end

-- campaign_name() no devuelve el nombre: responde si coincide con el que se le pasa.
local function buscar_nombre_de_campania(modelo)
	for i = 1, #CAMPANIAS do
		if modelo:campaign_name(CAMPANIAS[i]) then
			return CAMPANIAS[i]
		end
	end

	return "desconocida"
end

-- Según el caso, el juego identifica a una facción con su clave o con el objeto.
local function obtener_clave(faccion)
	if type(faccion) == "string" then
		return faccion
	end
	return faccion:name()
end

-- treaty_details() trae los tratados agrupados por facción.
local function buscar_facciones_en_guerra(faccion)
	local en_guerra = {}

	for otra_faccion, tratados in pairs(faccion:treaty_details()) do
		local nombre = obtener_clave(otra_faccion)

		for i = 1, #tratados do
			if tratados[i] == "current_treaty_at_war" then
				table.insert(en_guerra, nombre)
			end
		end
	end

	return en_guerra
end


-------------------------------------------------------------------------------
-- Ejércitos
-------------------------------------------------------------------------------

local function describir_unidades(fuerza)
	local unidades = {}
	local lista = fuerza:unit_list()

	for i = 0, lista:num_items() - 1 do
		local unidad = lista:item_at(i)

		local datos = {}
		datos.clave = unidad:unit_key()
		datos.clase = unidad:unit_class()
		datos.fuerza = unidad:percentage_proportion_of_full_strength()
		table.insert(unidades, datos)
	end

	return unidades
end

local function describir_general(general)
	local datos = {}
	datos.nombre = general:get_forename()
	datos.apellido = general:get_surname()
	datos.rango = general:rank()
	datos.x = general:logical_position_x()
	datos.y = general:logical_position_y()
	datos.sitiando = general:is_besieging()
	return datos
end

-- Devuelve la clave de la región, o nil si la fuerza está en alta mar.
local function buscar_region_de_fuerza(fuerza)
	if fuerza:has_general() then
		local general = fuerza:general_character()
		if general:has_region() then
			return general:region():name()
		end
	end

	-- Las flotas en puerto no tienen región propia, pero sí la de su ciudad
	if fuerza:has_garrison_residence() then
		return fuerza:garrison_residence():region():name()
	end

	return nil
end

-- Las guarniciones también tienen general. Se distinguen porque están en una
-- ciudad y no cuestan mantenimiento.
local function es_guarnicion(fuerza)
	return fuerza:has_garrison_residence() and fuerza:upkeep() == 0
end

local function describir_fuerza(faccion, fuerza)
	local datos = {}
	datos.faccion = faccion:name()
	datos.es_flota = fuerza:is_navy()
	datos.es_guarnicion = es_guarnicion(fuerza)
	datos.en_ciudad = fuerza:has_garrison_residence()
	datos.region = buscar_region_de_fuerza(fuerza)
	datos.mantenimiento = fuerza:upkeep()
	datos.unidades = describir_unidades(fuerza)

	if fuerza:has_general() then
		datos.general = describir_general(fuerza:general_character())
	end

	return datos
end


-------------------------------------------------------------------------------
-- Regiones y alcance
-------------------------------------------------------------------------------

local function agregar_con_vecinas(alcance, region)
	alcance[region:name()] = "vecina"

	local vecinas = region:adjacent_region_list()
	for i = 0, vecinas:num_items() - 1 do
		alcance[vecinas:item_at(i):name()] = "vecina"
	end
end

-- Arma una tabla región -> "propia" o "vecina". Las demás no figuran.
-- Cuentan como vecinas las que rodean a las regiones y a los ejércitos del jugador.
local function calcular_alcance(jugador)
	local alcance = {}
	local propias = jugador:region_list()
	local fuerzas = jugador:military_force_list()

	for i = 0, propias:num_items() - 1 do
		agregar_con_vecinas(alcance, propias:item_at(i))
	end

	for i = 0, fuerzas:num_items() - 1 do
		local fuerza = fuerzas:item_at(i)
		if fuerza:has_general() and fuerza:general_character():has_region() then
			agregar_con_vecinas(alcance, fuerza:general_character():region())
		end
	end

	-- Las propias van al final para que no queden pisadas como vecinas
	for i = 0, propias:num_items() - 1 do
		alcance[propias:item_at(i):name()] = "propia"
	end

	return alcance
end

local function describir_region(region)
	local ciudad = region:settlement()

	local datos = {}
	datos.duenio = region:owning_faction():name()
	datos.provincia = region:province_name()
	datos.sitiada = region:garrison_residence():is_under_siege()
	datos.x = ciudad:logical_position_x()
	datos.y = ciudad:logical_position_y()
	return datos
end

-- De las regiones fuera de alcance solo se informa que existen.
local function describir_regiones(modelo, alcance, ver_todo)
	local regiones = {}
	local lista = modelo:world():region_manager():region_list()

	for i = 0, lista:num_items() - 1 do
		local region = lista:item_at(i)
		local clave = region:name()

		local datos = {}
		if ver_todo or alcance[clave] ~= nil then
			datos = describir_region(region)
		end

		datos.clave = clave
		datos.alcance = alcance[clave]
		if datos.alcance == nil then
			datos.alcance = "lejana"
		end

		table.insert(regiones, datos)
	end

	return regiones
end

local function describir_fuerzas(modelo, alcance, ver_todo)
	local fuerzas = {}
	local facciones = modelo:world():faction_list()

	for i = 0, facciones:num_items() - 1 do
		local faccion = facciones:item_at(i)
		local lista = faccion:military_force_list()

		for j = 0, lista:num_items() - 1 do
			local fuerza = lista:item_at(j)
			local region = buscar_region_de_fuerza(fuerza)
			local esta_en_alcance = region ~= nil and alcance[region] ~= nil

			if ver_todo or esta_en_alcance then
				table.insert(fuerzas, describir_fuerza(faccion, fuerza))
			end
		end
	end

	return fuerzas
end

local function describir_mapa(modelo, ver_todo)
	local jugador = buscar_faccion_del_jugador(modelo)
	local alcance = calcular_alcance(jugador)

	local mapa = {}
	mapa.jugador = jugador:name()
	mapa.en_guerra_con = buscar_facciones_en_guerra(jugador)
	mapa.regiones = describir_regiones(modelo, alcance, ver_todo)
	mapa.fuerzas = describir_fuerzas(modelo, alcance, ver_todo)
	return mapa
end


-------------------------------------------------------------------------------
-- Consultas permitidas
-------------------------------------------------------------------------------

local function consultar_estado(modelo)
	local jugador = buscar_faccion_del_jugador(modelo)

	local estado = {}
	estado.campania = buscar_nombre_de_campania(modelo)
	estado.turno = modelo:turn_number()
	estado.estacion = modelo:season()
	estado.dificultad = jugador:difficulty_level()
	estado.es_tu_turno = modelo:is_player_turn()
	estado.faccion = jugador:name()
	estado.cultura = jugador:culture()
	return estado
end

local function consultar_faccion(modelo)
	local jugador = buscar_faccion_del_jugador(modelo)

	-- Economía
	local resumen = {}
	resumen.faccion = jugador:name()
	resumen.oro = jugador:treasury()
	resumen.comida = jugador:total_food()
	resumen.hay_escasez = jugador:has_food_shortage()
	resumen.categoria_impuestos = jugador:tax_category()
	resumen.comercio = jugador:trade_value()
	resumen.porcentaje_mantenimiento = jugador:upkeep_expenditure_percent()
	resumen.regiones = jugador:region_list():num_items()
	resumen.ejercitos_invasores = jugador:num_enemy_trespassing_armies()

	-- Ejércitos, flotas y guarniciones
	resumen.ejercitos = 0
	resumen.flotas = 0
	resumen.guarniciones = 0
	resumen.mantenimiento = 0
	local fuerzas = jugador:military_force_list()

	for i = 0, fuerzas:num_items() - 1 do
		local fuerza = fuerzas:item_at(i)
		resumen.mantenimiento = resumen.mantenimiento + fuerza:upkeep()

		if es_guarnicion(fuerza) then
			resumen.guarniciones = resumen.guarniciones + 1
		elseif fuerza:is_navy() then
			resumen.flotas = resumen.flotas + 1
		else
			resumen.ejercitos = resumen.ejercitos + 1
		end
	end

	return resumen
end

local function consultar_ejercitos(modelo)
	local jugador = buscar_faccion_del_jugador(modelo)
	local lista = jugador:military_force_list()
	local fuerzas = {}

	for i = 0, lista:num_items() - 1 do
		table.insert(fuerzas, describir_fuerza(jugador, lista:item_at(i)))
	end

	return { fuerzas = fuerzas }
end

local function describir_edificios(region)
	local edificios = {}
	local espacios = region:slot_list()

	for i = 0, espacios:num_items() - 1 do
		local espacio = espacios:item_at(i)
		if espacio:has_building() then
			table.insert(edificios, espacio:building():name())
		end
	end

	return edificios
end

-- No se informan sanitation() ni squalor(): el juego devuelve 0 en todas las regiones.
local function consultar_regiones(modelo)
	local jugador = buscar_faccion_del_jugador(modelo)
	local lista = jugador:region_list()
	local regiones = {}

	for i = 0, lista:num_items() - 1 do
		local region = lista:item_at(i)

		local datos = {}
		datos.clave = region:name()
		datos.provincia = region:province_name()
		datos.sitiada = region:garrison_residence():is_under_siege()
		datos.orden_publico = region:public_order()
		datos.riqueza = region:region_wealth()
		datos.impuestos = region:tax_income()
		datos.espacios = region:slot_list():num_items()
		datos.edificios = describir_edificios(region)
		table.insert(regiones, datos)
	end

	return { cultura = jugador:culture(), regiones = regiones }
end

-- Node deja un parámetro por línea.
local function leer_parametros()
	local parametros = {}

	local archivo = io.open(ARCHIVO_PARAMETROS, "r")
	if archivo == nil then
		return parametros
	end

	local linea = archivo:read("*l")
	while linea ~= nil do
		table.insert(parametros, linea)
		linea = archivo:read("*l")
	end

	archivo:close()
	return parametros
end

-- El juego no tiene una lista de tecnologías: se le pregunta por cada clave.
local function consultar_tecnologias(modelo)
	local jugador = buscar_faccion_del_jugador(modelo)
	local claves = leer_parametros()
	local investigadas = {}

	for i = 1, #claves do
		if jugador:has_technology(claves[i]) then
			table.insert(investigadas, claves[i])
		end
	end

	return { investigadas = investigadas, cola_vacia = jugador:research_queue_idle() }
end

local function copiar_lista(lista)
	local copia = {}
	for i = 1, #lista do
		table.insert(copia, lista[i])
	end
	return copia
end

local function esta_viva(faccion)
	return faccion:region_list():num_items() > 0 or faccion:military_force_list():num_items() > 0
end

local function consultar_diplomacia(modelo)
	local jugador = buscar_faccion_del_jugador(modelo)

	-- Tratados y actitudes, por clave de facción
	local tratados = {}
	for otra_faccion, lista in pairs(jugador:treaty_details()) do
		tratados[obtener_clave(otra_faccion)] = copiar_lista(lista)
	end

	local actitudes = {}
	for otra_faccion, actitud in pairs(jugador:faction_attitudes()) do
		actitudes[obtener_clave(otra_faccion)] = actitud
	end

	-- Una fila por cada facción que sigue en juego
	local relaciones = {}
	local facciones = modelo:world():faction_list()

	for i = 0, facciones:num_items() - 1 do
		local faccion = facciones:item_at(i)

		if not faccion:is_human() and esta_viva(faccion) then
			local datos = {}
			datos.faccion = faccion:name()
			datos.tratados = tratados[faccion:name()]
			datos.actitud = actitudes[faccion:name()]
			table.insert(relaciones, datos)
		end
	end

	return { relaciones = relaciones }
end

local function consultar_mapa_cercano(modelo)
	return describir_mapa(modelo, false)
end

local function consultar_mapa_completo(modelo)
	return describir_mapa(modelo, true)
end

-- Lista cerrada: cualquier otro comando se rechaza.
local CONSULTAS = {
	estado = consultar_estado,
	faccion = consultar_faccion,
	ejercitos = consultar_ejercitos,
	regiones = consultar_regiones,
	tecnologias = consultar_tecnologias,
	diplomacia = consultar_diplomacia,
	mapa_cercano = consultar_mapa_cercano,
	mapa_completo = consultar_mapa_completo
}


-------------------------------------------------------------------------------
-- Respuesta
-------------------------------------------------------------------------------

local function resolver_consulta(nombre, interfaz, anotar)
	if interfaz == nil then
		return { error = "Todavia no hay una campania cargada" }
	end

	local consulta = CONSULTAS[nombre]
	if consulta == nil then
		return { error = "Consulta desconocida: " .. nombre }
	end

	local salio_bien, resultado = pcall(consulta, interfaz:model())
	if not salio_bien then
		anotar("Error en la consulta " .. nombre .. ": " .. tostring(resultado))
		return { error = tostring(resultado) }
	end

	return resultado
end

-- Se escribe con otro nombre y se renombra al final, así Node nunca lee a medias.
local function escribir_respuesta(id, resultado, anotar)
	local ruta_temporal = ARCHIVO_RESPUESTA .. ".tmp"
	local texto = valor_a_json({ id = id, datos = resultado })

	local archivo, motivo = io.open(ruta_temporal, "w")
	if archivo == nil then
		anotar("No se pudo escribir la respuesta: " .. tostring(motivo))
		return
	end

	archivo:write(texto)
	archivo:close()

	os.remove(ARCHIVO_RESPUESTA)
	local renombrado, motivo_renombre = os.rename(ruta_temporal, ARCHIVO_RESPUESTA)
	if not renombrado then
		anotar("No se pudo renombrar la respuesta: " .. tostring(motivo_renombre))
	end
end

local function responder(pedido, interfaz, anotar)
	local resultado = resolver_consulta(pedido.consulta, interfaz, anotar)
	escribir_respuesta(pedido.id, resultado, anotar)
end

return responder
