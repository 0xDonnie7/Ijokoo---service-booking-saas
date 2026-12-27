import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

const OPTIONS: ScryptOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 32, OPTIONS, (error, key) => (error ? reject(error) : resolve(key))),
  );

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt)).toString("hex")}`;
}

// Used when no account matches, so a wrong email takes as long as a wrong password.
const DUMMY = `${"0".repeat(32)}:${"0".repeat(64)}`;

export async function checkPassword(password: string, stored: string | undefined) {
  const [salt, key] = (stored ?? DUMMY).split(":").map((part) => Buffer.from(part, "hex"));
  const matches = timingSafeEqual(await derive(password, salt), key);
  return matches && stored !== undefined;
}
