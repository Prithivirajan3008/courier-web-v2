import { Injectable, inject } from '@angular/core';
import { FileService } from './file.service';

@Injectable({ providedIn: 'root' })
export class DocxTemplateService {
  async render(templateUrl: string, data: Record<string, unknown>): Promise<Blob> {
    const [{ default: PizZip }, { default: Docxtemplater }] = await Promise.all([import('pizzip'), import('docxtemplater')]);
    const res = await fetch(templateUrl);
    if (!res.ok) throw new Error('Template not found');
    const doc = new Docxtemplater(new PizZip(await res.arrayBuffer()), { paragraphLoop: true, linebreaks: true, nullGetter: () => '' });
    doc.render(data);
    return doc.getZip().generate({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
  }

  private readonly files = inject(FileService);

  // save(blob: Blob, fileName: string): void {
  //   const url = URL.createObjectURL(blob);
  //   const a = document.createElement('a');
  //   a.href = url;
  //   a.download = fileName;
  //   a.click();
  //   setTimeout(() => URL.revokeObjectURL(url), 10_000);
  // }

  save(blob: Blob, fileName: string): void { void this.files.save(blob, fileName); }
  
  async download(templateUrl: string, fileName: string, data: Record<string, unknown>): Promise<void> {
    this.save(await this.render(templateUrl, data), fileName);
  }
}