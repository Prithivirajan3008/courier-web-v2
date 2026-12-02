import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';

@Injectable({ providedIn: 'root' })
export class CameraService {
  readonly native = Capacitor.isNativePlatform();

  /** Opens the camera (Android app only). Returns null if the user cancels. */
  async capture(): Promise<File | null> {
    const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera');
    try {
      const img = await Camera.getPhoto({
        source: CameraSource.Camera,
        resultType: CameraResultType.Uri,
        quality: 80,
        width: 1600,
        correctOrientation: true,
        saveToGallery: false,
      });
      if (!img.webPath) return null;
      const blob = await (await fetch(img.webPath)).blob();
      return new File([blob], `parcel-${Date.now()}.jpg`, { type: blob.type || 'image/jpeg' });
    } catch (e) {
      if (/cancel/i.test(String((e as { message?: string })?.message))) return null;
      throw e; // permission denied, no camera, etc.
    }
  }
}