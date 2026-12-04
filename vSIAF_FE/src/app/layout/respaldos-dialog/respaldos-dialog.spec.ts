import { Component, output, signal } from '@angular/core';

@Component({
  selector: 'app-respaldos-dialog',
  imports: [],
  templateUrl: './respaldos-dialog.html',
  styleUrl: './respaldos-dialog.scss',
})
export class RespaldosDialog {
  readonly closed = output<void>();

  // ... tus señales respaldos y seleccionado ...

  protected onSalir(): void {
    this.closed.emit();
  }
}