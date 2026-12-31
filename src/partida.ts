// Forma de los datos que manda consultas.lua.

export interface Unidad {
  clave: string;
  clase: string;
  fuerza: number;
}

export interface General {
  nombre: string;
  apellido: string;
  rango: number;
  x: number;
  y: number;
  sitiando: boolean;
}

export interface Fuerza {
  faccion: string;
  es_flota: boolean;
  es_guarnicion: boolean;
  en_ciudad: boolean;
  region?: string; // falta si está en alta mar
  mantenimiento: number;
  unidades: Unidad[];
  general?: General;
}

export interface Region {
  clave: string;
  alcance: "propia" | "vecina" | "lejana";
  // Lo que sigue falta en las regiones fuera de alcance
  duenio?: string;
  provincia?: string;
  sitiada?: boolean;
  x?: number;
  y?: number;
}

export interface Mapa {
  jugador: string;
  en_guerra_con: string[];
  regiones: Region[];
  fuerzas: Fuerza[];
}

export interface RegionPropia {
  clave: string;
  provincia: string;
  sitiada: boolean;
  orden_publico: number;
  riqueza: number;
  impuestos: number;
  espacios: number;
  edificios: string[];
}

export interface Relacion {
  faccion: string;
  tratados?: string[];
  actitud?: number;
}
