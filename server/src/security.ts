import crypto from 'node:crypto';

// Clave secreta para cifrado a nivel de campo (AES-256-GCM)
const ENCRYPTION_KEY = process.env.FIELD_ENCRYPTION_KEY || 'arriendapp_secret_key_32_bytes_len!!'; // 32 bytes
const IV_LENGTH = 12; // 12 bytes para GCM

/**
 * Cifrado simétrico AES-256-GCM para datos sensibles en reposo (documentos, balances, notas privadas)
 */
export function encryptField(plainText: string): string {
  if (!plainText) return '';
  const key = crypto.createHash('sha256').update(ENCRYPTION_KEY).digest();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  
  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Descifrado simétrico AES-256-GCM
 */
export function decryptField(cipherText: string): string {
  if (!cipherText || !cipherText.includes(':')) return cipherText;
  try {
    const [ivHex, authTagHex, encryptedData] = cipherText.split(':');
    const key = crypto.createHash('sha256').update(ENCRYPTION_KEY).digest();
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    console.error('Error descifrando campo sensible:', error);
    return '[Dato Protegido]';
  }
}

/**
 * Hash SHA-256 para integridad de contratos firmados (Ley 527 de 1999)
 */
export function calculateDocumentHash(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Hash seguro de contraseñas con sal usando crypto nativo scrypt / pbkdf2
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verificación de contraseña segura
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, originalHash] = storedHash.split(':');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(originalHash, 'hex'));
}
