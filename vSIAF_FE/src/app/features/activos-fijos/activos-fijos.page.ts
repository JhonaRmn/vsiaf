import { Component, OnInit, ViewChild, ElementRef, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ActivoFijoService } from '../../services/activo-fijo.service';
import { ActivoFijoDto, CatalogoItem } from '../../models/activo-fijo.model';

type ModoFormulario = 'consulta' | 'nuevo' | 'editar';

const MESES = [
  '', 'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
];

@Component({
  selector: 'app-activos-fijos',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './activos-fijos.page.html',
  styleUrl: './activos-fijos.page.scss'
})
export class ActivosFijosPage implements OnInit {
  @ViewChild('codigoInput') codigoInput?: ElementRef<HTMLInputElement>;

  private service = inject(ActivoFijoService);
  private router = inject(Router);

  modo = signal<ModoFormulario>('consulta');
  mensajeError = signal<string>('');
  toastFoxPro = signal<string>('');
  toastPosicion = signal<'left' | 'right'>('right');
  alertaVsiaf = signal<string>('');
  mostrarModalBuscar = signal<boolean>(false);
  mostrarModalTransferir = signal<boolean>(false);
  mostrarModalDuplicar = signal<boolean>(false);
  nuevoCodigoDuplicar = signal<string>('');
  costoTexto = signal<string>('0.00');
  private toastTimer: any;

  // Confirmación FoxPro (Eliminar / Aprobar)
  confirmacionFoxPro = signal<{ tipo: 'eliminar' | 'aprobar'; mensaje: string } | null>(null);

  // Lista completa de activos e índice actual para navegación directa
  listaActivos = signal<ActivoFijoDto[]>([]);
  indiceActual = signal<number>(-1);

  puedeAnterior = computed(() => this.listaActivos().length > 1 && this.indiceActual() > 0);
  puedeSiguiente = computed(() => {
    const total = this.listaActivos().length;
    const idx = this.indiceActual();
    return total > 1 && idx >= 0 && idx < total - 1;
  });

  // Posición de ventana principal y ventanas emergentes
  posX = signal<number>(8);
  posY = signal<number>(36);
  buscarPosX = signal<number>(70);
  buscarPosY = signal<number>(55);
  alertaPosX = signal<number>(260);
  alertaPosY = signal<number>(220);
  duplicarPosX = signal<number>(220);
  duplicarPosY = signal<number>(210);
  confirmPosX = signal<number>(280);
  confirmPosY = signal<number>(210);
  transferPosX = signal<number>(18);
  transferPosY = signal<number>(48);

  // Catálogos y unidad activa
  unidadActiva = signal<any>(null);
  unidades = signal<any[]>([]);
  grupos = signal<CatalogoItem[]>([]);
  auxiliares = signal<CatalogoItem[]>([]);
  todosAuxiliares = signal<CatalogoItem[]>([]);
  oficinas = signal<CatalogoItem[]>([]);
  responsables = signal<CatalogoItem[]>([]);
  todosResponsables = signal<CatalogoItem[]>([]);
  estados = signal<CatalogoItem[]>([]);
  organismos = signal<CatalogoItem[]>([]);

  // Ficha actual y cálculos
  ficha = signal<ActivoFijoDto>(this.crearModeloVacio());
  calculos = signal<any>({
    cargo: '',
    factorActual: 1,
    valorActual: null,
    porcDeprecia: 0,
    depGestion: 0,
    depAcumulada: null,
    valorNeto: null,
    diasVida: 0,
    depreciar: false,
    actualizar: false,
    ufvHoy: 2.35998,
    ufvCalculo: 2.35998,
    calcDia: new Date().getDate(),
    calcMes: new Date().getMonth() + 1,
    calcAno: new Date().getFullYear()
  });

  // Transferencia
  transferencia = {
    unidadId: 1,
    oficinaId: 0,
    responsableId: 0,
    auxiliarId: 0
  };
  responsablesDestino = signal<CatalogoItem[]>([]);

  // Búsqueda
  resultadosBusqueda = signal<ActivoFijoDto[]>([]);
  codigosDisponibles = signal<string[]>([]);
  registroSeleccionadoBusqueda = signal<ActivoFijoDto | null>(null);
  auxiliaresBusqueda = signal<CatalogoItem[]>([]);
  responsablesBusqueda = signal<CatalogoItem[]>([]);
  filtros = {
    grupoId: '',
    auxiliarId: '',
    oficinaId: '',
    responsableId: '',
    codigo: '',
    costo: '',
    apiEstado: ''
  };

  filasVacias = computed(() => {
    const faltantes = Math.max(0, 10 - this.resultadosBusqueda().length);
    return Array.from({ length: faltantes }, (_, i) => i);
  });

  esSoloLectura = computed(() => this.modo() === 'consulta');
  esEdicion = computed(() => this.modo() === 'editar');
  estaAprobado = computed(() => Number(this.ficha().apiEstado) === 1);
  esEdicionAprobado = computed(() => this.esEdicion() && this.estaAprobado());
  nombreMesCalculo = computed(() => MESES[Number(this.calculos().calcMes)] || '');

  ngOnInit(): void {
    this.mostrarToastFoxPro('Reindexando...', 'right');
    this.inicializarPantalla();
  }

  private inicializarPantalla(reintento = 0): void {
    forkJoin({
      unidad: this.service.getUnidadSeleccionada().pipe(catchError(() => of(null))),
      grupos: this.service.getGrupos().pipe(catchError(() => of([]))),
      oficinas: this.service.getOficinas().pipe(catchError(() => of([]))),
      estados: this.service.getEstados().pipe(catchError(() => of([]))),
      organismos: this.service.getOrganismosFinanciadores().pipe(catchError(() => of([]))),
      activos: this.service.buscar({}).pipe(catchError(() => of([])))
    }).subscribe(({ unidad, grupos, oficinas, estados, organismos, activos }) => {
      if ((!grupos || grupos.length === 0) && reintento < 4) {
        setTimeout(() => this.inicializarPantalla(reintento + 1), 3000);
        return;
      }

      if (unidad) {
        this.unidadActiva.set(unidad);
        this.unidades.set([unidad]);
      }
      this.grupos.set(grupos ?? []);
      this.oficinas.set(oficinas ?? []);
      this.estados.set(estados ?? []);
      this.organismos.set(organismos ?? []);

      // Precargar auxiliares y responsables para búsquedas y grillas
      (grupos ?? []).forEach(item => {
        this.service.getAuxiliaresPorGrupo(item.id).subscribe(auxs => {
          this.todosAuxiliares.update(prev => {
            const ids = new Set(prev.map(x => x.id));
            const merged = [...prev, ...auxs.filter(x => !ids.has(x.id))];
            if (!this.filtros.grupoId) this.auxiliaresBusqueda.set(merged);
            return merged;
          });
        });
      });

      (oficinas ?? []).forEach(item => {
        this.service.getResponsablesPorOficina(item.id).subscribe(resps => {
          this.todosResponsables.update(prev => {
            const ids = new Set(prev.map(x => x.id));
            const merged = [...prev, ...resps.filter(x => !ids.has(x.id))];
            if (!this.filtros.oficinaId) this.responsablesBusqueda.set(merged);
            return merged;
          });
        });
      });

      const todos = (activos ?? []).sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
      const validos = todos.filter((x: any) => !!x.descrip?.trim());
      const items = validos.length > 0 ? validos : todos;

      this.listaActivos.set(items);

      if (items.length === 0) {
        this.indiceActual.set(-1);
        this.ficha.set(this.crearModeloVacio());
        this.costoTexto.set('0.00');
        return;
      }

      this.indiceActual.set(0);
      if (items[0]?.id) {
        this.cargarFichaCompleta(items[0].id);
      }
    });
  }

  onFormFocusIn(event: FocusEvent): void {
    if (this.modo() !== 'nuevo') return;
    const target = event.target as HTMLElement;
    const inputCod = this.codigoInput?.nativeElement;
    if (inputCod && target !== inputCod && !this.ficha().codigo?.trim()) {
      this.mostrarToastFoxPro('El codigo no puede quedar vacio', 'right');
      setTimeout(() => inputCod.focus(), 0);
    }
  }

  private formatearNumeroMonto(valor: number): string {
    const num = Number(valor) || 0;
    return num.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  onCostoInput(valor: string): void {
    this.costoTexto.set(valor);
    const limpio = String(valor).replace(/,/g, '');
    const numero = parseFloat(limpio);
    this.ficha.update(f => ({ ...f, costo: isNaN(numero) ? 0 : numero }));
    this.recalcularValoresLocales();
  }

  onCostoBlur(): void {
    this.costoTexto.set(this.formatearNumeroMonto(this.ficha().costo));
  }

  private recalcularValoresLocales(): void {
    const f = this.ficha();
    const grupo: any = this.grupos().find(g => Number(g.id) === Number(f.grupoId));
    const vida = Number(f.vidaUtil || grupo?.vidaUtil || 0);
    const porc = vida > 0 ? +(100 / vida).toFixed(2) : 0;
    const costo = Number(f.costo || 0);

    const calcDia = Number(this.calculos().calcDia || new Date().getDate());
    const calcMes = Number(this.calculos().calcMes || new Date().getMonth() + 1);
    const calcAno = Number(this.calculos().calcAno || new Date().getFullYear());

    let dias = 1;
    if (f.ano && f.mes && f.dia) {
      const fIni = new Date(f.ano, f.mes - 1, f.dia);
      const fFin = new Date(calcAno, calcMes - 1, calcDia);
      const diff = Math.floor((fFin.getTime() - fIni.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      dias = Math.max(1, diff);
    }

    const factor = 1;
    const valorActual = +(costo * factor).toFixed(2);
    const depGestion = vida > 0 ? +((valorActual * (porc / 100) / 365) * dias).toFixed(2) : 0;
    const depAcumulada = +(Number(f.depacu || 0) + depGestion).toFixed(2);
    const valorNeto = +(valorActual - depAcumulada).toFixed(2);

    this.calculos.update(c => ({
      ...c,
      factorActual: factor,
      valorActual: costo > 0 ? valorActual : null,
      porcDeprecia: porc,
      diasVida: costo > 0 ? dias : 0,
      depGestion,
      depAcumulada: costo > 0 ? depAcumulada : null,
      valorNeto: costo > 0 ? valorNeto : null,
      depreciar: !!(grupo?.depreciar ?? grupo?.deprecia),
      actualizar: !!(grupo?.actualizar ?? grupo?.actualiza)
    }));
  }

  private mostrarToastFoxPro(texto: string, posicion: 'left' | 'right' = 'right'): void {
    this.toastPosicion.set(posicion);
    this.toastFoxPro.set(texto);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastFoxPro.set(''), 3500);
  }

  iniciarArrastre(
    event: MouseEvent,
    target: 'principal' | 'buscar' | 'alerta' | 'duplicar' | 'confirm' | 'transfer' = 'principal'
  ): void {
    event.stopPropagation();
    const sigX =
      target === 'principal' ? this.posX :
      target === 'buscar' ? this.buscarPosX :
      target === 'duplicar' ? this.duplicarPosX :
      target === 'confirm' ? this.confirmPosX :
      target === 'transfer' ? this.transferPosX : this.alertaPosX;
    const sigY =
      target === 'principal' ? this.posY :
      target === 'buscar' ? this.buscarPosY :
      target === 'duplicar' ? this.duplicarPosY :
      target === 'confirm' ? this.confirmPosY :
      target === 'transfer' ? this.transferPosY : this.alertaPosY;

    const offsetX = event.clientX - sigX();
    const offsetY = event.clientY - sigY();

    const mover = (e: MouseEvent) => {
      sigX.set(Math.max(0, e.clientX - offsetX));
      sigY.set(Math.max(0, e.clientY - offsetY));
    };

    const soltar = () => {
      window.removeEventListener('mousemove', mover);
      window.removeEventListener('mouseup', soltar);
    };

    window.addEventListener('mousemove', mover);
    window.addEventListener('mouseup', soltar);
  }

  private crearModeloVacio(): ActivoFijoDto {
    return {
      codigo: '',
      codigoSec: '',
      descrip: '',
      vidaUtil: 0,
      costo: 0,
      depacu: 0,
      dia: 0,
      mes: 0,
      ano: 0,
      observ: '',
      codRube: '',
      nroConv: '',
      apiEstado: 0,
      unidadId: this.unidadActiva()?.id ?? 1,
      grupoId: 0,
      auxiliarId: 0,
      oficinaId: 0,
      responsableId: 0,
      estadoId: 0,
      organismoFinId: 0
    };
  }

  getNombreGrupo(id: number): string {
    const g: any = this.grupos().find(x => Number(x.id) === Number(id));
    return g ? (g.nombre || g.descrip) : String(id || '');
  }

  getNombreAuxiliar(id: number): string {
    const a: any = this.todosAuxiliares().find(x => Number(x.id) === Number(id)) || this.auxiliares().find(x => Number(x.id) === Number(id));
    return a ? (a.nomAux || a.nombre || a.descrip) : String(id || '');
  }

  getNombreOficina(id: number): string {
    const o: any = this.oficinas().find(x => Number(x.id) === Number(id));
    return o ? (o.nomOfic || o.nombre || o.descrip) : String(id || '');
  }

  getNombreResponsable(id: number): string {
    const r: any = this.todosResponsables().find(x => Number(x.id) === Number(id)) || this.responsables().find(x => Number(x.id) === Number(id));
    return r ? (r.nomResp || r.nombre) : String(id || '');
  }

  cargarListaActivos(irAlUltimo = false, idSeleccionar?: number): void {
    this.service.buscar({}).subscribe({
      next: (lista) => {
        const todos = (lista ?? []).sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
        const validos = todos.filter((x: any) => !!x.descrip?.trim());
        const items = validos.length > 0 ? validos : todos;

        this.listaActivos.set(items);

        if (items.length === 0) {
          this.indiceActual.set(-1);
          this.ficha.set(this.crearModeloVacio());
          this.costoTexto.set('0.00');
          return;
        }

        let idx = irAlUltimo ? items.length - 1 : 0;
        if (idSeleccionar) {
          const encontrado = items.findIndex(x => x.id === idSeleccionar);
          if (encontrado >= 0) idx = encontrado;
        }

        this.indiceActual.set(idx);
        if (items[idx]?.id) {
          this.cargarFichaCompleta(items[idx].id!);
        }
      }
    });
  }

  cargarFichaCompleta(id: number): void {
    const baseLista: any = this.listaActivos().find(x => x.id === id) ?? {};
    this.service.obtenerFicha(id).subscribe(resp => {
      const detalle = resp?.activo ?? resp ?? {};
      const raw = { ...baseLista, ...detalle };
      const grupoId = Number(raw.grupoId ?? raw.grupo?.id ?? 0);
      const grupo: any = this.grupos().find(g => Number(g.id) === grupoId);

      const datos: ActivoFijoDto = {
        ...raw,
        codigo: raw.codigo ?? '',
        codigoSec: raw.codigoSec ?? '',
        descrip: raw.descrip ?? '',
        observ: raw.observ ?? '',
        codRube: raw.codRube ?? '',
        nroConv: raw.nroConv ?? '',
        apiEstado: Number(raw.apiEstado ?? 0),
        costo: Number(raw.costo ?? 0),
        depacu: Number(raw.depacu ?? 0),
        dia: Number(raw.dia ?? 0),
        mes: Number(raw.mes ?? 0),
        ano: Number(raw.ano ?? 0),
        vidaUtil: Number(raw.vidaUtil ?? grupo?.vidaUtil ?? 0),
        grupoId,
        auxiliarId: Number(raw.auxiliarId ?? raw.auxiliar?.id ?? 0),
        oficinaId: Number(raw.oficinaId ?? raw.oficina?.id ?? 0),
        responsableId: Number(raw.responsableId ?? raw.responsable?.id ?? 0),
        estadoId: Number(raw.estadoId ?? raw.estado?.id ?? 0),
        organismoFinId: Number(raw.organismoFinId ?? raw.organismoFin?.id ?? 0)
      };

      this.ficha.set(datos);
      this.costoTexto.set(this.formatearNumeroMonto(datos.costo));
      this.calculos.update(c => ({ ...c, ...resp }));

      if (datos.grupoId) {
        this.service.getAuxiliaresPorGrupo(datos.grupoId).subscribe(a => {
          this.auxiliares.set(a);
          this.ficha.update(f => ({ ...f, auxiliarId: datos.auxiliarId }));
        });
      } else {
        this.auxiliares.set([]);
      }

      if (datos.oficinaId) {
        this.service.getResponsablesPorOficina(datos.oficinaId).subscribe(r => {
          this.responsables.set(r);
          this.ficha.update(f => ({ ...f, responsableId: datos.responsableId }));
          this.actualizarCargo();
        });
      } else {
        this.responsables.set([]);
      }

      this.recalcularValoresLocales();
    });
  }

  onGrupoChange(grupoId: number, limpiarAuxiliar = true): void {
    const grupo: any = this.grupos().find(g => Number(g.id) === Number(grupoId));
    this.ficha.update(f => ({
      ...f,
      grupoId: Number(grupoId),
      vidaUtil: grupo?.vidaUtil ?? f.vidaUtil,
      auxiliarId: limpiarAuxiliar ? 0 : f.auxiliarId
    }));
    this.recalcularValoresLocales();
    if (grupoId) {
      this.service.getAuxiliaresPorGrupo(Number(grupoId)).subscribe(a => this.auxiliares.set(a));
    } else {
      this.auxiliares.set([]);
    }
  }

  onOficinaChange(oficinaId: number, limpiarResp = true): void {
    this.ficha.update(f => ({
      ...f,
      oficinaId: Number(oficinaId),
      responsableId: limpiarResp ? 0 : f.responsableId
    }));
    if (oficinaId) {
      this.service.getResponsablesPorOficina(Number(oficinaId)).subscribe(r => {
        this.responsables.set(r);
        if (!limpiarResp) this.actualizarCargo();
      });
    } else {
      this.responsables.set([]);
    }
  }

  actualizarCargo(): void {
    const resp = this.responsables().find(r => Number(r.id) === Number(this.ficha().responsableId));
    this.calculos.update(c => ({ ...c, cargo: resp?.cargo ?? '' }));
  }

  establecerHoy(): void {
    const hoy = new Date();
    this.calculos.update(c => ({
      ...c,
      calcDia: hoy.getDate(),
      calcMes: hoy.getMonth() + 1,
      calcAno: hoy.getFullYear()
    }));
    this.service.hoy().subscribe({
      next: (res) => {
        if (res) this.calculos.update(c => ({ ...c, ...res }));
        this.recalcularValoresLocales();
      },
      error: () => this.recalcularValoresLocales()
    });
  }

  // --- Botonera VSIAF ---
  nuevo(): void {
    const hoy = new Date();
    this.mensajeError.set('');
    this.toastFoxPro.set('');
    this.costoTexto.set('0.00');
    this.ficha.set({
      ...this.crearModeloVacio(),
      dia: hoy.getDate(),
      mes: hoy.getMonth() + 1,
      ano: hoy.getFullYear()
    });
    this.calculos.update(c => ({
      ...c,
      cargo: '',
      ufvHoy: c.ufvCalculo || 2.35998,
      factorActual: 0,
      valorActual: null,
      depAcumulada: null,
      valorNeto: null,
      depGestion: 0,
      porcDeprecia: 0,
      diasVida: 0,
      depreciar: false,
      actualizar: false
    }));
    this.modo.set('nuevo');
    setTimeout(() => this.codigoInput?.nativeElement?.focus(), 50);
  }

  modificar(): void {
    this.mensajeError.set('');
    if (!this.ficha().id) {
      this.mostrarToastFoxPro('Error en el sistema!!', 'right');
      return;
    }
    this.modo.set('editar');
  }

  cancelar(): void {
    this.mensajeError.set('');
    this.toastFoxPro.set('');
    this.modo.set('consulta');
    this.ficha().id ? this.cargarFichaCompleta(this.ficha().id!) : this.cargarListaActivos(false);
  }

  guardar(): void {
    const actual = this.ficha();
    const eraEdicion = this.modo() === 'editar';

    if (!actual.codigo?.trim()) {
      this.mostrarToastFoxPro('El codigo no puede quedar vacio', 'right');
      setTimeout(() => this.codigoInput?.nativeElement?.focus(), 0);
      return;
    }
    if (eraEdicion && !actual.id) {
      this.mostrarToastFoxPro('Error en el sistema!!', 'right');
      return;
    }
    if (!actual.organismoFinId) {
      this.mostrarToastFoxPro('Debe seleccionar un Organismo Financiador', 'right');
      return;
    }
    if (!actual.descrip?.trim()) {
      this.mostrarToastFoxPro('El archivo necesariamente debe tener una descripcion', 'right');
      return;
    }

    const peticion = this.modo() === 'nuevo'
      ? this.service.crear({ ...actual, unidadId: this.unidadActiva()?.id ?? actual.unidadId })
      : this.service.actualizar(actual.id!, actual);

    peticion.subscribe({
      next: (guardado) => {
        this.mensajeError.set('');
        this.modo.set('consulta');
        this.mostrarToastFoxPro(
          eraEdicion ? 'Activo modificado satisfactoriamente' : 'Registro guardado satisfactoriamente',
          'right'
        );
        this.cargarListaActivos(true, guardado.id);
      },
      error: (err) => this.mensajeError.set(err?.error?.message ?? 'Error al guardar el activo')
    });
  }

  aprobar(): void {
    if (!this.ficha().id || this.estaAprobado()) return;
    this.confirmPosX.set(Math.max(40, Math.round(window.innerWidth / 2 - 175)));
    this.confirmPosY.set(Math.max(80, Math.round(window.innerHeight / 2 - 75)));
    this.confirmacionFoxPro.set({
      tipo: 'aprobar',
      mensaje: 'Esta seguro de Aprobar este activo?.'
    });
  }

  eliminar(): void {
    if (!this.ficha().id || this.estaAprobado()) return;
    this.confirmPosX.set(Math.max(40, Math.round(window.innerWidth / 2 - 175)));
    this.confirmPosY.set(Math.max(80, Math.round(window.innerHeight / 2 - 75)));
    this.confirmacionFoxPro.set({
      tipo: 'eliminar',
      mensaje: 'Esta Seguro de Eliminar el Activo?'
    });
  }

  aceptarConfirmacionFoxPro(): void {
    const conf = this.confirmacionFoxPro();
    const id = this.ficha().id;
    this.confirmacionFoxPro.set(null);
    if (!conf || !id) return;

    if (conf.tipo === 'aprobar') {
      this.service.aprobar(id).subscribe({
        next: () => {
          this.ficha.update(f => ({ ...f, apiEstado: 1 }));
          this.listaActivos.update(lista => lista.map(x => x.id === id ? { ...x, apiEstado: 1 } : x));
          this.mostrarToastFoxPro('Activo aprobado satisfactoriamente', 'right');
          this.cargarFichaCompleta(id);
        },
        error: () => {
          this.service.actualizar(id, { ...this.ficha(), apiEstado: 1 }).subscribe(() => {
            this.ficha.update(f => ({ ...f, apiEstado: 1 }));
            this.listaActivos.update(lista => lista.map(x => x.id === id ? { ...x, apiEstado: 1 } : x));
            this.mostrarToastFoxPro('Activo aprobado satisfactoriamente', 'right');
            this.cargarFichaCompleta(id);
          });
        }
      });
    } else if (conf.tipo === 'eliminar') {
      this.service.eliminar(id).subscribe(() => {
        this.mostrarToastFoxPro('Activo eliminado satisfactoriamente', 'right');
        this.cargarListaActivos(false);
      });
    }
  }

  duplicar(): void {
    if (!this.ficha().id) {
      this.alertaPosX.set(Math.max(40, Math.round(window.innerWidth / 2 - 195)));
      this.alertaPosY.set(Math.max(80, Math.round(window.innerHeight / 2 - 80)));
      this.alertaVsiaf.set('No se permite duplicar activos con incorporaciones especiales.');
      return;
    }
    this.duplicarPosX.set(Math.max(40, Math.round(window.innerWidth / 2 - 210)));
    this.duplicarPosY.set(Math.max(90, Math.round(window.innerHeight / 2 - 75)));
    this.nuevoCodigoDuplicar.set('');
    this.mostrarModalDuplicar.set(true);
  }

  confirmarDuplicacion(): void {
    const nuevoCod = this.nuevoCodigoDuplicar().trim();
    if (!nuevoCod || !this.ficha().id) {
      this.mostrarToastFoxPro('Debe ingresar el Nuevo Codigo', 'right');
      return;
    }

    const copia: ActivoFijoDto = {
      ...this.ficha(),
      id: undefined,
      codigo: nuevoCod,
      apiEstado: 0
    };

    this.service.crear({ ...copia, unidadId: this.unidadActiva()?.id ?? copia.unidadId }).subscribe({
      next: (creado) => {
        this.mostrarModalDuplicar.set(false);
        this.mostrarToastFoxPro('Activo duplicado satisfactoriamente', 'right');
        this.cargarListaActivos(true, creado.id);
      },
      error: (err) => {
        this.mostrarModalDuplicar.set(false);
        this.mensajeError.set(err?.error?.message ?? 'No se pudo duplicar el activo');
      }
    });
  }

  salir(): void {
    this.router.navigateByUrl('/home');
  }

  // --- Transferir ---
  abrirTransferir(): void {
    if (!this.ficha().id) {
      this.mostrarToastFoxPro('No existe registro a transferir', 'right');
      return;
    }
    if (!this.estaAprobado()) {
      this.mostrarToastFoxPro('No se puede transferir un activo en estado ELABORADO', 'right');
      return;
    }

    const uActual: any = this.unidadActiva();
    const codigoUni = uActual?.codigo || uActual?.codUnid || 'SIS';
    const nombreUni = uActual?.nombre || uActual?.nomUnid || uActual?.descrip || 'CARRERA DE INGENIERIA DE SISTEMAS';
    const unidadNormalizada = {
      id: uActual?.id ?? this.ficha().unidadId ?? 1,
      codigo: codigoUni,
      nombre: nombreUni
    };

    this.unidadActiva.set(unidadNormalizada);
    this.unidades.set([unidadNormalizada]);

    if (this.auxiliares().length === 0 && this.todosAuxiliares().length > 0) {
      this.auxiliares.set(this.todosAuxiliares());
    }

    this.transferencia = {
      unidadId: unidadNormalizada.id,
      oficinaId: 0,
      responsableId: 0,
      auxiliarId: this.ficha().auxiliarId ?? 0
    };
    this.responsablesDestino.set([]);
    this.transferPosX.set(16);
    this.transferPosY.set(44);
    this.mostrarModalTransferir.set(true);
  }

  onOficinaDestinoChange(oficinaId: number): void {
    this.transferencia.oficinaId = Number(oficinaId);
    this.transferencia.responsableId = 0;
    if (oficinaId) {
      this.service.getResponsablesPorOficina(Number(oficinaId)).subscribe(r => this.responsablesDestino.set(r));
    } else {
      this.responsablesDestino.set([]);
    }
  }

  ejecutarTransferencia(): void {
    const id = this.ficha().id;
    if (!id || !this.transferencia.oficinaId || !this.transferencia.responsableId) {
      this.mostrarToastFoxPro('Debe seleccionar Nueva Oficina y Nuevo Responsable', 'right');
      return;
    }

    const payload = {
      unidadId: this.transferencia.unidadId,
      oficinaId: this.transferencia.oficinaId,
      responsableId: this.transferencia.responsableId,
      auxiliarId: this.transferencia.auxiliarId || this.ficha().auxiliarId
    };

    this.service.transferir(id, payload).subscribe({
      next: () => {
        this.mostrarModalTransferir.set(false);
        this.mostrarToastFoxPro('Activo transferido satisfactoriamente', 'right');
        this.cargarFichaCompleta(id);
      },
      error: () => {
        this.service.actualizar(id, { ...this.ficha(), ...payload }).subscribe(() => {
          this.mostrarModalTransferir.set(false);
          this.mostrarToastFoxPro('Activo transferido satisfactoriamente', 'right');
          this.cargarFichaCompleta(id);
        });
      }
    });
  }

  // Navegación con Primero, Anterior, Siguiente, Ultimo
  irPrimero(): void {
    const items = this.listaActivos();
    if (items.length === 0) return;
    this.indiceActual.set(0);
    if (items[0].id) this.cargarFichaCompleta(items[0].id!);
  }

  irAnterior(): void {
    const items = this.listaActivos();
    const idx = this.indiceActual();
    if (idx > 0 && items[idx - 1]?.id) {
      this.indiceActual.set(idx - 1);
      this.cargarFichaCompleta(items[idx - 1].id!);
    }
  }

  irSiguiente(): void {
    const items = this.listaActivos();
    const idx = this.indiceActual();
    if (idx >= 0 && idx < items.length - 1 && items[idx + 1]?.id) {
      this.indiceActual.set(idx + 1);
      this.cargarFichaCompleta(items[idx + 1].id!);
    }
  }

  irUltimo(): void {
    const items = this.listaActivos();
    if (items.length === 0) return;
    const lastIdx = items.length - 1;
    this.indiceActual.set(lastIdx);
    if (items[lastIdx].id) this.cargarFichaCompleta(items[lastIdx].id!);
  }

  // --- Búsqueda ---
  abrirBuscar(): void {
    this.registroSeleccionadoBusqueda.set(null);
    this.buscarPosX.set(Math.max(20, Math.round(window.innerWidth / 2 - 410)));
    this.buscarPosY.set(55);
    if (!this.filtros.grupoId) this.auxiliaresBusqueda.set(this.todosAuxiliares());
    if (!this.filtros.oficinaId) this.responsablesBusqueda.set(this.todosResponsables());
    this.mostrarModalBuscar.set(true);

    this.service.buscar({}).subscribe({
      next: (lista) => {
        const items = lista ?? [];
        this.resultadosBusqueda.set(items);
        if (items.length > 0) this.registroSeleccionadoBusqueda.set(items[0]);
        const cods = [...new Set(items.map(i => i.codigo).filter(Boolean))];
        this.codigosDisponibles.set(cods);
      },
      error: () => {
        this.resultadosBusqueda.set([]);
        this.codigosDisponibles.set([]);
      }
    });
  }

  onFiltroGrupoChange(grupoId: string): void {
    this.filtros.grupoId = grupoId;
    this.filtros.auxiliarId = '';
    if (grupoId) {
      this.service.getAuxiliaresPorGrupo(Number(grupoId)).subscribe(a => this.auxiliaresBusqueda.set(a));
    } else {
      this.auxiliaresBusqueda.set(this.todosAuxiliares());
    }
  }

  onFiltroOficinaChange(oficinaId: string): void {
    this.filtros.oficinaId = oficinaId;
    this.filtros.responsableId = '';
    if (oficinaId) {
      this.service.getResponsablesPorOficina(Number(oficinaId)).subscribe(r => this.responsablesBusqueda.set(r));
    } else {
      this.responsablesBusqueda.set(this.todosResponsables());
    }
  }

  limpiarFiltrosBusqueda(): void {
    this.filtros = {
      grupoId: '',
      auxiliarId: '',
      oficinaId: '',
      responsableId: '',
      codigo: '',
      costo: '',
      apiEstado: ''
    };
    this.auxiliaresBusqueda.set(this.todosAuxiliares());
    this.responsablesBusqueda.set(this.todosResponsables());
  }

  ejecutarBusqueda(): void {
    this.service.buscar(this.filtros).subscribe(lista => {
      const items = lista ?? [];
      this.resultadosBusqueda.set(items);
      if (items.length > 0) this.registroSeleccionadoBusqueda.set(items[0]);
    });
  }

  aceptarBusqueda(): void {
    const sel = this.registroSeleccionadoBusqueda() ?? this.resultadosBusqueda()[0];
    if (sel?.id) {
      this.seleccionarDesdeBusqueda(sel);
    } else {
      this.mostrarModalBuscar.set(false);
    }
  }

  seleccionarDesdeBusqueda(item: ActivoFijoDto): void {
    this.mostrarModalBuscar.set(false);
    if (item.id) {
      const idx = this.listaActivos().findIndex(x => x.id === item.id);
      if (idx >= 0) this.indiceActual.set(idx);
      this.cargarFichaCompleta(item.id);
    }
  }
}