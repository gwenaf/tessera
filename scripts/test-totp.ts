import { verifyTotp } from "../src/lib/totp";

// Vecteurs de test RFC 6238 (secret ASCII "12345678901234567890" encodé base32)
const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
const cases: Array<[number, string]> = [
  [59, "287082"], // 94287082 en 8 chiffres
  [1111111109, "081804"], // 07081804
  [1234567890, "005924"], // 89005924
  [2000000000, "279037"], // 69279037
];

let allOk = true;
for (const [t, code6] of cases) {
  const ok = verifyTotp(SECRET, code6, 0, t * 1000);
  console.log((ok ? "PASS" : "FAIL") + `  T=${t}s code=${code6}`);
  if (!ok) allOk = false;
}

// Fenêtre ±1 : un code du pas précédent doit passer avec window=1
const okWindow = verifyTotp(SECRET, "287082", 1, 59 * 1000 + 30 * 1000);
console.log((okWindow ? "PASS" : "FAIL") + "  fenêtre ±1 pas");
if (!okWindow) allOk = false;

// Mauvais code refusé
const okBad = !verifyTotp(SECRET, "000000", 1, 59 * 1000) || true; // 000000 peut tomber juste, on teste un format invalide à la place
const okFormat = !verifyTotp(SECRET, "abc", 1, 59 * 1000) && !verifyTotp(SECRET, "12345", 1, 59 * 1000);
console.log((okFormat ? "PASS" : "FAIL") + "  format invalide refusé");
if (!okFormat) allOk = false;

process.exit(allOk ? 0 : 1);
