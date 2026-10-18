import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export type Sealed = { ciphertext: string; iv: string; tag: string };

function keyFrom(secretB64: string): Buffer {
  const key = Buffer.from(secretB64, "base64");
  if (key.length !== 32) throw new Error("AI_KEY_SECRET must be 32 bytes (base64)");
  return key;
}

/** AES-256-GCM. The tag makes any tampering (or a wrong secret) fail on decrypt. */
export function encryptSecret(plain: string, secretB64: string): Sealed {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(secretB64), iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
}

export function decryptSecret(sealed: Sealed, secretB64: string): string {
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(secretB64), Buffer.from(sealed.iv, "base64"));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(sealed.ciphertext, "base64")), decipher.final()]).toString("utf8");
}
