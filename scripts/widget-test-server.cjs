// Serveur de test local pour le widget Tessera (ne pas committer en prod — outil de test).
// Sert une page avec un bloc data-tessera-mask, lance une capture auto, renvoie le PNG à /shot.
const http = require("http");
const fs = require("fs");
const path = require("path");

const WIDGET = fs.readFileSync(path.join(__dirname, "../public/widget.js"), "utf8");

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
body { font-family: sans-serif; padding: 20px; }
.card { border: 1px solid #ccc; padding: 12px; margin: 10px 0; width: 300px; }
</style></head><body>
<h1>Page de test Tessera</h1>
<div class="card" id="visible">Texte visible — CONTROL-OK</div>
<div class="card" id="secret" data-tessera-mask>
  <strong>Donnée sensible</strong>
  <p>SECRET-EMAIL@example.com</p>
  <p>IBAN FR76 1234 5678 9012</p>
</div>
<script>window.TESSERA_CONFIG = { apiUrl: "http://localhost:8901", projectKey: "test-key", buttonLabel: "Signaler un bug" };</script>
<script>${WIDGET.replace("</script>", "<\\/script>")}</script>
<script>
setTimeout(async () => {
  try {
    window.TesseraWidget.open();
    await new Promise(r => setTimeout(r, 300));
    const root = document.querySelector("#tessera-widget-root");
    const btn = root.shadowRoot.querySelector('[data-act="capture"]');
    btn.click();
    // attend l'aperçu
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 250));
      const img = root.shadowRoot.querySelector(".tw-preview img");
      if (img) {
        const blob = await (await fetch(img.src)).blob();
        const dataUrl = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
        const rect = document.getElementById("secret").getBoundingClientRect();
        await fetch("/shot", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dataUrl, rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height } }) });
        document.title = "CAPTURE_DONE len=" + dataUrl.length;
        return;
      }
    }
    document.title = "CAPTURE_TIMEOUT";
  } catch (e) { document.title = "ERR " + e.message; }
}, 800);
</script>
</body></html>`;

http
  .createServer((req, res) => {
    if (req.method === "POST" && req.url === "/shot") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        fs.writeFileSync("C:/Users/Gamer/Downloads/tessera-shot.json", body);
        res.writeHead(200); res.end("ok");
        console.log("shot reçu:", body.length, "octets");
      });
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(PAGE);
  })
  .listen(8901, () => console.log("test page sur http://localhost:8901"));
