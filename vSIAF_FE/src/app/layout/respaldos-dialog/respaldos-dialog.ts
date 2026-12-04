import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, ElementRef, inject, OnInit, output, signal, viewChild } from '@angular/core';
import { RespaldoDto, RespaldoService } from '../../core/services/respaldo.service';

export interface RespaldoItem {
  id: number;
  archivo: string;
  dia: string;
  hora: string;
  usuario: string;
  descripcion: string;
}

export interface PopupVsiaf {
  titulo: string;
  texto: string;
  tipo: 'info' | 'error' | 'confirm';
  accion?: 'borrar' | 'restaurar';
}

@Component({
  selector: 'app-respaldos-dialog',
  imports: [],
  templateUrl: './respaldos-dialog.html',
  styleUrl: './respaldos-dialog.scss',
})
export class RespaldosDialog implements OnInit {
  private readonly respaldoService = inject(RespaldoService);

  readonly closed = output<void>();
  private readonly inputArchivo = viewChild<ElementRef<HTMLInputElement>>('inputArchivo');
  private readonly textareaDescripcion = viewChild<ElementRef<HTMLTextAreaElement>>('textareaDescripcion');
  private readonly inputZipExterno = viewChild<ElementRef<HTMLInputElement>>('inputZipExterno');

  protected readonly respaldos = signal<RespaldoItem[]>([]);
  protected readonly seleccionado = signal<RespaldoItem | null>(null);
  protected readonly respaldoActivo = signal<string>('Ninguno');
  protected readonly cargando = signal<boolean>(false);

  // --- ESTADOS DE LA BARRA DESTINO / DIR ---
  protected readonly modoCopia = signal<'copiar-a' | 'copiar-de' | null>(null);
  protected readonly rutaCopia = signal<string>('');
  private directoryHandle: any = null;
  private readonly archivoZipPendiente = signal<File | null>(null);

  protected readonly etiquetaCopia = computed(() =>
    this.modoCopia() === 'copiar-a' ? 'Destino:' : 'Dir:'
  );

  protected readonly puedeEjecutarCopia = computed(() => {
    if (this.cargando()) return false;
    if (this.modoCopia() === 'copiar-a') {
      return this.rutaCopia().trim().length > 0 && this.seleccionado() !== null;
    }
    if (this.modoCopia() === 'copiar-de') {
      return this.archivoZipPendiente() !== null;
    }
    return false;
  });

  protected readonly modoCrear = signal<boolean>(false);
  protected readonly nuevoArchivo = signal<string>('');
  protected readonly nuevoUsuario = signal<string>('admin');
  protected readonly nuevaDescripcion = signal<string>('');

  protected readonly popup = signal<PopupVsiaf | null>(null);
  protected readonly avisoFoxPro = signal<string | null>(null);
  private avisoTimeout?: ReturnType<typeof setTimeout>;

  protected readonly archivoValido = computed(() =>
    this.nuevoArchivo().trim().toUpperCase().startsWith('VS')
  );

  protected readonly descripcionSeleccionada = computed(() => {
    const item = this.seleccionado();
    if (!item) return '';

    const fecha = (item.dia || new Date().toLocaleDateString('es-BO')).trim();
    const desc = (item.descripcion || '').trim();

    if (desc.startsWith('Backup de la entidad')) {
      return desc;
    }
    return `Backup de la entidad «143 » en fecha ${fecha}:\n${desc}`;
  });

  protected readonly archivoDuplicado = computed(() => {
    const limpio = this.nuevoArchivo().trim().toUpperCase();
    if (!limpio) return false;
    return this.respaldos().some((r) => r.archivo.trim().toUpperCase() === limpio);
  });

  ngOnInit(): void {
    this.cargarRespaldos();
  }

  private mostrarAvisoFoxPro(mensaje: string): void {
    this.avisoFoxPro.set(mensaje);
    if (this.avisoTimeout) {
      clearTimeout(this.avisoTimeout);
    }
    this.avisoTimeout = setTimeout(() => {
      this.avisoFoxPro.set(null);
    }, 3500);
  }

  private enfocarInputArchivo(seleccionarTodo = true): void {
    setTimeout(() => {
      const el = this.inputArchivo()?.nativeElement;
      if (el) {
        el.focus();
        if (seleccionarTodo) {
          el.select();
        }
      }
    });
  }

  private reiniciarFormularioRespaldo(mensajeAviso: string): void {
    this.mostrarAvisoFoxPro(mensajeAviso);
    this.nuevoArchivo.set('VS');
    this.nuevaDescripcion.set('');
    this.enfocarInputArchivo(true);
  }

  private limpiarBarraCopia(): void {
    this.modoCopia.set(null);
    this.rutaCopia.set('');
    this.directoryHandle = null;
    this.archivoZipPendiente.set(null);
    const input = this.inputZipExterno()?.nativeElement;
    if (input) input.value = '';
  }

  private mapDtoToItem(dto: RespaldoDto): RespaldoItem {
    return {
      id: dto.id,
      archivo: dto.archivo,
      dia: dto.dia,
      hora: dto.hora,
      usuario: dto.usuar,
      descripcion: dto.observ,
    };
  }

  private cargarRespaldos(seleccionarId?: number): void {
    this.cargando.set(true);
    this.respaldoService.listar().subscribe({
      next: (lista) => {
        const items = lista.map((dto) => this.mapDtoToItem(dto)).reverse();
        this.respaldos.set(items);

        if (seleccionarId !== undefined) {
          const encontrado = items.find((i) => i.id === seleccionarId) ?? null;
          this.seleccionado.set(encontrado);
        } else if (items.length > 0 && !this.seleccionado()) {
          this.seleccionado.set(items[0]);
        }
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
        this.popup.set({
          titulo: 'ERROR DE CONEXION',
          texto: 'No se pudo conectar con el servidor de respaldos.',
          tipo: 'error',
        });
      },
    });
  }

  protected seleccionarRespaldo(item: RespaldoItem): void {
    this.modoCrear.set(false);
    this.avisoFoxPro.set(null);
    this.seleccionado.set(item);
  }

  protected iniciarRespaldar(): void {
    this.limpiarBarraCopia();
    if (this.modoCrear()) {
      this.guardarRespaldo();
      return;
    }

    this.nuevoArchivo.set('VS');
    this.nuevoUsuario.set('admin');
    this.nuevaDescripcion.set('');
    this.avisoFoxPro.set(null);
    this.modoCrear.set(true);
    this.enfocarInputArchivo(false);
  }

  protected verificarPrefijoArchivo(): void {
    const limpio = this.nuevoArchivo().trim().toUpperCase();
    if (limpio.length > 0 && !limpio.startsWith('VS')) {
      this.reiniciarFormularioRespaldo('El formato de nombre de archivo debe empezar con VS');
    }
  }

  protected alPresionarEnterArchivo(): void {
    const limpio = this.nuevoArchivo().trim().toUpperCase();
    if (!limpio.startsWith('VS')) {
      this.reiniciarFormularioRespaldo('El formato de nombre de archivo debe empezar con VS');
      return;
    }
    setTimeout(() => {
      this.textareaDescripcion()?.nativeElement.focus();
    });
  }

  protected alEntrarDescripcion(): void {
    if (this.archivoValido() && this.nuevaDescripcion().trim().length === 0) {
      this.mostrarAvisoFoxPro('Ingrese alguna descripción');
    }
  }

  protected alPresionarEnterDescripcion(event: Event): void {
    event.preventDefault();
    this.guardarRespaldo();
  }

  protected cancelarRespaldar(): void {
    this.avisoFoxPro.set(null);
    this.modoCrear.set(false);
  }

  protected guardarRespaldo(): void {
    const archivoLimpio = this.nuevoArchivo().trim().toUpperCase();
    if (!archivoLimpio.startsWith('VS')) {
      this.reiniciarFormularioRespaldo('El formato de nombre de archivo debe empezar con VS');
      return;
    }

    if (this.nuevaDescripcion().trim().length === 0) {
      this.mostrarAvisoFoxPro('Ingrese alguna descripción');
      setTimeout(() => this.textareaDescripcion()?.nativeElement.focus());
      return;
    }

    if (this.archivoDuplicado()) {
      this.reiniciarFormularioRespaldo(`YA EXISTE OTRO ARCHIVO CON EL NOMBRE: ${archivoLimpio}`);
      return;
    }

    this.cargando.set(true);
    this.respaldoService
      .respaldar({
        archivo: archivoLimpio,
        usuario: this.nuevoUsuario().trim(),
        descripcion: this.nuevaDescripcion().trim(),
      })
      .subscribe({
        next: (resp) => {
          this.cargando.set(false);
          this.modoCrear.set(false);
          this.avisoFoxPro.set(null);
          this.popup.set({
            titulo: 'COPIAS DE SEGURIDAD VSIAF',
            texto: resp.mensaje,
            tipo: 'info',
          });
          this.cargarRespaldos(resp.respaldo.id);
        },
        error: (err: HttpErrorResponse) => {
          this.cargando.set(false);
          const msg = err.error?.message || 'Error al realizar el respaldo.';
          this.popup.set({
            titulo: 'ERROR VSIAF',
            texto: msg,
            tipo: 'error',
          });
        },
      });
  }

  // --- RESTAURAR ---
  protected iniciarRestaurar(): void {
    this.limpiarBarraCopia();
    const actual = this.seleccionado();
    if (!actual) return;

    this.popup.set({
      titulo: 'CONFIRMAR RESTAURACION',
      texto: `¿Está seguro de restaurar la base de datos usando el respaldo "${actual.archivo}.ZIP"?`,
      tipo: 'confirm',
      accion: 'restaurar',
    });
  }

  // --- ACTIVAR BARRA "COPIAR A ..." (Destino:) ---
  protected iniciarCopiarA(): void {
    if (!this.seleccionado()) return;
    this.modoCrear.set(false);
    this.avisoFoxPro.set(null);
    this.modoCopia.set('copiar-a');
    this.rutaCopia.set('');
    this.directoryHandle = null;
    this.archivoZipPendiente.set(null);
  }

  // --- ACTIVAR BARRA "COPIAR DE ..." (Dir:) ---
  protected iniciarCopiarDe(): void {
    this.modoCrear.set(false);
    this.avisoFoxPro.set(null);
    this.modoCopia.set('copiar-de');
    this.rutaCopia.set('');
    this.directoryHandle = null;
    this.archivoZipPendiente.set(null);
  }

  // --- BOTÓN "..." DE LA BARRA ---
  protected async abrirExplorador(): Promise<void> {
    if (this.modoCopia() === 'copiar-a') {
      try {
        if ('showDirectoryPicker' in window) {
          this.directoryHandle = await (window as any).showDirectoryPicker({
            mode: 'readwrite',
          });
          this.rutaCopia.set(`C:\\${this.directoryHandle.name}\\`);
        } else {
          this.rutaCopia.set('C:\\Descargas\\');
        }
      } catch {
        // Usuario canceló la ventana de selección de directorio
      }
      return;
    }

    if (this.modoCopia() === 'copiar-de') {
      const input = this.inputZipExterno()?.nativeElement;
      if (input) {
        input.value = '';
        input.click();
      }
    }
  }

  // --- SELECCIÓN DE ARCHIVO *.ZIP EN "COPIAR DE ..." ---
  protected onArchivoExternoSeleccionado(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const nombreBase = file.name.replace(/\.(zip|dbf)$/i, '').trim().toUpperCase();
    const yaExiste = this.respaldos().some(
      (r) => r.archivo.trim().toUpperCase() === nombreBase
    );

    if (yaExiste) {
      input.value = '';
      this.archivoZipPendiente.set(null);
      this.rutaCopia.set('');
      this.mostrarAvisoFoxPro(`YA EXISTE OTRO ARCHIVO CON EL NOMBRE: ${nombreBase}`);
      return;
    }

    this.archivoZipPendiente.set(file);
    this.rutaCopia.set(`C:\\${file.name}`);
  }

  // --- BOTÓN "copiar" DE LA BARRA ---
  protected ejecutarCopia(): void {
    if (!this.puedeEjecutarCopia()) return;

    if (this.modoCopia() === 'copiar-a') {
      const actual = this.seleccionado();
      if (!actual) return;

      this.cargando.set(true);
      this.respaldoService.copiarA(actual.id).subscribe({
        next: async (blob) => {
          const nombreArchivo = `${actual.archivo}.ZIP`;
          try {
            if (this.directoryHandle) {
              const fileHandle = await this.directoryHandle.getFileHandle(nombreArchivo, { create: true });
              const writable = await fileHandle.createWritable();
              await writable.write(blob);
              await writable.close();
            } else {
              const url = window.URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = nombreArchivo;
              link.click();
              window.URL.revokeObjectURL(url);
            }

            const rutaMostrada = this.rutaCopia();
            this.cargando.set(false);
            this.limpiarBarraCopia();
            this.popup.set({
              titulo: 'COPIAR A DESTINO EXTERNO',
              texto: `Respaldo ${nombreArchivo} exportado correctamente en ${rutaMostrada} (incluye BACKUPS.DBF).`,
              tipo: 'info',
            });
          } catch {
            this.cargando.set(false);
            this.popup.set({
              titulo: 'ERROR VSIAF',
              texto: 'No se pudo escribir el archivo en el directorio seleccionado.',
              tipo: 'error',
            });
          }
        },
        error: () => {
          this.cargando.set(false);
          this.popup.set({
            titulo: 'ERROR VSIAF',
            texto: 'No se pudo generar la copia externa del respaldo.',
            tipo: 'error',
          });
        },
      });
      return;
    }

    const file = this.archivoZipPendiente();
    if (this.modoCopia() === 'copiar-de' && file) {
      this.cargando.set(true);
      this.respaldoService.copiarDe(file).subscribe({
        next: (resp) => {
          this.cargando.set(false);
          this.limpiarBarraCopia();
          this.popup.set({
            titulo: 'COPIAR DE ORIGEN EXTERNO',
            texto: resp.mensaje,
            tipo: 'info',
          });
          this.cargarRespaldos(resp.respaldo.id);
        },
        error: (err: HttpErrorResponse) => {
          this.cargando.set(false);
          this.limpiarBarraCopia();
          const msg = err.error?.message || 'Error al importar el respaldo externo.';
          this.popup.set({
            titulo: 'VALIDACION VSIAF',
            texto: msg,
            tipo: 'error',
          });
        },
      });
    }
  }

  // --- BORRAR ---
  protected iniciarBorrar(): void {
    this.limpiarBarraCopia();
    const actual = this.seleccionado();
    if (!actual) return;

    this.popup.set({
      titulo: 'CONFIRMAR ELIMINACION',
      texto: `¿Está seguro de eliminar el backup "${actual.archivo}"?`,
      tipo: 'confirm',
      accion: 'borrar',
    });
  }

  protected responderConfirmacion(confirmado: boolean): void {
    const actual = this.seleccionado();
    const accion = this.popup()?.accion;
    this.popup.set(null);
    if (!actual) return;

    if (accion === 'restaurar') {
      if (!confirmado) {
        this.popup.set({
          titulo: 'OPERACION CANCELADA',
          texto: 'Proceso de restauración cancelado por el usuario.',
          tipo: 'error',
        });
        return;
      }

      this.cargando.set(true);
      this.respaldoService.restaurar(actual.id).subscribe({
        next: (resp) => {
          this.cargando.set(false);
          this.respaldoActivo.set(`${actual.archivo}.ZIP`);
          this.popup.set({
            titulo: 'RESTAURACION VSIAF',
            texto: resp.mensaje,
            tipo: 'info',
          });
        },
        error: () => {
          this.cargando.set(false);
          this.popup.set({
            titulo: 'ERROR VSIAF',
            texto: 'No se pudo restaurar el respaldo seleccionado.',
            tipo: 'error',
          });
        },
      });
      return;
    }

    // Acción borrar
    this.cargando.set(true);
    this.respaldoService.borrar(actual.id, confirmado).subscribe({
      next: (resp) => {
        this.cargando.set(false);
        if (confirmado) {
          this.popup.set({
            titulo: 'COPIAS DE SEGURIDAD VSIAF',
            texto: resp.mensaje,
            tipo: 'info',
          });
          this.seleccionado.set(null);
          this.cargarRespaldos();
        } else {
          this.mostrarAvisoFoxPro(resp.mensaje || 'Proceso de borrado de copia cancelada');
        }
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        const msg = err.error?.message || 'Error al intentar eliminar el respaldo.';
        this.popup.set({
          titulo: 'ERROR VSIAF',
          texto: msg,
          tipo: 'error',
        });
      },
    });
  }

  protected cerrarPopup(): void {
    this.popup.set(null);
  }

  protected onSalir(): void {
    this.avisoFoxPro.set(null);
    this.limpiarBarraCopia();
    this.closed.emit();
  }
}