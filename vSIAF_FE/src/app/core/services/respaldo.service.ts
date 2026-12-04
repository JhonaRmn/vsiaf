import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';

export interface RespaldoDto {
  id: number;
  dia: string;
  hora: string;
  archivo: string;
  observ: string;
  usuar: string;
  feult: string;
}

export interface RespaldarRequest {
  archivo: string;
  usuario?: string;
  descripcion?: string;
}

export interface RespaldarResponse {
  mensaje: string;
  respaldo: RespaldoDto;
}

export interface MensajeResponse {
  mensaje: string;
}

@Injectable({
  providedIn: 'root',
})
export class RespaldoService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${inject(API_BASE_URL)}/respaldos`;

  listar(): Observable<RespaldoDto[]> {
    return this.http.get<RespaldoDto[]>(this.baseUrl);
  }

  respaldar(req: RespaldarRequest): Observable<RespaldarResponse> {
    return this.http.post<RespaldarResponse>(`${this.baseUrl}/respaldar`, req);
  }

  borrar(id: number, confirmado: boolean): Observable<MensajeResponse> {
    const params = new HttpParams().set('confirmado', String(confirmado));
    return this.http.delete<MensajeResponse>(`${this.baseUrl}/${id}/borrar`, { params });
  }

  restaurar(id: number): Observable<RespaldarResponse> {
    return this.http.post<RespaldarResponse>(`${this.baseUrl}/ops/${id}/restaurar`, {});
  }

  copiarA(id: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/ops/${id}/copiar-a`, { responseType: 'blob' });
  }

  copiarDe(file: File): Observable<RespaldarResponse> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<RespaldarResponse>(`${this.baseUrl}/ops/copiar-de`, formData);
  }
  
}