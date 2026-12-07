export interface ActivoFijoDto {
  id?: number;
  codigo: string;
  codigoSec?: string;
  descrip: string;
  vidaUtil: number;
  costo: number;
  depacu: number;
  dia: number;
  mes: number;
  ano: number;
  observ?: string;
  codRube?: string;
  nroConv?: string;
  brev?: boolean;
  bandUfv?: boolean;
  banderas?: string;
  apiEstado?: number; // 0 = ELABORADO, 1 = APROBADO
  diaAnt?: number;
  mesAnt?: number;
  anoAnt?: number;
  vutAnt?: number;
  costoAnt?: number;
  feult?: string;
  usuar?: string;
  fecMod?: string;
  usuMod?: string;
  unidadId: number;
  grupoId: number;
  auxiliarId: number;
  oficinaId: number;
  responsableId: number;
  estadoId: number;
  organismoFinId: number;
}

export interface CatalogoItem {
  id: number;
  codigo?: string;
  nombre?: string;
  descrip?: string;
  vidaUtil?: number;
  deprecia?: boolean;
  actualiza?: boolean;
  cargo?: string;
  estado?: string;
}