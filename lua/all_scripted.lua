--[[
Import all the lua scripts
--]]

-- Parte original del juego: no modificar.
local triggers = require "data.lua_scripts.export_triggers"
local ancillaries  = require "data.lua_scripts.export_ancillaries"
local historic_characters = require "data.lua_scripts.export_historic_characters"
local missions = require "data.lua_scripts.export_missions"
local encyclopedia = require "data.lua_scripts.export_encyclopedia"
local experience = require "data.lua_scripts.export_experience"
local political = require "data.lua_scripts.export_political_triggers"

events = triggers.events

-- Parte agregada: carga el asesor. La carpeta la completa el instalador.
ASESOR_CARPETA = "__CARPETA_ASESOR__"

local cargado, motivo = pcall(dofile, ASESOR_CARPETA .. "asesor.lua")

-- Si falla, el juego sigue normal y el motivo queda anotado.
if not cargado then
	local archivo = io.open(ASESOR_CARPETA .. "asesor.log", "a")
	if archivo ~= nil then
		archivo:write("No se pudo cargar el asesor: " .. tostring(motivo) .. "\n")
		archivo:close()
	end
end
