import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PHOTO_TTL_DAYS } from '../constants/parcel.constants';
import { Parcel } from '../models/parcel.model';
import { nowIso } from '../utils/date.util';
import { DbService } from './db.service';
import { ParcelService } from './parcel.service';

interface PhotoRow { id: string; op: 'put' | 'delete' | 'cache'; blob: Blob | null; at: string }
export type PhotoState = 'none' | 'active' | 'expired';
export class PhotoGoneError extends Error {}

@Injectable({ providedIn: 'root' })
export class PhotoService {
  private readonly http = inject(HttpClient);
  private readonly db = inject(DbService);
  private readonly parcels = inject(ParcelService);

  state(p: Pick<Parcel, 'photoAt'>): PhotoState {
    if (!p.photoAt) return 'none';
    return Date.now() - new Date(p.photoAt).getTime() > PHOTO_TTL_DAYS * 86_400_000 ? 'expired' : 'active';
  }

  /** Add or replace. Saved on this device at once; uploaded on the next sync. */
  async attach(parcelId: string, file: Blob): Promise<void> {
    const p = this.parcels.byId(parcelId);
    if (!p) throw new Error('Parcel not found');
    const blob = await this.compress(file);
    const at = nowIso();
    await this.putRow({ id: parcelId, op: 'put', blob, at });
    await this.parcels.save({ ...p, photoAt: at }); // save() (not update()) so locked parcels can still get a photo
  }

  async remove(parcelId: string): Promise<void> {
    const p = this.parcels.byId(parcelId);
    if (!p) return;
    await this.putRow({ id: parcelId, op: 'delete', blob: null, at: nowIso() });
    await this.parcels.save({ ...p, photoAt: null });
    void this.flush();
  }

  /** Local first, then the API (which reads the S3 bucket). */
  async load(p: Parcel): Promise<Blob> {
    if (this.state(p) !== 'active') throw new PhotoGoneError();
    const row = await this.db.get<PhotoRow>('photos', p.id);
    if (row?.blob && (row.op === 'put' || (row.op === 'cache' && row.at >= (p.photoAt ?? '')))) return row.blob;
    try {
      const blob = await firstValueFrom(this.http.get(`/api/parcels/${p.id}/photo`, { responseType: 'blob' }));
      await this.putRow({ id: p.id, op: 'cache', blob, at: nowIso() });
      return blob;
    } catch (e) {
      if (e instanceof HttpErrorResponse && (e.status === 404 || e.status === 410)) throw new PhotoGoneError();
      throw e;
    }
  }

  /** Called by SyncService after the parcel changes were pushed (the server needs the parcel first). */
  async flush(): Promise<void> {
    const rows = (await this.db.all<PhotoRow>('photos')).filter((r) => r.op === 'put' || r.op === 'delete');
    for (const r of rows) {
      try {
        if (r.op === 'put') {
          await firstValueFrom(this.http.put(`/api/parcels/${r.id}/photo`, r.blob, { headers: { 'Content-Type': 'image/jpeg' } }));
          const now = await this.db.get<PhotoRow>('photos', r.id);
          if (now?.at === r.at) await this.putRow({ ...r, op: 'cache' }); // keep the blob for viewing
        } else {
          await firstValueFrom(this.http.delete(`/api/parcels/${r.id}/photo`));
          const now = await this.db.get<PhotoRow>('photos', r.id);
          if (now?.at === r.at) await this.db.delete('photos', r.id);
        }
      } catch { /* offline, or parcel not on the server yet (409): retried on the next sync */ }
    }
  }

  /** Removes local copies of photos older than 3 days. */
  async purgeExpired(): Promise<void> {
    for (const r of await this.db.all<PhotoRow>('photos')) {
      const p = this.parcels.byId(r.id);
      const gone = r.op === 'cache' ? !p || this.state(p) !== 'active' : r.op === 'put' && !!p && this.state(p) === 'expired';
      if (gone) await this.db.delete('photos', r.id);
    }
  }

  private putRow(row: PhotoRow): Promise<void> {
    return this.db.putAll([{ store: 'photos', value: row }]);
  }

  /** Shrinks phone photos to max 1280px JPEG (about 200 KB). */
  private async compress(file: Blob): Promise<Blob> {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read the photo'))), 'image/jpeg', 0.75));
  }
}