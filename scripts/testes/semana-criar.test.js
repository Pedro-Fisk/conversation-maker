/* A SEMANA DO "FAÇA VOCÊ MESMO" (05/12/2026): o novo.html aberto pelo Hub › Conversação dentro de um iframe.
 * Sem rede de verdade para o que conta: o CM é servido desta pasta (no endereço real, para a origem bater), o backend
 * do Hub (script.google.com) e as rotas /api/* são dublês. NADA chama a IA nem o generate de verdade.
 * Confere:
 *   1. um professor (não direção) com ?semana= fica na cara nova; sem ?semana= volta para a página de sempre
 *   2. a faixa da semana aparece, o botão do Claude some, a turma do Hub chega marcada na tabela, modelo = tema
 *   3. gerar manda `semana` ao /api/generate-lesson e não abre a confirmação de crédito
 *   4. "Salvar no portal" manda `semana` ao cmPublicar e avisa o Hub (postMessage) com o id salvo
 * Precisa de um Chromium (Chrome ou Edge do Mac, ou CHROME=) e do puppeteer-core (PUPPETEER=, ou o de
 * Projects/auditoria-engajamento/scripts, o mesmo do scripts/direcao/previa.js).
 *   node scripts/testes/semana-criar.test.js */
const fs = require("fs");
const path = require("path");
const RAIZ = path.resolve(__dirname, "../..");
const PUP = process.env.PUPPETEER || path.resolve(RAIZ, "../auditoria-engajamento/scripts/node_modules/puppeteer-core");
const NAV = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"].find((x) => fs.existsSync(x));
const CM = "https://conversation-maker.vercel.app";
const HUB = "https://pedro-fisk.github.io";
const SEMANA = "semana3abrilx2027";
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };

let ok = 0, falhas = 0;
const t = (n, c, x) => { if (c) { ok++; console.log("  ok  " + n); } else { falhas++; console.log("  ✗  " + n + (x ? " → " + x : "")); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const puppeteer = require(PUP);
  const nav = await puppeteer.launch({ executablePath: NAV, headless: "new" });
  const pedidos = { gerar: [], publicar: [], hub: [], previa: 0 };
  try {
    const pg = await nav.newPage();
    pg.on("dialog", (d) => d.type() === "beforeunload" ? d.accept() : d.dismiss());
    await pg.setRequestInterception(true);
    pg.on("request", (q) => {
      const u = q.url(), metodo = q.method();
      /* o backend do Hub: profCheck diz "professor, não direção" */
      if (u.startsWith("https://script.google.com/")) {
        let b = {}; try { b = JSON.parse(q.postData() || "{}"); } catch (e) {}
        pedidos.hub.push(b.action);
        const r = b.action === "profCheck" ? { ok: true, prof: { name: "NICOLE", fullName: "Nicole Teste" }, direcao: false }
          : b.action === "cmCreditos" ? { ok: true, creditos: 0 }
          : b.action === "cmPublicar" ? (pedidos.publicar.push(b), { ok: true, id: "cmjsonnovo123", nome: "Emails - Basic - Adultos" })
          : { ok: true };
        return q.respond({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(r) });
      }
      if (u.startsWith(CM + "/api/")) {
        if (metodo === "OPTIONS") return q.respond({ status: 204 });
        let b = {}; try { b = JSON.parse(q.postData() || "{}"); } catch (e) {}
        if (u.includes("/api/generate-lesson")) { pedidos.gerar.push(b); return q.respond({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "dublê: não gera" }) }); }
        if (u.includes("/api/design-preview")) { pedidos.previa++; return q.respond({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "dublê" }) }); }
        if (u.includes("/api/vozes")) return q.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, voz: "dublê", a: {}, falharam: [] }) });
        return q.respond({ status: 404, body: "" });
      }
      /* o CM servido desta pasta, no endereço de verdade */
      if (u.startsWith(CM + "/")) {
        let p = decodeURIComponent(new URL(u).pathname); if (p.endsWith("/")) p += "index.html";
        const arq = path.join(RAIZ, p);
        if (!arq.startsWith(RAIZ) || !fs.existsSync(arq)) return q.respond({ status: 404, body: "" });
        return q.respond({ status: 200, contentType: MIME[path.extname(arq)] || "application/octet-stream", body: fs.readFileSync(arq) });
      }
      /* a "Conversação do Hub": uma página que só embute o CM e guarda o que ele avisar */
      if (u === HUB + "/__teste-semana.html") {
        const src = CM + "/novo.html?semana=" + SEMANA + "&lingua=en&nivel=basic&faixa=adults&semnome=Semana%203%20%C2%B7%2017%20a%2023%20de%20abril#proftok=tok-teste";
        return q.respond({ status: 200, contentType: "text/html; charset=utf-8", body: '<!DOCTYPE html><html><body style="margin:0"><iframe id="f" src="' + src + '" style="width:1280px;height:900px;border:0"></iframe>' +
          '<script>window.__msgs=[];addEventListener("message",function(e){window.__msgs.push({origem:e.origin,dados:e.data});});</script></body></html>' });
      }
      if (u === HUB + "/__teste-hub.html") return q.respond({ status: 200, contentType: "text/html; charset=utf-8", body: '<!DOCTYPE html><html><body style="margin:0"><iframe id="f" src="' + CM + '/novo.html?hub=1&lingua=en&nivel=basic&faixa=adults#proftok=tok-teste" style="width:1280px;height:900px;border:0"></iframe>' +
        '<script>window.__msgs=[];addEventListener("message",function(e){window.__msgs.push({origem:e.origin,dados:e.data});});</script></body></html>' });
      if (u === HUB + "/__teste-painel.html") return q.respond({ status: 200, contentType: "text/html; charset=utf-8", body: '<!DOCTYPE html><html><body style="margin:0"><script>window.__msgs=[];addEventListener("message",function(e){window.__msgs.push({origem:e.origin,dados:e.data});});</script>' +
        '<iframe id="f" src="' + CM + '/novo.html?hub=1&painel=1&lingua=en&nivel=basic&faixa=adults#proftok=tok-teste" style="width:1280px;height:3000px;border:0"></iframe></body></html>' });
      return q.continue();
    });
    await pg.setViewport({ width: 1300, height: 920 });

    /* 1b. sem ?semana= um professor continua sendo mandado para a página de sempre */
    await pg.goto(CM + "/novo.html#proftok=tok-teste", { waitUntil: "networkidle2" });
    await espera(1500);
    t("sem ?semana=, professor volta para a página de sempre", !/novo\.html/.test(pg.url()), pg.url());

    /* 1 e 2. pelo Hub, dentro do iframe */
    await pg.goto(HUB + "/__teste-semana.html", { waitUntil: "networkidle2" });
    await espera(2500);
    const fr = pg.frames().find((f) => f.url().startsWith(CM));
    t("o CM abriu dentro do iframe, na cara nova", !!fr && /novo\.html\?semana=/.test(fr.url()), fr && fr.url());
    const tela = await fr.evaluate(() => ({
      faixa: (document.getElementById("semanaFaixa") || {}).textContent || "",
      faixaVisivel: !document.getElementById("semanaFaixa").classList.contains("is-hidden"),
      claude: document.getElementById("abrirClaudeBtn").classList.contains("is-hidden"),
      celula: !!document.querySelector('.matrix-cell.is-active[data-level="basic"][data-age="adults"]'),
      ativas: document.querySelectorAll(".matrix-cell.is-active").length,
      modelo: window.__cmModelo(),
      voltaOculto: getComputedStyle(document.querySelector(".back-link")).display === "none",
      moedaOculta: getComputedStyle(document.getElementById("creditosPill")).display === "none",
      embutido: document.body.classList.contains("embutido"),
    }));
    t("a faixa da semana aparece, com o nome da semana", tela.faixaVisivel && /Semana 3/.test(tela.faixa) && /não gasta crédito/.test(tela.faixa), tela.faixa);
    t("o botão do Claude some para o professor", tela.claude);
    t("a turma do Hub chega marcada: Basic × Adultos, só ela", tela.celula && tela.ativas === 1, JSON.stringify(tela));
    t("o modelo é o Visual do tema (o que vai ao portal)", tela.modelo === "tema", tela.modelo);
    t("dentro do Hub: sem o \"← Hub\" e sem a moeda de crédito", tela.embutido && tela.voltaOculto && tela.moedaOculta, JSON.stringify(tela));

    /* 3. gerar (o dublê responde erro): o pedido leva a semana e nenhum aviso de crédito aparece, mesmo com saldo 0 */
    await fr.evaluate(() => { document.getElementById("topic").value = "Writing a difficult email to a client"; });
    await fr.click("#generateBtn");
    await espera(2000);
    const modal = await fr.evaluate(() => document.getElementById("creditModal").classList.contains("open"));
    const g = pedidos.gerar[0] || {};
    t("gerar manda a semana ao /api/generate-lesson", g.semana === SEMANA, JSON.stringify(g).slice(0, 200));
    t("…com o modelo tema, Basic e Adultos", g.modelo === "tema" && g.levelChoice === "basic" && g.ageGroup === "adults");
    t("…sem pedir confirmação de crédito (saldo 0 não trava)", !modal && pedidos.gerar.length === 1);

    /* 4. salvar no portal: a atividade de exemplo (sem IA) entra no lote, e o 💾 manda a semana e avisa o Hub */
    const aula = fs.readFileSync(path.join(__dirname, "semana-criar-aula.json"), "utf8");
    await fr.evaluate((j) => window.__cmAbrirClaude(j), aula);
    await espera(800);
    const temBotao = await fr.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /Salvar no portal/.test(x.textContent)); if (b) b.click(); return !!b; });
    t("a atividade aberta tem o 💾 Salvar no portal", temBotao);
    for (let i = 0; i < 90 && !pedidos.publicar.length; i++) await espera(1000);
    await espera(1500);
    const pub = pedidos.publicar[0] || {};
    t("cmPublicar leva a semana", pub.semana === SEMANA, Object.keys(pub).join(","));
    const msgs = await pg.evaluate(() => window.__msgs);
    const m = msgs.find((x) => x.dados && x.dados.fiskCm === "salvo");
    t("o Hub recebe o aviso do CM, da origem certa, com o id salvo", !!m && m.origem === CM && m.dados.id === "cmjsonnovo123" && m.dados.semana === SEMANA, JSON.stringify(msgs));
    const rot = await fr.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /Salvo!/.test(x.textContent)); return b ? b.textContent : ""; });
    t("o botão diz que já está na Conversação desta semana", /Conversação desta semana/.test(rot), rot);
    /* 5. a aba Conversation Maker do Hub (?hub=1, 29/12/2026): cara nova para o professor, com crédito e sem semana */
    pedidos.publicar.length = 0;
    await pg.goto(HUB + "/__teste-hub.html", { waitUntil: "networkidle2" });
    await espera(2500);
    const fh = pg.frames().find((f) => f.url().startsWith(CM));
    t("aba do Hub: o professor fica na cara nova", !!fh && /novo\.html\?hub=1/.test(fh.url()), fh && fh.url());
    const th = await fh.evaluate(() => ({ faixa: !document.getElementById("semanaFaixa").classList.contains("is-hidden"), modelo: window.__cmModelo(), moeda: getComputedStyle(document.getElementById("creditosPill")).display !== "none",
      volta: getComputedStyle(document.querySelector(".back-link")).display === "none", celula: !!document.querySelector('.matrix-cell.is-active[data-level="basic"][data-age="adults"]'), claude: document.getElementById("abrirClaudeBtn").classList.contains("is-hidden") }));
    t("aba do Hub: modelo do portal, turma marcada, sem a faixa da semana, com o saldo de créditos", !th.faixa && th.modelo === "tema" && th.moeda && th.volta && th.celula && th.claude, JSON.stringify(th));
    await fh.evaluate(() => { document.getElementById("topic").value = "Free time"; }); await fh.click("#generateBtn"); await espera(1500);
    t("aba do Hub: sem saldo não gera (o crédito vale como sempre)", pedidos.gerar.length === 1, pedidos.gerar.length);
    await fh.evaluate((j) => window.__cmAbrirClaude(j), aula); await espera(800);
    await fh.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /Salvar no portal/.test(x.textContent)); if (b) b.click(); });
    for (let i = 0; i < 90 && !pedidos.publicar.length; i++) await espera(1000);
    await espera(1500);
    t("aba do Hub: salvar vai para Minhas conversações, sem semana", pedidos.publicar.length === 1 && !pedidos.publicar[0].semana, JSON.stringify(Object.keys(pedidos.publicar[0] || {})));
    t("aba do Hub: o Hub recebe o aviso", (await pg.evaluate(() => window.__msgs)).some((x) => x.dados && x.dados.fiskCm === "salvo" && x.dados.id === "cmjsonnovo123"));
    /* 6. a ferramenta DENTRO da aba (&painel=1): altura do conteúdo, avisos no pedaço visível, rolagem e tela cheia pelo Hub */
    await pg.goto(HUB + "/__teste-painel.html", { waitUntil: "networkidle2" });
    await espera(2500);
    const fp = pg.frames().find((f) => f.url().startsWith(CM));
    const msg = (k) => pg.evaluate((k) => window.__msgs.map((x) => x.dados).filter((d) => d && d.fiskCm === k), k);
    const alturas = await msg("altura");
    t("painel: avisa a altura do conteúdo", alturas.length > 0 && alturas[alturas.length - 1].h > 900, JSON.stringify(alturas));
    t("painel: sem o topo e o rodapé, com os créditos", await fp.evaluate(() => { const o = (q) => getComputedStyle(document.querySelector(q)).display === "none"; return o(".hero-acoes") && o("footer") && !o("#creditosCard"); }));
    await pg.evaluate(() => { const w = document.getElementById("f").contentWindow; w.postMessage({ fiskHub: "janela", topo: 700, alto: 500 }, "*"); w.postMessage({ fiskHub: "tema", escuro: true }, "*"); });
    await espera(300);
    const av = await fp.evaluate(() => { const m = document.getElementById("confirmClear"); m.classList.add("open"); const r = m.getBoundingClientRect(); m.classList.remove("open"); return [r.top, r.height, document.body.classList.contains("theme-dark")]; });
    t("painel: o aviso abre no pedaço visível, e o tema é o do Hub", av[0] === 700 && av[1] === 500 && av[2], JSON.stringify(av));
    await fp.evaluate((j) => window.__cmAbrirClaude(j), aula); await espera(800);
    t("painel: pede ao Hub para rolar até o resultado", (await msg("rola")).some((d) => d.y > 900), JSON.stringify(await msg("rola")));
    await fp.evaluate(() => [...document.querySelectorAll("#results button")].find((x) => /Ver (os )?slides/i.test(x.textContent)).click()); await espera(500);
    await fp.evaluate(() => document.querySelector(".pv-fecha").click()); await espera(200);
    t("painel: a prévia dos slides pede e devolve a tela cheia", JSON.stringify((await msg("cheia")).map((d) => d.sim)) === "[true,false]", JSON.stringify(await msg("cheia")));
    t("nenhuma chamada de IA de verdade: só dublês", pedidos.gerar.length === 1);
  } finally { await nav.close(); }
  console.log("\n" + ok + " ok, " + falhas + " falha(s)");
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
