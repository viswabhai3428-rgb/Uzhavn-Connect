import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../lib/firebase';

export interface UploadedImageResult {
  url: string;
  storageMode: 'firebase_storage' | 'compressed_fallback';
  warning?: string;
}

/**
 * Compresses an image data URL into a lightweight JPEG (<120KB) so Firestore
 * documents always stay safely within the 180,000-character rule limit if
 * Firebase Storage upload is blocked or offline.
 */
export async function compressDataUrl(
  dataUrl: string,
  maxDimension = 720,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * ratio));
      const height = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl.slice(0, 170000));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      let compressed = canvas.toDataURL('image/jpeg', quality);
      if (compressed.length > 165000) {
        compressed = canvas.toDataURL('image/jpeg', 0.45);
      }
      if (compressed.length > 165000) {
        const smallCanvas = document.createElement('canvas');
        smallCanvas.width = Math.max(1, Math.round(width * 0.6));
        smallCanvas.height = Math.max(1, Math.round(height * 0.6));
        const sctx = smallCanvas.getContext('2d');
        if (sctx) {
          sctx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
          compressed = smallCanvas.toDataURL('image/jpeg', 0.5);
        }
      }
      resolve(compressed);
    };
    img.onerror = () => resolve(dataUrl.slice(0, 170000));
    img.src = dataUrl;
  });
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function uploadAgriculturalImage(params: {
  uid: string;
  folder: 'crops' | 'reports';
  fileName: string;
  dataUrl: string;
}): Promise<UploadedImageResult> {
  const cleanName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60) || 'photo.jpg';
  const compressed = await compressDataUrl(params.dataUrl, 960, 0.78);
  const storagePath = `${params.folder}/${params.uid}/${Date.now()}_${cleanName}`;
  const storageRef = ref(storage, storagePath);

  try {
    const blob = await dataUrlToBlob(compressed);
    const uploadPromise = uploadBytes(storageRef, blob, {
      contentType: blob.type || 'image/jpeg',
    });
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Firebase Storage upload timed out')), 7000)
    );
    await Promise.race([uploadPromise, timeoutPromise]);
    const downloadUrl = await getDownloadURL(storageRef);
    return {
      url: downloadUrl,
      storageMode: 'firebase_storage',
    };
  } catch (err) {
    const compact = await compressDataUrl(params.dataUrl, 640, 0.62);
    return {
      url: compact,
      storageMode: 'compressed_fallback',
      warning:
        err instanceof Error
          ? `Firebase Storage unavailable (${err.message}); stored compressed image thumbnail in Firestore.`
          : 'Firebase Storage unavailable; stored compressed image thumbnail in Firestore.',
    };
  }
}

export async function testFirebaseStorageUpload(uid: string): Promise<{
  ok: boolean;
  message: string;
  downloadUrl?: string;
}> {
  try {
    const testPath = `diagnostics/${uid}/ping_${Date.now()}.txt`;
    const storageRef = ref(storage, testPath);
    const blob = new Blob([`AgriPulse Storage check ${new Date().toISOString()}`], {
      type: 'text/plain',
    });
    await Promise.race([
      uploadBytes(storageRef, blob),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Storage upload timed out after 7s')), 7000)
      ),
    ]);
    const url = await getDownloadURL(storageRef);
    return {
      ok: true,
      message: 'Firebase Storage upload and download URL generation succeeded.',
      downloadUrl: url,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Firebase Storage test failed.',
    };
  }
}
