/**
 * Where uploaded files are kept. Code depends on this interface, not on
 * Azure, so the storage service can be swapped (or faked in tests)
 * without touching anything that uses it.
 */
export interface FileStorage {
  upload(key: string, data: Buffer, contentType: string): Promise<void>;
  download(key: string): Promise<Buffer>;
  /** Succeeds even if the file is already gone. */
  delete(key: string): Promise<void>;
}

/** Injection token, e.g. `@Inject(FILE_STORAGE) storage: FileStorage`. */
export const FILE_STORAGE = Symbol('FILE_STORAGE');
