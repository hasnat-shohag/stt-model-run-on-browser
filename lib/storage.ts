import { openDB, DBSchema } from 'idb';

interface ModelStorageDB extends DBSchema {
  models: {
    key: string;
    value: ArrayBuffer;
  };
}

export class ModelStorage {
  private dbName = 'stt-models-db';
  private opfsRoot: FileSystemDirectoryHandle | null = null;
  private useOPFS = false;

  constructor() {
    this.init();
  }

  private async init() {
    if (typeof navigator !== 'undefined' && navigator.storage?.getDirectory) {
      try {
        this.opfsRoot = await navigator.storage.getDirectory();
        this.useOPFS = true;
        console.log('Using OPFS for model storage');
      } catch (e) {
        console.warn('OPFS not supported or accessible, falling back to IndexedDB', e);
        this.useOPFS = false;
      }
    }
  }

  async saveModel(name: string, data: ArrayBuffer): Promise<void> {
    if (this.useOPFS && this.opfsRoot) {
      try {
        const fileHandle = await this.opfsRoot.getFileHandle(name, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(data);
        await writable.close();
        return;
      } catch (e) {
        console.error('Failed to save to OPFS, falling back to IDB', e);
      }
    }

    // Fallback to IDB
    const db = await openDB<ModelStorageDB>(this.dbName, 1, {
      upgrade(db) {
        db.createObjectStore('models');
      },
    });
    await db.put('models', data, name);
  }

  async getModel(name: string): Promise<ArrayBuffer | null> {
    if (this.useOPFS && this.opfsRoot) {
      try {
        const fileHandle = await this.opfsRoot.getFileHandle(name);
        const file = await fileHandle.getFile();
        return await file.arrayBuffer();
      } catch (e) {
        // File might not exist
        return null;
      }
    }

    // Fallback to IDB
    const db = await openDB<ModelStorageDB>(this.dbName, 1, {
      upgrade(db) {
        db.createObjectStore('models');
      },
    });
    return await db.get('models', name) || null;
  }

  async hasModel(name: string): Promise<boolean> {
    if (this.useOPFS && this.opfsRoot) {
      try {
        await this.opfsRoot.getFileHandle(name);
        return true;
      } catch {
        return false;
      }
    }

    const db = await openDB<ModelStorageDB>(this.dbName, 1, {
      upgrade(db) {
        db.createObjectStore('models');
      },
    });
    const val = await db.get('models', name);
    return !!val;
  }
}

export const modelStorage = new ModelStorage();
