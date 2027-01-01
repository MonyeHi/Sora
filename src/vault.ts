const utf8 = new TextEncoder();
export type Vault = {
  version: 1;
  repo: string;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  cipher: ArrayBuffer;
};
async function derive(pass: string, salt: Vault["salt"]) {
  const material = await crypto.subtle.importKey(
    "raw",
    utf8.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(
  repo: string,
  token: string,
  pass: string,
): Promise<Vault> {
  if (pass.length < 12)
    throw Error("Choose a passphrase of at least 12 characters.");
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: utf8.encode(repo) },
    await derive(pass, salt),
    utf8.encode(token),
  );
  return { version: 1, repo, salt, iv, cipher };
}
export async function unlock(
  repo: string,
  vault: Vault | undefined,
  pass: string,
) {
  if (!vault || vault.repo !== repo || vault.version !== 1)
    throw Error("Enter a token for this repository.");
  try {
    return new TextDecoder().decode(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: vault.iv, additionalData: utf8.encode(repo) },
        await derive(pass, vault.salt),
        vault.cipher,
      ),
    );
  } catch {
    throw Error(
      "Cannot unlock token. Check the passphrase or enter a replacement token.",
    );
  }
}

const backup = "yobina-encrypted-backup-v1";
function base64(bytes: Uint8Array) {
  let value = "";
  for (let i = 0; i < bytes.length; i += 32768)
    value += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(value);
}
export async function protectBackup(json: string, pass: string) {
  const vault = await seal(backup, json, pass);
  return JSON.stringify({
    format: backup,
    salt: base64(vault.salt),
    iv: base64(vault.iv),
    cipher: base64(new Uint8Array(vault.cipher)),
  });
}
export function isProtected(pack: any) {
  return pack?.format === backup;
}
export async function openBackup(pack: any, pass: string) {
  function bytes(s: string) {
    if (typeof s !== "string") throw Error();
    const decoded = atob(s),
      out = new Uint8Array(decoded.length);
    for (let i = 0; i < out.length; i++) out[i] = decoded.charCodeAt(i);
    return out;
  }
  try {
    if (!isProtected(pack)) throw Error();
    const salt = bytes(pack.salt),
      iv = bytes(pack.iv);
    if (salt.length !== 16 || iv.length !== 12) throw Error();
    return JSON.parse(
      await unlock(
        backup,
        {
          repo: backup,
          version: 1,
          salt,
          iv,
          cipher: bytes(pack.cipher).buffer,
        },
        pass,
      ),
    );
  } catch {
    throw Error("Wrong passphrase or damaged backup.");
  }
}
