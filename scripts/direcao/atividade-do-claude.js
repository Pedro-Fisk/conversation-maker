#!/usr/bin/env node
/* ═══ ATIVIDADE FEITA PELO CLAUDE, SEM A CHAVE DA API (Pedro, 05/12/2026) ═══════════════════════════════════════════
   A direção cria atividades de conversação com o Claude pela assinatura (skill conversation-maker-direcao). Para o
   arquivo sair IGUAL ao que o Conversation Maker gera, este script usa o próprio lesson-generation.js:

     prompt  monta o MESMO pedido que o api/generate-lesson mandaria à IA (sistema + usuário) e grava em <pasta>/prompt.md.
             O fetch é trocado por um que só anota o pedido: nada sai para a Anthropic.
     montar  lê a resposta escrita pelo Claude (<pasta>/resposta.json) e passa pela MESMA limpeza do servidor
             (generateFullLesson com o fetch devolvendo a resposta), mais o carimbo do app.js (stampLesson).
             O sorteio das lições de gramática usa a semente gravada no prompt: os dois passos sorteiam igual.
     pacote  junta uma ou mais pastas num arquivo só ({ cmClaude: 1, lessons: [...] }), que o Conversation Maker
             abre no botão "📂 Abrir atividade feita pelo Claude" (novo.html, só direção). De lá: ver, editar, salvar.

   MÍDIA (05/12/2026, atividades de trailer): um <pasta>/midia.json opcional entra no montar:
     { "posteres": { "capa": "poster1.jpg", "objetivos": "...", "introducao": "...", "video": "...", "avaliacao": "...",
                     "jogo": "...", "fechamento": "..." },          (caminhos relativos à pasta; qualquer chave pode faltar)
       "creditos": "Universal Pictures (pôsteres oficiais)",
       "video": { "youtube": "<id>", "drive": "<id do arquivo>", "nome": "Wicked: For Good · Official Trailer" },
       "videos": [{ ...como "video", "parte": N }, ...] }   (dois vídeos ou mais: cada um no próprio slide)
     Cada imagem é reduzida (sips do macOS, 960 px no lado maior, JPEG) e guardada UMA vez (lesson.imagens; o pôster aponta "#p1") e vai DENTRO da atividade em base64: o PDF de
     backup e a foto dos celulares não dependem de link de fora. O .cmjson tem teto de 2 MB no backend (CmPortal.js),
     e as vozes ainda entram no "Salvar no portal": o montar avisa acima de 1,4 MB.

   CONTEÚDO EXTRA DA DIREÇÃO (05/12/2026), também no midia.json (o desenhista do Hub desenha; o CM só carrega):
     "introSlides": [ { "texto": "...", "poster": "p2.jpg" }, ... ]          → introdução em vários slides
     "personagens": [ { "titulo": "The Heroes", "cor": "#hex?", "lista": [ { "nome": "Thor", "ator": "Chris Hemsworth",
                       "img": "rostos/thor.jpg" } ] } ]                       → rostos redondos, até 12 por slide
     "conversaPartes": [ { "titulo": "Are you a Marvel fan?", "perguntas": [ { "question", "modelAnswers", "starters"? } ],
                          "enquete": { "pergunta", "opcoes": [ { "texto", "icone"?, "img"? } ] },
                          "dinamica": { "titulo", "passos": [...], "minutos" } } ]
     Com conversaPartes, lesson.conversation vira a lista corrida das perguntas (o CM e as vozes enxergam as mesmas).
     "starters" (06/12/2026): 2 ou 3 frases para opinar ("In my opinion, ...", "I'd argue that..."), em etiquetas embaixo
     da pergunta; só Intermediate (umas 3 perguntas) e Advanced (2 ou 3), conforme o OPINION STARTERS do prompt.

   VISUAL ESPECIAL E JOGO DE FIGURAS (05/12/2026, o Camping do NR; quem desenha é o fisk-hub/assets/tema-slides.js):
     "design": { "moldura": "madeira" }      → entra no lesson.design (a limpeza do servidor só conhece paleta/fontes/ícones)
     "selo": "img/logo.png"                  → logo no canto inferior direito de todos os slides (PNG fica PNG: transparência)
     "jogoImagens": [ "tent", "img/garrafa.png", ... ]   → item.imagem do languageGame, na mesma ordem: nome de ícone
                                               Fluent do Hub ou arquivo da pasta ("veja a figura e diga o nome")
     "rotulos": { "coverLevel": "Avanzado", "ageLabel": "Jóvenes" }   → rótulos da capa (atividade de espanhol)

   O CHAVEAMENTO (05/12/2026, a Páscoa de 2027: um torneio, doce contra doce, até sobrar um campeão):
     "chaveamento": { "titulo": "Sweet Showdown", "pergunta": "Which one wins? Why?", "parte": 2,
                      "itens": [ { "nome": "Brigadeiro", "img": "img/brigadeiro.jpg" }, ... ] }   (8 ou 4 itens)
     → um slide com a chave (quartas, semis, final); o professor toca no vencedor de cada duelo. "parte": N põe o slide
       depois da parte N da conversa; sem ela, antes do jogo. "img" é arquivo da pasta (vai embutido) ou "icone" Fluent.

   Uso:
     node scripts/direcao/atividade-do-claude.js prompt <pasta> --tema "..." --nivel basic --idade adults
          [--lingua english|spanish] [--visual "..."] [--jogo 6] [--tipos mc|aleatorio|fill_gap,true_false]
          [--sem-jogo] [--dinamica "..."] [--referencia <pasta de outra aula do lote>]
     node scripts/direcao/atividade-do-claude.js montar <pasta>
     node scripts/direcao/atividade-do-claude.js pacote <saida.json> <pasta> [<pasta>...]

   Níveis: real_beginners, teens, basic, intermediate, advanced; spanish_basic, spanish_intermediate, spanish_advanced.
   Idades: preteens (Pré-adolescentes), teens (Jovens), adults (Adultos). */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const os = require("os");
const gen = require("../../lesson-generation.js");

function args(lista) {
  const o = { _: [] };
  for (let i = 0; i < lista.length; i++) {
    const a = lista[i];
    if (a.startsWith("--")) {
      const k = a.slice(2), v = lista[i + 1];
      if (v === undefined || v.startsWith("--")) o[k] = true; else { o[k] = v; i++; }
    } else o._.push(a);
  }
  return o;
}

/* Math.random com semente (mulberry32): o sorteio das fontes de gramática do prompt se repete igual no montar */
function comSemente(semente, fn) {
  const orig = Math.random;
  let t = semente >>> 0;
  Math.random = () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  return Promise.resolve().then(fn).finally(() => { Math.random = orig; });
}

/* o fetch de mentira: no prompt anota o pedido e para; no montar devolve a resposta do Claude como a API devolveria */
function trocarFetch(fn) {
  const orig = global.fetch;
  global.fetch = fn;
  return () => { global.fetch = orig; };
}

function tipos(v) {
  if (!v || v === true || v === "mc") return undefined;
  if (v === "aleatorio") return "aleatorio";
  return String(v).split(",").map((x) => x.trim()).filter(Boolean);
}

function parametros(p) {
  const lingua = p.lingua === "spanish" ? "spanish" : "english";
  const niveis = lingua === "spanish" ? gen.SPANISH_LEVELS : gen.ENGLISH_LEVELS;
  if (!niveis.includes(p.nivel)) throw new Error("nível inválido: " + p.nivel + " (use " + niveis.join(", ") + ")");
  if (!gen.AGE_GUIDANCE[p.idade]) throw new Error("idade inválida: " + p.idade + " (use preteens, teens ou adults)");
  if (!p.tema) throw new Error("falta --tema");
  return {
    language: lingua, topic: String(p.tema), level: p.nivel, ageGroup: p.idade, useWebSearch: false,
    transcript: null, extraActivity: p.dinamica ? String(p.dinamica) : null, referenceLesson: null, previousLesson: null, feedback: null,
    sourceActivity: null, modelo: "tema", visual: p.visual ? String(p.visual) : null, design: null,
    nJogo: p.jogo ? parseInt(p.jogo, 10) : undefined, jogoTipos: tipos(p.tipos),
  };
}

async function prompt(pasta, p) {
  const par = parametros(p);
  if (p.referencia) {
    /* lote: as demais aulas seguem a estrutura da primeira, como o "Gerar as demais" do CM */
    const ref = JSON.parse(fs.readFileSync(path.join(p.referencia, "atividade.json"), "utf8")).lessons[0];
    par.referenceLesson = ref;
  }
  const semente = Math.floor(Math.random() * 2 ** 31);
  let pedido = null;
  const volta = trocarFetch(async (url, init) => { pedido = JSON.parse(init.body); throw new Error("__so_o_pedido__"); });
  try {
    await comSemente(semente, () => gen.generateFullLesson(par));
  } catch (e) {
    if (!/__so_o_pedido__/.test(e.message)) throw e;
  } finally { volta(); }
  if (!pedido) throw new Error("o lesson-generation.js não montou o pedido");
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, "pedido.json"), JSON.stringify({ semente, par, semJogo: !!p["sem-jogo"] }, null, 2));
  const texto = "# SISTEMA\n\n" + pedido.system + "\n\n# PEDIDO\n\n" + pedido.messages.map((m) => m.content).join("\n\n") +
    (p["sem-jogo"] ? "\n\n(Direção: SEM JOGO nesta aula. Mande \"languageGame\": [] e não gaste tempo com ele.)" : "") + "\n";
  fs.writeFileSync(path.join(pasta, "prompt.md"), texto);
  console.log("prompt em " + path.join(pasta, "prompt.md") + " (" + texto.length + " caracteres). Escreva a resposta JSON em " + path.join(pasta, "resposta.json"));
}

async function montar(pasta) {
  const { semente, par, semJogo } = JSON.parse(fs.readFileSync(path.join(pasta, "pedido.json"), "utf8"));
  const resposta = fs.readFileSync(path.join(pasta, "resposta.json"), "utf8");
  JSON.parse(resposta.slice(resposta.indexOf("{"), resposta.lastIndexOf("}") + 1));   /* erro de JSON aparece aqui, claro */
  const volta = trocarFetch(async () => ({ ok: true, json: async () => ({ model: "claude (assinatura)", stop_reason: "end_turn", content: [{ type: "text", text: resposta }] }) }));
  let lesson;
  try { lesson = await comSemente(semente, () => gen.generateFullLesson(par)); } finally { volta(); }
  /* o carimbo do app.js (stampLesson) */
  lesson._genTopic = par.topic;
  lesson._genAgeGroup = lesson.ageKey || par.ageGroup;
  lesson._genUseWebSearch = false;
  lesson._videoId = null;
  if (semJogo) { lesson.semJogo = true; lesson.languageGame = []; }
  lesson._feitaPeloClaude = new Date().toISOString();
  midia(pasta, lesson);
  const avisos = conferir(lesson, par, semJogo);
  const tam = JSON.stringify({ cmClaude: 1, lessons: [lesson] }).length;
  if (tam > 1.4 * 1024 * 1024) avisos.push("a atividade tem " + (tam / 1048576).toFixed(2) + " MB; com as vozes pode passar dos 2 MB do portal. Use menos pôsteres.");
  fs.writeFileSync(path.join(pasta, "atividade.json"), JSON.stringify({ cmClaude: 1, lessons: [lesson] }, null, 2));
  console.log("atividade em " + path.join(pasta, "atividade.json") + ": " + lesson.coverTitle + " · " + lesson.coverLevel + " · " + lesson.ageLabel);
  avisos.forEach((a) => console.log("⚠️  " + a));
}

/* pôsteres e trailer do <pasta>/midia.json (ver o cabeçalho) */
const CHAVES_POSTER = ["capa", "objetivos", "introducao", "video", "avaliacao", "jogo", "fechamento"];
function midia(pasta, lesson) {
  const arq = path.join(pasta, "midia.json");
  if (!fs.existsSync(arq)) return;
  const m = JSON.parse(fs.readFileSync(arq, "utf8"));
  const cache = {};
  /* cada imagem entra UMA vez em lesson.imagens, reduzida; quem usa aponta "#pN" */
  const embute = (rel, lado, qual) => {
    qual = qual || (lado <= 400 ? 62 : 55);
    const orig = path.resolve(pasta, rel);
    const png = /\.png$/i.test(rel);   /* logo e figura recortada: PNG continua PNG, senão o fundo transparente fica preto */
    if (!fs.existsSync(orig)) throw new Error("midia.json: não achei " + orig);
    const chave = orig + "|" + lado + "|" + qual;
    if (!cache[chave]) {
      lesson.imagens = lesson.imagens || {};
      const tmp = path.join(os.tmpdir(), "cm-img-" + process.pid + "-" + Object.keys(cache).length + (png ? ".png" : ".jpg"));
      execFileSync("sips", png ? ["-s", "format", "png", "-Z", String(lado), orig, "--out", tmp] : ["-s", "format", "jpeg", "-s", "formatOptions", String(qual), "-Z", String(lado), orig, "--out", tmp], { stdio: "ignore" });
      const id = "p" + (Object.keys(lesson.imagens).length + 1);
      lesson.imagens[id] = "data:image/" + (png ? "png" : "jpeg") + ";base64," + fs.readFileSync(tmp).toString("base64");
      fs.unlinkSync(tmp);
      cache[chave] = "#" + id;
    }
    return cache[chave];
  };
  if (Array.isArray(m.introSlides)) lesson.introSlides = m.introSlides.map((x) => (typeof x === "string" ? { texto: x } : { texto: String(x.texto || ""), poster: x.poster ? embute(x.poster, 900) : undefined }));
  if (Array.isArray(m.personagens)) lesson.personagens = m.personagens.map((g) => ({ titulo: g.titulo, cor: g.cor, lista: (g.lista || []).map((c) => ({ nome: c.nome, ator: c.ator, img: c.img ? embute(c.img, 260) : undefined })) }));
  if (Array.isArray(m.conversaPartes)) {
    lesson.conversaPartes = m.conversaPartes.map((pt) => ({
      titulo: pt.titulo, perguntas: pt.perguntas || [], dinamica: pt.dinamica,
      enquete: pt.enquete ? { pergunta: pt.enquete.pergunta, opcoes: (pt.enquete.opcoes || []).map((o) => ({ texto: o.texto, icone: o.icone, img: o.img ? embute(o.img, 260) : undefined })) } : undefined,
    }));
    lesson.conversation = lesson.conversaPartes.flatMap((pt) => pt.perguntas);
  }
  if (m.chaveamento) {
    const ch = m.chaveamento, its = (ch.itens || []).filter((x) => x && x.nome);
    if (its.length !== 8 && its.length !== 4) throw new Error("midia.json: o chaveamento precisa de 8 ou 4 itens (tem " + its.length + ")");
    lesson.chaveamento = { titulo: ch.titulo ? String(ch.titulo) : undefined, pergunta: ch.pergunta ? String(ch.pergunta) : undefined,
      parte: +ch.parte > 0 ? +ch.parte : undefined,
      itens: its.map((x) => ({ nome: String(x.nome).slice(0, 40), img: x.img ? embute(x.img, 420, 60) : undefined, icone: x.icone ? String(x.icone) : undefined })) };
  }
  if (m.posteres) {
    lesson.posteres = {};
    Object.keys(m.posteres).forEach((k) => {
      if (!CHAVES_POSTER.includes(k)) throw new Error("midia.json: chave de pôster desconhecida \"" + k + "\" (use " + CHAVES_POSTER.join(", ") + ")");
      lesson.posteres[k] = embute(m.posteres[k], 900);
    });
  }
  if (m.design && typeof m.design === "object") {
    const DESIGN_EXTRA = { moldura: ["madeira"] };
    lesson.design = lesson.design || {};
    Object.keys(m.design).forEach((k) => {
      if (!DESIGN_EXTRA[k] || !DESIGN_EXTRA[k].includes(m.design[k])) throw new Error("midia.json: design." + k + " = " + JSON.stringify(m.design[k]) + " não existe (use " + JSON.stringify(DESIGN_EXTRA) + ")");
      lesson.design[k] = m.design[k];
    });
  }
  if (m.selo) lesson.selo = embute(m.selo, 360);
  if (Array.isArray(m.jogoImagens)) {
    const jogo = lesson.languageGame || [];
    if (m.jogoImagens.length !== jogo.length) throw new Error("midia.json: jogoImagens tem " + m.jogoImagens.length + " figuras e o jogo tem " + jogo.length + " itens");
    m.jogoImagens.forEach((f, i) => {
      if (!f) return;
      f = String(f);
      if (/\.(png|jpe?g|webp)$/i.test(f)) jogo[i].imagem = embute(f, 520);
      else if (/^[a-z0-9-]{2,60}$/.test(f)) jogo[i].imagem = f;
      else throw new Error("midia.json: jogoImagens[" + i + "] = \"" + f + "\" não é ícone Fluent nem arquivo");
    });
  }
  /* "rotulos": { "coverLevel": "Avanzado", "ageLabel": "Jóvenes" } troca os rótulos da capa (o CM só sabe os de português) */
  if (m.rotulos) ["coverLevel", "ageLabel"].forEach((k) => { if (m.rotulos[k]) lesson[k] = String(m.rotulos[k]).slice(0, 40); });
  if (m.creditos) lesson.creditos = String(m.creditos).slice(0, 400);
  /* DOIS VÍDEOS (Pedro, 05/12/2026): "videos": [{ youtube, drive, nome, titulo, parte }] vira lesson.videos (o desenhista
     do Hub usa a lista no lugar de lesson.video); cada um no próprio slide, na própria parte. */
  const limpaVideo = (v) => (v && (v.youtube || v.drive)) ? {
    youtube: String(v.youtube || "").replace(/^.*(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11}).*$/, "$1"),
    drive: String(v.drive || "").replace(/^.*\/d\/([\w-]+).*$/, "$1"),
    nome: String(v.nome || ""), titulo: v.titulo ? String(v.titulo) : undefined,
    /* "parte": N põe o vídeo dentro da parte N da conversa (desenhista do Hub, 05/12/2026), não depois da introdução */
    parte: +v.parte > 0 ? +v.parte : undefined } : null;
  if (limpaVideo(m.video)) lesson.video = limpaVideo(m.video);
  if (Array.isArray(m.videos)) { const vs = m.videos.map(limpaVideo).filter(Boolean); if (vs.length) lesson.videos = vs; }
  /* ADAPTABILIDADE (Pedro, 05/12/2026: "pode ter atividades que eu não quero que tenha jogo, ou que não tenha trailer"):
     "omitir": ["objetivos", "vocabulario", "revisao", "introducao", "jogo", "avaliacao"] tira o bloco da atividade (o
     desenhista pula bloco vazio). Trailer, rostos, partes, enquete e dinâmica já são opcionais: é só não escrever. */
  const OMITIR = { objetivos: "objectives", vocabulario: "vocabulary", introducao: "introText", jogo: "languageGame", avaliacao: "evaluation", revisao: "semRevisao" };
  (m.omitir || []).forEach((k) => {
    const c = OMITIR[k];
    if (!c) throw new Error("midia.json: \"omitir\" não conhece \"" + k + "\" (use " + Object.keys(OMITIR).join(", ") + ")");
    if (c === "semRevisao") lesson.semRevisao = true;
    else if (c === "introText") { lesson.introText = ""; delete lesson.introSlides; }
    else lesson[c] = [];
    if (c === "languageGame") { lesson.nJogo = 0; lesson.jogoTipos = []; }
  });
}

/* o que a limpeza do servidor conserta calada (completa repetindo o último, joga fora jogo torto) vira aviso aqui */
function conferir(l, par, semJogo) {
  const av = [];
  const vazio = (x) => !x || (typeof x === "object" && !Object.keys(x).length);
  const rep = (arr) => arr.some((x, i) => i && JSON.stringify(x) === JSON.stringify(arr[i - 1]));
  ["objectives", "vocabulary", "conversation", "evaluation"].forEach((k) => {
    if ((l[k] || []).some(vazio) || rep(l[k] || [])) av.push(k + ": faltaram itens e a limpeza repetiu o último. Escreva a quantidade pedida.");
  });
  if (!semJogo && (l.languageGame || []).length < (l.nJogo || 0)) av.push("languageGame: " + (l.languageGame || []).length + " de " + l.nJogo + " itens sobreviveram (jogo torto é descartado).");
  if (!l.coverEmoji) av.push("coverEmoji vazio (tem de ser um emoji só).");
  if (!l.design || l.design.heroi === "speech-balloon") av.push("design: confira o \"heroi\" (caiu no padrão).");
  return av;
}

function pacote(saida, pastas) {
  const lessons = pastas.map((p) => JSON.parse(fs.readFileSync(path.join(p, "atividade.json"), "utf8")).lessons[0]);
  fs.writeFileSync(saida, JSON.stringify({ cmClaude: 1, lessons }, null, 2));
  console.log("pacote em " + saida + ": " + lessons.map((l) => l.coverLevel + " · " + l.ageLabel).join(" | "));
}

(async () => {
  const [cmd, ...resto] = process.argv.slice(2);
  const a = args(resto);
  if (cmd === "prompt") await prompt(a._[0], a);
  else if (cmd === "montar") await montar(a._[0]);
  else if (cmd === "pacote") pacote(a._[0], a._.slice(1));
  else { console.log(fs.readFileSync(__filename, "utf8").split("*/")[0]); process.exit(1); }
})().catch((e) => { console.error("✗ " + (e.message || e)); process.exit(1); });
