import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ActivoFijoDto, CatalogoItem } from '../models/activo-fijo.model';

@Injectable({ providedIn: 'root' })
export class ActivoFijoService {
  private http = inject(HttpClient);
  private readonly baseUrl = 'https://sis-414-2do.onrender.com/api';

  // --- CRUD y Navegación VSIAF ---
  listar(): Observable<ActivoFijoDto[]> {
    return this.http.get<ActivoFijoDto[]>(`${this.baseUrl}/activos-fijos`);
  }

  obtenerFicha(id: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/activos-fijos/${id}/ficha`);
  }

  primero(): Observable<ActivoFijoDto> {
    return this.http.get<ActivoFijoDto>(`${this.baseUrl}/activos-fijos/primero`);
  }

  ultimo(): Observable<ActivoFijoDto> {
    return this.http.get<ActivoFijoDto>(`${this.baseUrl}/activos-fijos/ultimo`);
  }

  siguiente(id: number): Observable<ActivoFijoDto> {
    return this.http.get<ActivoFijoDto>(`${this.baseUrl}/activos-fijos/${id}/siguiente`);
  }

  anterior(id: number): Observable<ActivoFijoDto> {
    return this.http.get<ActivoFijoDto>(`${this.baseUrl}/activos-fijos/${id}/anterior`);
  }

  hoy(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/activos-fijos/hoy`);
  }

  crear(dto: ActivoFijoDto): Observable<ActivoFijoDto> {
    return this.http.post<ActivoFijoDto>(`${this.baseUrl}/activos-fijos`, dto);
  }

  actualizar(id: number, dto: ActivoFijoDto): Observable<ActivoFijoDto> {
    return this.http.put<ActivoFijoDto>(`${this.baseUrl}/activos-fijos/${id}`, dto);
  }

  eliminar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/activos-fijos/${id}`);
  }

  aprobar(id: number): Observable<ActivoFijoDto> {
    return this.http.patch<ActivoFijoDto>(`${this.baseUrl}/activos-fijos/${id}/aprobar`, {});
  }

  duplicar(id: number): Observable<ActivoFijoDto> {
    return this.http.post<ActivoFijoDto>(`${this.baseUrl}/activos-fijos/${id}/duplicar`, {});
  }

  transferir(id: number, payload: { oficinaId: number; responsableId: number }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/activos-fijos/${id}/transferir`, payload);
  }

  buscar(filtros: Record<string, any>): Observable<ActivoFijoDto[]> {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([k, v]) => {
      if (v !== null && v !== undefined && v !== '') params = params.set(k, String(v));
    });
    return this.http.get<ActivoFijoDto[]>(`${this.baseUrl}/activos-fijos/buscar`, { params });
  }

  // --- Catálogos para Selectores ---
  getUnidadSeleccionada(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/unidades-admin/seleccionada`);
  }

  getGrupos(): Observable<CatalogoItem[]> {
    return this.http.get<CatalogoItem[]>(`${this.baseUrl}/grupos`);
  }

  getAuxiliaresPorGrupo(grupoId: number): Observable<CatalogoItem[]> {
    return this.http.get<CatalogoItem[]>(`${this.baseUrl}/grupos/${grupoId}/auxiliares`);
  }

  getOficinas(): Observable<CatalogoItem[]> {
    return this.http.get<CatalogoItem[]>(`${this.baseUrl}/oficinas`);
  }

  getResponsablesPorOficina(oficinaId: number): Observable<CatalogoItem[]> {
    return this.http.get<CatalogoItem[]>(`${this.baseUrl}/oficinas/${oficinaId}/responsables`);
  }

  getEstados(): Observable<CatalogoItem[]> {
    return this.http.get<CatalogoItem[]>(`${this.baseUrl}/estados`);
  }

  getOrganismosFinanciadores(): Observable<CatalogoItem[]> {
    return this.http.get<CatalogoItem[]>(`${this.baseUrl}/organismos-financiadores`);
  }
}