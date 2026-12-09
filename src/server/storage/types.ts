// Almacenamiento de PDFs detrás de una interfaz.
// - Desarrollo: LocalDiskStorage (carpeta fuera de /public).
// - Producción: S3-compatible (Cloudflare R2, AWS S3, Supabase Storage).
// Los archivos NUNCA son públicos: se sirven por URL firmada de corta
// duración tras comprobar que el análisis pertenece al usuario.

export interface StoredObject {
  key: string;
  sizeBytes: number;
  sha256: string;
}

export interface StorageProvider {
  put(key: string, data: Uint8Array, contentType: string): Promise<StoredObject>;
  get(key: string): Promise<Uint8Array>;
  delete(key: string): Promise<void>;
  signedUrl(key: string, expiresInSeconds: number): Promise<string>;
  /** Tamaño del objeto, o null si no existe. Se consulta antes de descargarlo. */
  size(key: string): Promise<number | null>;
  /**
   * URL firmada para que el navegador suba directamente (PUT) al bucket.
   * Solo en almacenamiento S3/R2. El tipo y la longitud quedan firmados:
   * el bucket rechaza un cuerpo de otro tamaño.
   */
  presignPut?(key: string, opts: { contentType: string; contentLength: number; expiresInSeconds: number }): Promise<string>;
}

/** Clave con prefijo de usuario: aislamiento + borrado por usuario sencillo. */
export const paperStorageKey = (userId: string, paperId: string) =>
  `users/${userId}/papers/${paperId}.pdf`;

/**
 * Zona temporal de subidas directas, en la raíz del bucket para que una
 * regla de ciclo de vida por prefijo (`incoming/`, 1 día) limpie las subidas
 * abandonadas. La app la borra al completar; la regla es la red de seguridad.
 */
export const incomingStorageKey = (userId: string, uploadId: string) =>
  `incoming/${userId}/${uploadId}.pdf`;
