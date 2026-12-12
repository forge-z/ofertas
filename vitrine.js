/* Vitrine: HTML do card + rolagem infinita e busca.
 * A parte de cima (Vitrine) e a UNICA definicao do card: o gerar.mjs executa
 * este mesmo arquivo com node:vm e usa Vitrine.card/miniatura/esc, entao card
 * gerado e card criado no cliente saem da mesma funcao. ES5 de proposito:
 * roda em Android antigo e no node sem transpilar. Sem "</script" aqui dentro:
 * o arquivo e embutido inline nas paginas. */
var Vitrine = (function () {
  var LOTE = 24;
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function dinheiro(n) {
    return Number(n) > 0 ? "R$ " + Number(n).toFixed(2).replace(".", ",") : "";
  }
  function desconto(o) {
    var de = Number(o.preco_antigo), por = Number(o.preco);
    return de > por && por > 0 ? "-" + Math.round((1 - por / de) * 100) + "%" : "";
  }
  // Busca sem acento: "bebe" acha "bebê". NFD separa letra e sinal combinante;
  // sem String#normalize (navegador antigo), troca os acentos do portugues.
  function normaliza(s) {
    s = String(s == null ? "" : s).toLowerCase();
    if (s.normalize) return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return s.replace(/[áàâãä]/g, "a").replace(/[éèêë]/g, "e").replace(/[íìîï]/g, "i")
      .replace(/[óòôõö]/g, "o").replace(/[úùûü]/g, "u").replace(/ç/g, "c").replace(/ñ/g, "n");
  }
  function nichos(o) {
    return String(o.nichos || "").split(",").map(function (n) { return n.trim(); }).filter(Boolean);
  }
  // Miniatura so para os cards (a pagina da oferta usa a foto cheia).
  // Amazon: troca o modificador de tamanho (._SL1500_. / ._AC_SL1000_. / nenhum)
  // por ._AC_SL320_. (~15 KB em vez de ~100-170 KB). Mercado Livre ja vem na
  // variante -P (~250 px, 3-4 KB): fica como esta. Outros hosts: sem mudanca.
  function miniatura(url) {
    var u = String(url || "");
    var m = /^(https?:\/\/m\.media-amazon\.com\/images\/I\/[^\/?#.]+)(?:\._[^\/?#]*_)?(\.(?:jpe?g|png|webp|gif))$/i.exec(u);
    return m ? m[1] + "._AC_SL320_" + m[2] : u;
  }
  function card(o) {
    var d = desconto(o);
    var foto = o.imagem
      ? '<img src="' + esc(miniatura(o.imagem)) + '" alt="' + esc(o.titulo) + '" width="320" height="320" loading="lazy" decoding="async" referrerpolicy="no-referrer">'
      : '<span class="vazio">sem imagem</span>';
    var de = Number(o.preco_antigo) > Number(o.preco) ? '<div class="de">' + dinheiro(o.preco_antigo) + "</div>" : "";
    return '<a class="card" href="/oferta/' + esc(o.id) + '/">\n' +
      '  <div class="foto">' + foto + (d ? '<span class="desc">' + d + "</span>" : "") + "</div>\n" +
      '  <div class="corpo"><div class="tit">' + esc(o.titulo) + "</div>" + de + '<div class="preco">' + dinheiro(o.preco) + "</div>\n" +
      '  <div class="loja"><span>' + esc(o.loja) + '</span><span class="btnver">Ver →</span></div></div></a>';
  }
  return { LOTE: LOTE, esc: esc, dinheiro: dinheiro, desconto: desconto, normaliza: normaliza, nichos: nichos, miniatura: miniatura, card: card };
})();

if (typeof document !== "undefined") (function (V) {
  var grade = document.getElementById("grade");
  if (!grade) return;
  var busca = document.getElementById("busca");
  var botao = document.getElementById("mais");
  var sentinela = document.getElementById("sentinela");
  var aviso = document.getElementById("status");
  var nicho = grade.getAttribute("data-nicho") || "";
  var total = Number(grade.getAttribute("data-total")) || 0;

  var todas = null;   // ofertas da pagina (JSON filtrado pelo nicho), carregadas uma vez
  var lista = null;   // o que esta sendo paginado: todas ou o resultado da busca
  var pos = 0;        // indice em lista do proximo item a renderizar
  var vistos = {};    // ids ja no DOM (so strings, nenhuma referencia a elemento)
  var q = "";         // busca aplicada
  var carregando = false, falhou = false, fila = [], io = null, timer = 0;

  // Estado inicial: os cards que vieram no HTML.
  var iniciais = grade.querySelectorAll("a.card"), nIniciais = iniciais.length;
  for (var i = 0; i < nIniciais; i++) {
    var m = /\/oferta\/([^\/]+)\//.exec(iniciais[i].getAttribute("href") || "");
    if (m) vistos[m[1]] = 1;
  }
  iniciais = null;

  function temMais() {
    if (!lista) return !q && nIniciais < total;
    while (pos < lista.length && vistos[lista[pos].id]) pos++;
    return pos < lista.length;
  }

  // Baixa /ofertas.json uma vez; cb(ok). Pedidos durante o download entram na fila.
  function carregar(cb) {
    if (todas) return cb(true);
    fila.push(cb);
    if (carregando) return;
    carregando = true;
    var x = new XMLHttpRequest();
    x.open("GET", "/ofertas.json");
    x.onload = x.onerror = x.ontimeout = function () {
      var lst = null;
      if (x.status === 200) {
        try {
          lst = (JSON.parse(x.responseText).ofertas || []).filter(function (o) {
            return !nicho || V.nichos(o).indexOf(nicho) >= 0;
          });
        } catch (e) { lst = null; }
      }
      carregando = false;
      todas = lst;
      var cbs = fila; fila = [];
      for (var j = 0; j < cbs.length; j++) cbs[j](!!lst);
    };
    x.timeout = 30000;
    x.send();
  }

  function mostra(el, sim) { if (el) el.hidden = !sim; }
  function texto(el, t) { if (el) { el.textContent = t; el.hidden = !t; } }

  function atualiza() {
    var mais = temMais();
    mostra(botao, mais);
    if (botao && mais) botao.textContent = "Ver mais ofertas";
    if (io && sentinela) {
      io.unobserve(sentinela);
      // observar de novo dispara o callback na hora: se o sentinela ainda esta
      // perto da tela depois do lote, vem o proximo sem esperar rolagem.
      if (mais && !falhou) io.observe(sentinela);
    }
  }

  // Acrescenta o proximo lote (append; nunca recria a lista).
  function lote() {
    var html = "", n = 0;
    while (n < V.LOTE && pos < lista.length) {
      var o = lista[pos++];
      if (vistos[o.id]) continue;
      vistos[o.id] = 1;
      html += V.card(o);
      n++;
    }
    if (html) grade.insertAdjacentHTML("beforeend", html);
  }

  function mais() {
    if (carregando) return;
    if (lista) { lote(); atualiza(); return; }
    if (botao) botao.textContent = "Carregando…";
    carregar(function (ok) {
      if (!ok) {
        falhou = true;
        texto(aviso, "Não foi possível carregar mais ofertas agora.");
        atualiza();
        if (botao) { botao.hidden = false; botao.textContent = "Ver mais ofertas"; }
        return;
      }
      falhou = false;
      texto(aviso, "");
      if (!lista && !q) lista = todas; // busca pode ter assumido no meio do caminho
      if (lista) lote();
      atualiza();
    });
  }

  function recomeca(nova) {
    grade.textContent = "";
    vistos = {};
    lista = nova;
    pos = 0;
    lote();
    atualiza();
  }

  function buscar() {
    var bruto = (busca.value || "").trim(); // grafia original, so para exibir
    var nq = V.normaliza(bruto);
    if (nq === q) return;
    q = nq;
    if (!q) {
      texto(aviso, "");
      if (lista) recomeca(todas); // volta ao estado normal: primeiro lote + rolagem
      else atualiza();
      return;
    }
    texto(aviso, "Buscando…");
    carregar(function (ok) {
      if (q !== nq) return; // outra busca (ou busca vazia) ja assumiu
      if (!ok) {
        q = null; // proxima digitacao tenta de novo
        texto(aviso, "Não foi possível buscar agora. Tente de novo.");
        return;
      }
      falhou = false;
      recomeca(todas.filter(function (o) { return V.normaliza(o.titulo).indexOf(nq) >= 0; }));
      var n = lista.length;
      texto(aviso, n ? n + (n === 1 ? " oferta encontrada" : " ofertas encontradas") + " para “" + bruto + "”."
        : "Nenhuma oferta encontrada para “" + bruto + "”.");
      var cab = document.querySelector("header"), topo = cab ? cab.offsetHeight : 0;
      var r = aviso ? aviso.getBoundingClientRect().top : grade.getBoundingClientRect().top;
      if (r < topo) window.scrollBy(0, r - topo - 8);
    });
  }

  if (botao) botao.addEventListener("click", function () { falhou = false; mais(); });
  if (busca) busca.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(buscar, 200); });
  if (sentinela && "IntersectionObserver" in window) {
    io = new IntersectionObserver(function (es) {
      for (var k = 0; k < es.length; k++) if (es[k].isIntersecting && !falhou) mais();
    }, { rootMargin: "0px 0px 800px 0px" });
  }
  atualiza();
})(Vitrine);
