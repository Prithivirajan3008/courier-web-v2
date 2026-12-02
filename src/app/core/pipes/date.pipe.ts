import { Pipe, PipeTransform } from '@angular/core';
import { fmtDateTime, fmtDay } from '../utils/date.util';

@Pipe({ name: 'dmy' })
export class DmyPipe implements PipeTransform {
  transform(v: string | null | undefined): string { return fmtDay(v); }
}

@Pipe({ name: 'dmyTime' })
export class DmyTimePipe implements PipeTransform {
  transform(v: string | null | undefined): string { return fmtDateTime(v); }
}