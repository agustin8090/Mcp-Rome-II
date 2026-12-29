# Prueba el puente con el juego cerrado: corre simulador.lua con el Lua que trae OBS.
$ErrorActionPreference = "Stop"
$proyecto = Split-Path $PSScriptRoot -Parent
$carpeta = Join-Path $env:TEMP "asesor_rome2_simulado"
$segundos = 8

# Instalacion en una carpeta temporal, sin tocar el juego
if (Test-Path $carpeta) { Remove-Item $carpeta -Recurse -Force }
New-Item -ItemType Directory $carpeta | Out-Null
$env:ASESOR_CARPETA = $carpeta
$env:ASESOR_PACK = Join-Path $carpeta "prueba.pack"
node (Join-Path $proyecto "src/instalar.ts")
if ($LASTEXITCODE -ne 0) { exit 1 }

# all_scripted.lua se saca del pack recien armado, para probar tambien su contenido
$bytes = [IO.File]::ReadAllBytes($env:ASESOR_PACK)
$inicio = 28 + [BitConverter]::ToInt32($bytes, 20)
$largo = [BitConverter]::ToInt32($bytes, 28)
$entrada = Join-Path $carpeta "all_scripted.lua"
[IO.File]::WriteAllBytes($entrada, $bytes[$inicio..($inicio + $largo - 1)])

# Funciones de lua51.dll
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Lua {
  const string DLL = @"C:\Program Files\obs-studio\bin\64bit\lua51.dll";
  public delegate int Funcion(IntPtr L);
  [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)] public static extern IntPtr luaL_newstate();
  [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)] public static extern void luaL_openlibs(IntPtr L);
  [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)] public static extern int luaL_loadstring(IntPtr L, string s);
  [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)] public static extern int lua_pcall(IntPtr L, int a, int r, int e);
  [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)] public static extern IntPtr lua_tolstring(IntPtr L, int i, IntPtr n);
  [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)] public static extern void lua_pushcclosure(IntPtr L, Funcion f, int n);
  [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)] public static extern void lua_setfield(IntPtr L, int i, string k);
  static int Pausa(IntPtr L) { System.Threading.Thread.Sleep(20); return 0; }
  static Funcion pausa = Pausa;
  public static string Correr(string codigo) {
    IntPtr L = luaL_newstate();
    luaL_openlibs(L);
    lua_pushcclosure(L, pausa, 0);
    lua_setfield(L, -10002, "SIMULADOR_PAUSA");
    if (luaL_loadstring(L, codigo) != 0 || lua_pcall(L, 0, 0, 0) != 0) {
      return Marshal.PtrToStringAnsi(lua_tolstring(L, -1, IntPtr.Zero));
    }
    return "ok";
  }
}
"@

# Las tools se prueban mientras Lua simula el juego
$pruebas = Start-Process node -ArgumentList "pruebas/probar_tools.ts" -WorkingDirectory $proyecto -NoNewWindow -PassThru
$pruebas.Handle | Out-Null
$codigo = "SIMULADOR_ENTRADA = [[" + $entrada + "]]`nSIMULADOR_SEGUNDOS = $segundos`n"
$codigo += [IO.File]::ReadAllText((Join-Path $PSScriptRoot "simulador.lua"))
$resultado = [Lua]::Correr($codigo)
$pruebas.WaitForExit()

Write-Host "Simulador Lua: $resultado"
Write-Host "--- asesor.log"
Get-Content (Join-Path $carpeta "asesor.log")
Write-Host "--- archivos que quedaron"
(Get-ChildItem $carpeta).Name
exit $pruebas.ExitCode
