const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const STORAGE_KEY = 'ew_local_wallet_v1';

export function encodeBase58(bytes: Uint8Array): string {
  if (!bytes.length) return '';
  const digits = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) out += '1';
  for (let i = digits.length - 1; i >= 0; i--) out += BASE58_ALPHABET[digits[i]];
  return out;
}

interface StoredLocalWallet {
  address: string;
  jwk: JsonWebKey;
}

export function getSavedLocalWalletAddress(): string | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLocalWallet>;
    return typeof parsed?.address === 'string' && parsed.address.length >= 32 ? parsed.address : null;
  } catch {
    return null;
  }
}

export function clearLocalWallet(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
}

/**
 * Generates or reloads an in-browser Ed25519 Solana keypair for read-only SIWS testing.
 */
export async function getOrCreateLocalWallet(): Promise<{
  address: string;
  publicKey: { toBase58: () => string };
  signMessage: (bytes: Uint8Array) => Promise<Uint8Array>;
}> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('This browser does not support Web Crypto Ed25519 signing.');
  }

  let address = '';
  let privateKey: CryptoKey | null = null;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredLocalWallet>;
      if (parsed?.address && parsed?.jwk) {
        privateKey = await window.crypto.subtle.importKey(
          'jwk',
          parsed.jwk,
          'Ed25519',
          true,
          ['sign'],
        );
        address = parsed.address;
      }
    }
  } catch {
    privateKey = null;
    address = '';
  }

  if (!privateKey || !address) {
    let pair: CryptoKeyPair;
    try {
      pair = (await window.crypto.subtle.generateKey('Ed25519', true, [
        'sign',
        'verify',
      ])) as CryptoKeyPair;
    } catch {
      throw new Error('Local Ed25519 test wallets are unsupported in this browser.');
    }
    const pubBytes = new Uint8Array(await window.crypto.subtle.exportKey('raw', pair.publicKey));
    const jwk = await window.crypto.subtle.exportKey('jwk', pair.privateKey);
    address = encodeBase58(pubBytes);
    privateKey = pair.privateKey;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ address, jwk }));
    } catch {
      // Allow ephemeral session even if localStorage is blocked
    }
  }

  const keyRef = privateKey;
  return {
    address,
    publicKey: { toBase58: () => address },
    async signMessage(bytes: Uint8Array): Promise<Uint8Array> {
      const buf = new Uint8Array(bytes);
      const sig = await window.crypto.subtle.sign('Ed25519', keyRef, buf);
      return new Uint8Array(sig);
    },
  };
}
