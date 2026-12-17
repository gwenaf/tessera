import { createHash } from "crypto";
import { verifyPkce, hashToken, hashClientSecret, newClientId, newClientSecret, newAccessToken, newAuthCode } from "../src/lib/oauth";

let ok = true;
const check = (label: string, cond: boolean) => {
  console.log((cond ? "PASS" : "FAIL") + "  " + label);
  if (!cond) ok = false;
};

const verifier = "test-verifier-123-abcdef";
const challenge = createHash("sha256").update(verifier).digest("base64url");
check("PKCE S256 valide", verifyPkce(verifier, challenge));
check("PKCE mauvais verifier refusé", !verifyPkce("wrong", challenge));
check("hashToken 64 hex", /^[0-9a-f]{64}$/.test(hashToken("x")));
check("hashClientSecret 64 hex", /^[0-9a-f]{64}$/.test(hashClientSecret("x")));
check("clientId préfixe tessera_", newClientId().startsWith("tessera_"));
check("clientSecret base64url", /^[A-Za-z0-9_-]+$/.test(newClientSecret()));
check("accessToken base64url", /^[A-Za-z0-9_-]+$/.test(newAccessToken()));
check("authCode base64url", /^[A-Za-z0-9_-]+$/.test(newAuthCode()));

process.exit(ok ? 0 : 1);
