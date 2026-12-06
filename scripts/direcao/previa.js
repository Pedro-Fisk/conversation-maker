#!/usr/bin/env node
/* PRÉVIA DA ATIVIDADE FEITA PELO CLAUDE (05/12/2026): desenha os slides com o MESMO desenhista que o Hub e o
   Conversation Maker usam (fisk-hub/assets/tema-slides.js, publicado no GitHub Pages) e tira uma foto de cada slide
   no último clique, para conferir antes de mandar ao Pedro. TEMA=<arquivo> usa um tema-slides.js local. Também confere se os ícones do visual existem.

   node scripts/direcao/previa.js <pasta>        → <pasta>/previa/NN.png  (lê <pasta>/atividade.json)

   Precisa de um Chromium: usa o Microsoft Edge do Mac (ou CHROME=/caminho) e o puppeteer-core já instalado em
   Projects/auditoria-engajamento/scripts (ou PUPPETEER=/caminho/do/puppeteer-core). */
const fs = require("fs");
const path = require("path");

const HUB = "https://pedro-fisk.github.io/fisk-hub/";
const PUP = process.env.PUPPETEER || path.resolve(__dirname, "../../../auditoria-engajamento/scripts/node_modules/puppeteer-core");
const NAV = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"].find((x) => fs.existsSync(x));

(async () => {
  const pasta = process.argv[2];
  if (!pasta) { console.log("uso: node scripts/direcao/previa.js <pasta>"); process.exit(1); }
  const arq = fs.existsSync(path.join(pasta, "atividade.json")) ? path.join(pasta, "atividade.json") : pasta;
  const lesson = JSON.parse(fs.readFileSync(arq, "utf8")).lessons[0];
  const saida = path.join(path.dirname(arq), "previa");
  fs.rmSync(saida, { recursive: true, force: true }); fs.mkdirSync(saida, { recursive: true });

  /* os ícones: nome que não existe vira buraco no slide */
  const d = lesson.design || {};
  const faltam = [];
  const figuras = (lesson.languageGame || []).map((g) => g.imagem).filter((x) => x && /^[a-z0-9-]+$/.test(x));   /* as figuras do jogo (ícones Fluent) */
  for (const nome of [d.heroi].concat(d.icones || [], figuras).filter(Boolean)) {
    const r = await fetch(HUB + "assets/icones/fluent/" + nome + ".svg", { method: "HEAD" }).catch(() => null);
    if (!r || !r.ok) faltam.push(nome);
  }
  if (faltam.length) console.log("⚠️  ícones que não existem no Hub: " + faltam.join(", "));

  const puppeteer = require(PUP);
  const nav = await puppeteer.launch({ executablePath: NAV, headless: "new", args: ["--hide-scrollbars"] });
  try {
    const pg = await nav.newPage();
    /* TEMA=/caminho/do/fisk-hub/assets/tema-slides.js: testa o desenhista local antes de publicar no Hub */
    if (process.env.TEMA) {
      await pg.setRequestInterception(true);
      pg.on("request", (q) => (q.url().split("?")[0] === HUB + "assets/tema-slides.js" ? q.respond({ status: 200, contentType: "text/javascript", body: fs.readFileSync(process.env.TEMA) }) : q.continue()));
    }
    await pg.setViewport({ width: 1920, height: 1080 });
    await pg.setContent('<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000}#palco{position:fixed;inset:0}</style></head><body><div id="palco"></div><script src="' + HUB + 'assets/tema-slides.js"></script></body></html>', { waitUntil: "networkidle0" });
    const n = await pg.evaluate((l, base) => {
      const dados = Object.assign({}, l, { perfil: l.ageLabel || "" });
      window.__deck = window.FiskTema.montar(dados, l.design || {}, { base: base });
      return window.__deck.slides.length;
    }, lesson, HUB);
    for (let i = 0; i < n; i++) {
      await pg.evaluate((i) => {
        const deck = window.__deck, s = deck.slides[i], palco = document.getElementById("palco");
        palco.innerHTML = ""; palco.appendChild(s.el); window.FiskTema.encaixar(s.el, palco); window.FiskTema.mostrar(deck, i, s.etapas);
      }, i);
      await pg.evaluate(() => document.fonts.ready);
      await new Promise((r) => setTimeout(r, 700));
      await pg.screenshot({ path: path.join(saida, String(i + 1).padStart(2, "0") + ".png") });
    }
    console.log(n + " slides em " + saida);
  } finally { await nav.close(); }
})().catch((e) => { console.error("✗ " + (e.message || e)); process.exit(1); });
