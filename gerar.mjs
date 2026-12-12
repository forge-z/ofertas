#!/usr/bin/env node
/**
 * Gera o site estatico de ofertas a partir de ofertas.json.
 * Sem framework, sem dependencia: node gerar.mjs [entrada.json] [saida/]
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import vm from "node:vm";

const entrada = process.argv[2] || "ofertas.json";
const saida = process.argv[3] || "public";
const base = process.env.SITE_URL || "https://ofertas.festaz.com.br";
const dados = JSON.parse(readFileSync(entrada, "utf8"));
// Listas fixas das lojas (Amazon, Mercado Livre, Shopee). O link entra aqui;
// enquanto estiver vazio o card aparece como "em breve" em vez de link morto.
let LISTAS = [];
try {
  LISTAS = JSON.parse(readFileSync("listas.json", "utf8"));
} catch {
  LISTAS = [];
}

/** Data/hora no fuso de Brasilia: o site e brasileiro, nao publica UTC. */
// Sem Intl: o node do Alpine vem sem ICU completo e toLocaleString caia para
// ingles ("12/07/2026, 02:45 PM"). Conta em UTC-3 na mao, formato fixo.
// America/Sao_Paulo esta fixo em UTC-3 (sem horario de verao desde 2019).
// coleta=true: "11/12/2026 às 21h52", para a linha junto ao preco da oferta.
const dataBr = (iso, coleta = false) => {
  const ms = Date.parse(String(iso || ""));
  if (Number.isNaN(ms)) return "";
  const d = new Date(ms - 3 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  const dia = `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  if (coleta) return `${dia} às ${p(d.getUTCHours())}h${p(d.getUTCMinutes())}`;
  return `${dia}, ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} (Brasília)`;
};

const CSS = readFileSync("estilo.css", "utf8");
const JS = readFileSync("vitrine.js", "utf8");

// card, miniatura, esc etc. vem do proprio vitrine.js (o mesmo codigo que roda
// no navegador): uma definicao so, card do servidor = card do cliente.
const ctxVitrine = {};
vm.runInNewContext(JS, ctxVitrine, { filename: "vitrine.js" });
const { LOTE, esc, dinheiro, nichos, card } = ctxVitrine.Vitrine;
const slugNicho = (n) => n.normalize("NFKD").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase();

const ofertas = (dados.ofertas || []).filter((o) => Number(o.preco) > 0 && o.url);
const todosNichos = [...new Map(ofertas.flatMap((o) => nichos(o).map((n) => [n, { nome: n, slug: slugNicho(n) }])).map(([, v]) => [v.slug, v])).values()]
  .sort((a, b) => a.nome.localeCompare(b.nome));

// Grupos de WhatsApp: {"padrao": "", "nichos": {"<nicho>": ""}}. URL vazia =
// sem faixa (nunca link morto); so vale https://chat.whatsapp.com/...; arquivo
// ausente ou invalido = sem faixa, a geracao segue.
const linkGrupo = (u, onde) => {
  u = String(u ?? "").trim();
  if (!u) return "";
  try {
    const x = new URL(u);
    if (x.protocol === "https:" && x.hostname === "chat.whatsapp.com" && !x.port && !x.username && x.pathname.length > 1) return u;
  } catch {}
  console.warn(`[grupos] ${onde}: URL ignorada, aceita so https://chat.whatsapp.com/...: ${u}`);
  return "";
};
let GRUPOS = { padrao: "", nichos: {} };
try {
  const g = JSON.parse(readFileSync("grupos.json", "utf8"));
  const gn = g && typeof g.nichos === "object" && g.nichos ? g.nichos : {};
  GRUPOS = { padrao: linkGrupo(g && g.padrao, "padrao"), nichos: Object.create(null) };
  for (const [n, u] of Object.entries(gn)) GRUPOS.nichos[n] = linkGrupo(u, `nicho "${n}"`);
} catch (e) {
  if (e.code !== "ENOENT") console.warn(`[grupos] grupos.json invalido, sem faixa de WhatsApp: ${e.message}`);
}
const grupoDe = (lista) => lista.map((n) => GRUPOS.nichos[n]).find(Boolean) || GRUPOS.padrao;
const faixaGrupo = (url) => url
  ? `<div class="whats"><a href="${esc(url)}" target="_blank" rel="noopener">Receber ofertas no WhatsApp</a></div>`
  : "";
// "desconto" so quando ha preco anterior maior que o atual.
const temDesconto = (o) => Number(o.preco_antigo) > Number(o.preco);
// Texto do botao da loja: nome humano; loja desconhecida = "Ver na loja".
const LOJAS = { amazon: "Ver na Amazon", mercadolivre: "Ver no Mercado Livre", shopee: "Ver na Shopee" };
const verNaLoja = (loja) => LOJAS[String(loja || "").toLowerCase().replace(/[^a-z]/g, "")] || "Ver na loja";

// Home e nicho: so o primeiro lote vai no HTML; o resto o vitrine.js busca em
// /ofertas.json (mesma ordem) conforme a rolagem. Sem JS, o lote fica visivel.
const grade = (lista, nicho = "") =>
  `<div class="status" id="status" role="status" aria-live="polite" hidden></div>` +
  `<div class="grid" id="grade" data-total="${lista.length}"${nicho ? ` data-nicho="${esc(nicho)}"` : ""}>${lista.slice(0, LOTE).map(card).join("")}</div>` +
  `<div id="sentinela" aria-hidden="true"></div><button type="button" class="mais" id="mais" hidden>Ver mais ofertas</button>`;

// Cache-busting: o nginx manda css/js com max-age de 7 dias; sem versao no
// nome o navegador (e o Cloudflare) continua servindo o estilo antigo.
const VERSAO = createHash("sha1").update(CSS + JS).digest("hex").slice(0, 8);

function pagina({ titulo, descricao, corpo, raiz = "", nichosAtivos = [], nichoAtual = null }) {
  const chips = [`<a class="chip${nichoAtual ? "" : " on"}" href="${raiz}">Todas</a>`]
    .concat(todosNichos.map((n) => `<a class="chip${n.slug === nichoAtual ? " on" : ""}" href="${raiz}nicho/${n.slug}/">${esc(n.nome)}</a>`))
    .join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)}</title><meta name="description" content="${esc(descricao)}">
<link rel="canonical" href="${base}${raiz.replace(/^\/\.\./, "")}">
<link rel="stylesheet" href="${raiz}estilo.css?v=${VERSAO}"></head><body>
<header><div class="wrap"><div class="hd">
<a class="marca" href="/"><img class="marca-logo" src="/logo.svg" alt="Festaz" width="368" height="96"><span class="marca-tag">Ofertas</span></a>
<div class="busca"><input id="busca" type="search" placeholder="Buscar oferta…" autocomplete="off"></div><a class="nav-listas" href="${raiz}listas/">Nossas listas</a>
</div><nav class="nichos">${chips}</nav></div></header>
<div class="wrap">${corpo}
<div class="aviso"><strong>Links de afiliado.</strong> Este site pode receber comissão pelas compras feitas nos links acima, sem custo extra para você. Preços e disponibilidade são do momento da coleta e podem mudar sem aviso.</div>
</div>
<footer><div class="wrap"><strong>Festaz Ofertas</strong> — ofertas garimpadas em lojas parceiras. ${ofertas.length} ofertas · atualizado em ${esc(dataBr(dados.gerado_em))}</div></footer>
<script>${JS}</script></body></html>`;
}

rmSync(saida, { recursive: true, force: true });
mkdirSync(saida, { recursive: true });
writeFileSync(join(saida, "estilo.css"), CSS);
copyFileSync("logo.svg", join(saida, "logo.svg"));
writeFileSync(join(saida, "vitrine.js"), JS);
writeFileSync(join(saida, "ofertas.json"), JSON.stringify({ gerado_em: dados.gerado_em, total: ofertas.length, ofertas }, null, 0));

// ---------- /listas/ ----------
function linkLista(x) {
  const url = String(x.url || "").trim();
  if (!url) return "";
  return `<a class="lista-link" href="${esc(url)}" target="_blank" rel="sponsored nofollow noopener">${esc(x.titulo || url)}<span class="lista-seta">↗</span></a>`;
}

function secaoLoja(l) {
  const links = (l.links || []).filter((x) => String(x.url || "").trim());
  const corpo = links.length
    ? `<div class="lista-links">${links.map(linkLista).join("")}</div>`
    : `<div class="lista-links"><span class="lista-link lista-off">em breve</span></div>`;
  const contagem = links.length ? `${links.length} listas` : `em breve`;
  return `<section class="lista-secao">
  <div class="lista-cabeca" style="background:${esc(l.cor || "#422567")}"><span>${esc(l.nome)}</span><small>${contagem}</small></div>
  ${corpo}</section>`;
}

if (LISTAS.length) {
  mkdirSync(join(saida, "listas"), { recursive: true });
  writeFileSync(join(saida, "listas", "index.html"), `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nossas listas — Festaz Ofertas</title>
<meta name="description" content="Nossas listas na Amazon, no Mercado Livre e na Shopee, por categoria.">
<link rel="canonical" href="${base}/listas/">
<link rel="stylesheet" href="/estilo.css?v=${VERSAO}"></head><body>
<header><div class="wrap"><div class="hd"><a class="marca" href="/"><img class="marca-logo" src="/logo.svg" alt="Festaz" width="368" height="96"><span class="marca-tag">Ofertas</span></a><a class="nav-listas" href="/">ofertas</a></div></div></header>
<div class="wrap"><h1>Nossas listas</h1><div class="sub">Escolha por onde começar: cada link abre a seleção da loja.</div>
${LISTAS.map(secaoLoja).join("")}
<div class="aviso"><strong>Links de afiliado.</strong> Podemos receber comissão pelas compras feitas nos links acima, sem custo extra para você.</div>
</div>
<footer><div class="wrap"><strong>Festaz Ofertas</strong> — ofertas garimpadas em lojas parceiras. · atualizado em ${esc(dataBr(dados.gerado_em))}</div></footer></body></html>`);
}

writeFileSync(join(saida, "index.html"), pagina({
  titulo: "Festaz Ofertas — ofertas recentes de lojas parceiras",
  descricao: `${ofertas.length} ofertas garimpadas em lojas parceiras, com filtro por nicho.`,
  corpo: `<h1>Ofertas recentes</h1><div class="sub">${ofertas.length} ofertas garimpadas em lojas parceiras, com filtro por categoria.</div>${faixaGrupo(GRUPOS.padrao)}${grade(ofertas)}`,
}));

for (const n of todosNichos) {
  const lista = ofertas.filter((o) => nichos(o).includes(n.nome));
  if (!lista.length) continue;
  const todasComDesconto = lista.every(temDesconto);
  mkdirSync(join(saida, "nicho", n.slug), { recursive: true });
  writeFileSync(join(saida, "nicho", n.slug, "index.html"), pagina({
    titulo: `Ofertas de ${n.nome}${todasComDesconto ? " com desconto" : ""} — Festaz Ofertas`,
    descricao: `${lista.length} ofertas de ${n.nome} garimpadas em lojas parceiras.`,
    raiz: "../../", nichoAtual: n.slug,
    corpo: `<h1>Ofertas de ${esc(n.nome)}</h1><div class="sub">${lista.length} ofertas de ${esc(n.nome)}${todasComDesconto ? " com desconto" : ""}.</div>${faixaGrupo(grupoDe([n.nome]))}${grade(lista, n.nome)}`,
  }));
}

const urls = [];
for (const o of ofertas) {
  const dir = join(saida, "oferta", o.id);
  mkdirSync(dir, { recursive: true });
  const foto = o.imagem ? `<img src="${esc(o.imagem)}" alt="${esc(o.titulo)}" referrerpolicy="no-referrer">` : `<span class="vazio">sem imagem</span>`;
  const de = temDesconto(o) ? `<div class="de">${dinheiro(o.preco_antigo)}</div>` : "";
  const coleta = dataBr(o.criado_em, true);
  const rel = ofertas.filter((x) => x.id !== o.id && nichos(x).some((n) => nichos(o).includes(n))).slice(0, 6);
  const tags = nichos(o).map((n) => `<a class="tag" href="/nicho/${slugNicho(n)}/">${esc(n)}</a>`).join("");
  writeFileSync(join(dir, "index.html"), `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.titulo)} por ${dinheiro(o.preco)} — Festaz Ofertas</title>
<meta name="description" content="${esc(o.titulo)} por ${dinheiro(o.preco)} na ${esc(o.loja)}.">
<link rel="canonical" href="${base}/oferta/${esc(o.id)}/">
<link rel="stylesheet" href="/estilo.css?v=${VERSAO}"></head><body>
<header><div class="wrap"><div class="hd"><a class="marca" href="/"><img class="marca-logo" src="/logo.svg" alt="Festaz" width="368" height="96"><span class="marca-tag">Ofertas</span></a></div></div></header>
<div class="wrap"><div class="detalhe"><div><div class="foto2">${foto}</div></div><div>
<h1>${esc(o.titulo)}</h1><div class="meta">${tags}<span class="tag">${esc(o.loja)}</span></div>
<div style="margin-top:18px">${de}<div class="preco" style="font-size:32px">${dinheiro(o.preco)}</div>${coleta ? `<div class="coleta">Coletado em ${esc(coleta)} · Confira na loja</div>` : ""}</div>
<a class="cta" href="${esc(o.url)}" target="_blank" rel="sponsored nofollow noopener">${verNaLoja(o.loja)} ↗</a>
${faixaGrupo(grupoDe(nichos(o)))}<div class="aviso">Preço sujeito a alteração. Link de afiliado: o Festaz pode receber comissão, sem custo extra para você.</div>
</div></div><h2 class="rel">Ofertas parecidas</h2><div class="grid">${rel.map(card).join("")}</div></div>
<footer><div class="wrap"><strong>Festaz Ofertas</strong> — ofertas garimpadas em lojas parceiras.</div></footer></body></html>`);
  urls.push(`/oferta/${o.id}/`);
}

urls.push("/");
if (LISTAS.length) urls.push("/listas/");
for (const n of todosNichos) urls.push(`/nicho/${n.slug}/`);
writeFileSync(join(saida, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${base}${u}</loc></url>`).join("")}</urlset>`);
writeFileSync(join(saida, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
console.log(`site gerado: ${ofertas.length} ofertas, ${todosNichos.length} nichos, ${urls.length} URLs`);
