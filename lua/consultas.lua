-- Consultas del asesor: qué se puede preguntar y cómo se arma la respuesta.
-- Es de solo lectura: únicamente llama a métodos de consulta del juego.
-- asesor.lua carga este archivo en cada pedido.

local ARCHIVO_RESPUESTA = ASESOR_CARPETA .. "respuesta.json"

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

-- CUIDADO: no usar string.find en estos scripts. En el Lua del juego no entiende
-- patrones y, con cuatro parámetros (texto, buscado, 1, true), deja al motor en mal
-- estado: el timer se corta y el juego se cierra en el siguiente clic.
-- Por eso el texto se recorre letra por letra.
local function texto_a_json(texto)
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

local function valor_a_json(valor)
	if type(valor) == "number" or type(valor) == "boolean" then
		return tostring(valor)
	end

	if type(valor) == "string" then
		return texto_a_json(valor)
	end

	return "null"
end

local function tabla_a_json(tabla)
	local partes = {}

	for clave, valor in pairs(tabla) do
		table.insert(partes, texto_a_json(clave) .. ":" .. valor_a_json(valor))
	end

	return "{" .. table.concat(partes, ",") .. "}"
end


-------------------------------------------------------------------------------
-- Acceso a la partida
-------------------------------------------------------------------------------

local function buscar_faccion_del_jugador(modelo)
	local facciones = modelo:world():faction_list()

	for i = 0, facciones:num_items() - 1 do
		local faccion = facciones:item_at(i)
		if faccion:is_human() then
			return faccion
		end
	end

	return nil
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


-------------------------------------------------------------------------------
-- Consultas permitidas
-------------------------------------------------------------------------------

local function consultar_estado(interfaz)
	local modelo = interfaz:model()
	local faccion = buscar_faccion_del_jugador(modelo)
	if faccion == nil then
		return { error = "No se encontro la faccion del jugador" }
	end

	local estado = {}
	estado.campania = buscar_nombre_de_campania(modelo)
	estado.turno = modelo:turn_number()
	estado.faccion = faccion:name()
	estado.oro = faccion:treasury()
	return estado
end

-- Lista cerrada: cualquier otro comando se rechaza.
local CONSULTAS = {
	estado = consultar_estado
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

	local salio_bien, resultado = pcall(consulta, interfaz)
	if not salio_bien then
		anotar("Error en la consulta " .. nombre .. ": " .. tostring(resultado))
		return { error = tostring(resultado) }
	end

	return resultado
end

-- Se escribe con otro nombre y se renombra al final, así Node nunca lee a medias.
local function escribir_respuesta(id, resultado, anotar)
	local ruta_temporal = ARCHIVO_RESPUESTA .. ".tmp"

	local archivo, motivo = io.open(ruta_temporal, "w")
	if archivo == nil then
		anotar("No se pudo escribir la respuesta: " .. tostring(motivo))
		return
	end

	archivo:write("{\"id\":" .. texto_a_json(id) .. ",\"datos\":" .. tabla_a_json(resultado) .. "}")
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
