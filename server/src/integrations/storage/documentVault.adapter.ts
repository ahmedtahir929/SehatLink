import fs from 'fs/promises';
import path from 'path';
import { decryptAes256Gcm, encryptAes256Gcm } from '../../core/crypto';

/**
 * Private Encrypted Document Vault interface (SEC-08, AC-04.12).
 * All files are stored encrypted at rest under random opaque keys — never public URLs.
 */
export interface DocumentVault {
  storeEncrypted(key: string, plaintext: Buffer, mimeType: string): Promise<{ storageKey: string }>;
  readDecrypted(key: string): Promise<{ content: Buffer; mimeType: string }>;
  delete(key: string): Promise<void>;
}

interface StoredRecord {
  ciphertext: Buffer;
  mimeType: string;
}

/**
 * Deterministic in-memory encrypted vault for automated tests.
 * Still performs real AES-256-GCM encryption so encryption invariants are truly tested.
 */
export class InMemoryEncryptedDocumentVault implements DocumentVault {
  private readonly records = new Map<string, StoredRecord>();

  constructor(private readonly encryptionKeyHex: string) {}

  async storeEncrypted(
    key: string,
    plaintext: Buffer,
    mimeType: string,
  ): Promise<{ storageKey: string }> {
    const ciphertext = encryptAes256Gcm(plaintext, this.encryptionKeyHex);
    this.records.set(key, { ciphertext, mimeType });
    return { storageKey: key };
  }

  async readDecrypted(key: string): Promise<{ content: Buffer; mimeType: string }> {
    const record = this.records.get(key);
    if (!record) {
      throw new Error(`Document not found for key: ${key}`);
    }
    return {
      content: decryptAes256Gcm(record.ciphertext, this.encryptionKeyHex),
      mimeType: record.mimeType,
    };
  }

  async getRawCiphertext(key: string): Promise<Buffer | undefined> {
    return this.records.get(key)?.ciphertext;
  }

  async delete(key: string): Promise<void> {
    this.records.delete(key);
  }
}

/**
 * Local private filesystem encrypted vault for local development (outside public webroot).
 * Production swaps this for `S3DocumentVault` via `STORAGE_PROVIDER=s3`.
 */
export class LocalEncryptedDocumentVault implements DocumentVault {
  constructor(
    private readonly baseDir: string,
    private readonly encryptionKeyHex: string,
  ) {}

  private resolveSafePath(key: string): string {
    const sanitized = key.replace(/[^a-zA-Z0-9._-]/g, '');
    if (!sanitized || sanitized !== key) {
      throw new Error('Invalid storage key format');
    }
    const resolvedBase = path.resolve(this.baseDir);
    const resolvedTarget = path.resolve(resolvedBase, sanitized);
    if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
      throw new Error('Path traversal attempt blocked');
    }
    return resolvedTarget;
  }

  async storeEncrypted(
    key: string,
    plaintext: Buffer,
    mimeType: string,
  ): Promise<{ storageKey: string }> {
    await fs.mkdir(this.baseDir, { recursive: true });
    const targetPath = this.resolveSafePath(key);
    const ciphertext = encryptAes256Gcm(plaintext, this.encryptionKeyHex);
    await fs.writeFile(targetPath, ciphertext, { mode: 0o600 });
    await fs.writeFile(`${targetPath}.meta`, JSON.stringify({ mimeType }), { mode: 0o600 });
    return { storageKey: key };
  }

  async readDecrypted(key: string): Promise<{ content: Buffer; mimeType: string }> {
    const targetPath = this.resolveSafePath(key);
    const ciphertext = await fs.readFile(targetPath);
    const metaRaw = await fs.readFile(`${targetPath}.meta`, 'utf8');
    const meta = JSON.parse(metaRaw) as { mimeType: string };
    return {
      content: decryptAes256Gcm(ciphertext, this.encryptionKeyHex),
      mimeType: meta.mimeType,
    };
  }

  async delete(key: string): Promise<void> {
    const targetPath = this.resolveSafePath(key);
    await fs.rm(targetPath, { force: true });
    await fs.rm(`${targetPath}.meta`, { force: true });
  }
}
