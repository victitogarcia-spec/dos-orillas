// Dos Orillas: genera las páginas estáticas a partir de data/news.json y site.json
//   noticias/<titular>-<id>.html  una página por noticia (Google y compartir)
//   quienes-somos.html, aviso-legal.html
//   sitemap.xml, robots.txt, data/site.json (ajustes públicos para la portada)
import fs from "node:fs";

const site = JSON.parse(fs.readFileSync("site.json", "utf8"));
const BASE = site.url.replace(/\/$/, "");
const { items = [] } = JSON.parse(fs.readFileSync("data/news.json", "utf8"));

export const CATS = {
  papeles: ["Política migratoria", "#ff5a43"], trabajo: ["Trabajo y vivienda", "#0f7b6c"],
  comunidad: ["Comunidad", "#7a4fd1"], espana: ["España", "#c2185b"], latam: ["Latinoamérica", "#0f5f8a"],
  dinero: ["Dinero y remesas", "#b7791f"], deportes: ["Deportes", "#2f855a"], cultura: ["Cultura y planes", "#d9480f"],
};
const PAISES = { CO: "Colombia", VE: "Venezuela", PE: "Perú", EC: "Ecuador", AR: "Argentina", HN: "Honduras", BO: "Bolivia", MX: "México", CU: "Cuba", DO: "R. Dominicana", PY: "Paraguay", CL: "Chile" };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const slug = (n) => n.t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70).replace(/-$/, "") + "-" + n.id;
const fecha = (d) => new Date(d).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
const hoy = () => { const s = new Date().toLocaleDateString("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long", year: "numeric" }); return s[0].toUpperCase() + s.slice(1); };
const blank = (v, label) => v ? esc(v) : `<span class="blank">${label} (pendiente)</span>`;

const ICON = {
  wa: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>`,
  link: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>`,
};

function shell({ title, desc, path, depth, head = "", body, current = "" }) {
  const up = depth ? "../".repeat(depth) : "";
  const gc = site.goatcounter ? `<script data-goatcounter="https://${esc(site.goatcounter)}.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>` : "";
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${BASE}/${path}">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${BASE}/${path}">
<meta property="og:locale" content="es_ES">
<meta name="twitter:card" content="${/og:image/.test(head) ? "summary_large_image" : "summary"}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,600;6..72,700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${up}assets/site.css">
${head}${gc}
</head>
<body>
<header class="wrap mast">
 <a class="logo" href="${up}./" aria-label="${esc(site.name)}, portada">${esc(site.name)}</a>
 <span class="today">${hoy()} · <a href="${up}./">Ir a la portada</a></span>
</header>
<nav><div class="wrap tabs">${Object.entries(CATS).map(([k, [n, c]]) => `<a href="${up}./#${k}"${k === current ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</div></nav>
${body}
<footer><div class="wrap"><span>${esc(site.name)} reúne y explica noticias de medios de España y Latinoamérica. Cada noticia cita su fuente.</span>
<nav><a href="${up}quienes-somos.html">Quiénes somos</a><a href="${up}quienes-somos.html#correcciones">Correcciones</a><a href="${up}aviso-legal.html">Aviso legal y privacidad</a><a href="${up}quienes-somos.html#fotos">Fotos</a>${site.whatsapp ? `<a href="${esc(site.whatsapp)}">Canal de WhatsApp</a>` : ""}</nav></div></footer>
</body>
</html>`;
}

function shareBar(n, url) {
  const text = `${n.t} — ${site.name}`;
  return `<div class="share" aria-label="Compartir">
<a class="wa" href="https://wa.me/?text=${encodeURIComponent(text + " " + url)}" rel="noopener">${ICON.wa}WhatsApp</a>
<a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}" rel="noopener">Facebook</a>
<a href="https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&amp;url=${encodeURIComponent(url)}" rel="noopener">X</a>
<button type="button" data-copy="${esc(url)}">${ICON.link}<span>Copiar enlace</span></button>
</div>`;
}

function articlePage(n, all) {
  const path = `noticias/${slug(n)}.html`, url = `${BASE}/${path}`;
  const [cn] = CATS[n.k];
  const label = cn + (PAISES[n.p] ? " · " + PAISES[n.p] : "");
  // Tarjetas del final: solo noticias ya redactadas; primero mismo país, luego misma sección, luego las más recientes
  const pool = all.filter((x) => x !== n && x.a);
  const rel = [];
  for (const f of [(x) => n.p && x.p === n.p, (x) => x.k === n.k, () => true])
    for (const x of pool) if (rel.length < 6 && !rel.includes(x) && f(x)) rel.push(x);
  const src = n.a.fuentes || [];
  const ld = {
    "@context": "https://schema.org", "@type": "NewsArticle", headline: n.t, description: n.a.sum,
    datePublished: new Date(n.pub || n.d).toISOString(), dateModified: new Date(n.pub || n.d).toISOString(),
    inLanguage: "es", mainEntityOfPage: url, articleSection: cn,
    author: { "@type": "Organization", name: site.name, url: BASE + "/" },
    publisher: { "@type": "Organization", name: site.name, url: BASE + "/" },
    isBasedOn: src.filter((f) => f[1]).map((f) => f[1]),
    ...(n.a.img ? { image: n.a.img.u } : {}),
  };
  const body = `<main class="art">
<a class="back" href="../#${n.k}">← ${esc(cn)}</a>
<article>
<a class="kick" href="../#${n.k}">${esc(label)}</a>
<h1>${esc(n.t)}</h1>
<p class="meta">${esc(site.name)} · ${fecha(n.pub || n.d)} · Fuente: ${esc(n.s)}</p>
${n.a.img ? `<figure class="photo"><img src="${esc(n.a.img.u)}" alt="${esc(n.a.img.alt)}" width="1200" height="627"><figcaption>Imagen de archivo. Foto: <a href="${esc(n.a.img.bl || n.a.img.l)}" rel="noopener">${esc(n.a.img.by)}</a> / <a href="${esc(n.a.img.fl || n.a.img.l)}" rel="noopener">${esc(n.a.img.from || "Pexels")}</a></figcaption></figure>` : ""}
${shareBar(n, url)}
<p class="sumlead">${esc(n.a.sum)}</p>
<div class="body">${n.a.body.map((x) => x.startsWith("## ") ? `<h3>${esc(x.slice(3))}</h3>` : `<p>${esc(x)}</p>`).join("\n")}</div>
${n.a.ti?.length ? `<aside class="ti"><h2>Qué significa para ti</h2><ul>${n.a.ti.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></aside>` : ""}
<p class="fu">Redactado por ${esc(site.name)} a partir de: ${src.map(([f, u]) => u ? `<a href="${esc(u)}" rel="noopener nofollow">${esc(f)}</a>` : esc(f)).join(", ")}. Esta noticia es informativa y no constituye asesoramiento legal. ¿Ves un error? <a href="../quienes-somos.html#correcciones">Avísanos</a>.</p>
${shareBar(n, url)}
</article>
</main>
${rel.length ? `<section class="wrap more"><h2 class="relh">Te puede interesar</h2><div class="cards">${rel.map((x) => `<a class="card" href="${slug(x)}.html">${x.a.img ? `<img src="${esc(x.a.img.m)}" alt="" loading="lazy">` : ""}<span class="kick">${esc(CATS[x.k][0] + (PAISES[x.p] ? " · " + PAISES[x.p] : ""))}</span><h3>${esc(x.t)}</h3><p>${esc(x.a.sum.length > 150 ? x.a.sum.slice(0, 150).replace(/\s+\S*$/, "").replace(/[.,;:]$/, "") + "…" : x.a.sum)}</p><span class="meta">${esc(x.s)} · ${fecha(x.pub || x.d)}</span></a>`).join("")}</div></section>` : ""}
<script>document.addEventListener('click',e=>{const b=e.target.closest('[data-copy]');if(!b)return;navigator.clipboard.writeText(b.dataset.copy).then(()=>{b.querySelector('span').textContent='¡Copiado!';setTimeout(()=>b.querySelector('span').textContent='Copiar enlace',2000)}).catch(()=>{})});</script>`;
  return { path, html: shell({ title: `${n.t} | ${site.name}`, desc: n.a.sum, path, depth: 1, current: n.k, body,
    head: `<meta property="og:type" content="article">\n${n.a.img ? `<meta property="og:image" content="${esc(n.a.img.u)}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="627">\n` : ""}<meta property="article:published_time" content="${ld.datePublished}">\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n` }) };
}

function aboutPage() {
  const body = `<main class="page">
<h1>Quiénes somos</h1>
<p>${esc(site.name)} es un periódico digital para la comunidad latinoamericana que vive en España. Reunimos lo que pasa aquí y lo que pasa en casa, y lo explicamos pensando en cómo te afecta: tus papeles, tu trabajo, tu familia y tus planes.</p>
<h2>Cómo trabajamos</h2>
<p>Seguimos cada pocos minutos a una treintena de medios de España y Latinoamérica. Cuando una noticia interesa a nuestra comunidad, la leemos completa y escribimos nuestra propia versión, con un recuadro «Qué significa para ti» con consejos prácticos. Para redactar usamos herramientas de inteligencia artificial bajo instrucciones estrictas: mantener los hechos del original, no inventar datos y no copiar el texto de otros medios.</p>
<p>Al final de cada noticia citamos siempre el medio original y enlazamos a él. Nuestras noticias son informativas y no sustituyen el asesoramiento de un abogado o de la Administración.</p>
<h2 id="fotos">Fotos</h2>
<p>Las fotos que acompañan a las noticias son imágenes de archivo de bancos gratuitos, <a href="https://unsplash.com/?utm_source=dos_orillas&amp;utm_medium=referral">Unsplash</a> y <a href="https://www.pexels.com">Pexels</a>, y citan siempre a su autor. Ilustran el tema de la noticia: no son fotos del suceso concreto.</p>
<h2 id="correcciones">Correcciones</h2>
<p>Si ves un error en una noticia, escríbenos a ${site.email ? `<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>` : blank("", "correo de contacto")} indicando la noticia. Corregimos lo antes posible y, si el error cambia el sentido de la noticia, lo indicamos al final del texto.</p>
<h2>Independencia</h2>
<p>No tomamos partido en política. Si algún día publicamos contenido patrocinado, irá siempre señalado como tal.</p>
</main>`;
  return shell({ title: `Quiénes somos | ${site.name}`, desc: `Qué es ${site.name}, cómo elaboramos las noticias y cómo pedir una corrección.`, path: "quienes-somos.html", depth: 0, body });
}

function legalPage() {
  const body = `<main class="page">
<h1>Aviso legal y privacidad</h1>
<h2>Titular del sitio</h2>
<p>En cumplimiento de la Ley 34/2002 de Servicios de la Sociedad de la Información, el titular de este sitio web es ${blank(site.owner, "nombre del titular")}${site.nif ? `, con NIF ${esc(site.nif)},` : ""} y su correo de contacto es ${blank(site.email, "correo")}.</p>
<h2>Contenidos</h2>
<p>Las noticias de ${esc(site.name)} son textos propios elaborados a partir de informaciones publicadas por otros medios, que se citan y enlazan en cada caso. Los derechos de los textos originales pertenecen a sus autores y medios. Los contenidos son informativos y no constituyen asesoramiento legal, fiscal ni financiero.</p>
<h2>Privacidad</h2>
<p>Este sitio no pide datos personales para leerlo y no usa cookies propias ni de publicidad.${site.goatcounter ? " Para saber cuántas personas nos leen usamos GoatCounter, un contador de visitas que no usa cookies ni identifica a los visitantes." : ""} La preferencia «Soy de…» se guarda solo en tu navegador.</p>
${site.newsletter ? `<p>Si te suscribes al boletín, tu correo lo gestiona Buttondown con el único fin de enviarte el boletín. Puedes darte de baja en cualquier momento desde el enlace de cada envío y ejercer tus derechos de acceso, rectificación y supresión escribiendo a ${blank(site.email, "correo")}.</p>` : ""}
<h2>Enlaces externos</h2>
<p>Las noticias enlazan a los medios originales y a webs oficiales. No somos responsables del contenido de esas páginas.</p>
</main>`;
  return shell({ title: `Aviso legal y privacidad | ${site.name}`, desc: `Aviso legal y política de privacidad de ${site.name}.`, path: "aviso-legal.html", depth: 0, body });
}

// ---------- escribir ----------
const written = items.filter((n) => n.a && CATS[n.k]).sort((a, b) => (b.pub || b.d) - (a.pub || a.d));
fs.rmSync("noticias", { recursive: true, force: true });
fs.mkdirSync("noticias", { recursive: true });
const urls = [];
for (const n of written) {
  const { path, html } = articlePage(n, written);
  fs.writeFileSync(path, html);
  urls.push([path, n.pub || n.d]);
}
fs.writeFileSync("quienes-somos.html", aboutPage());
fs.writeFileSync("aviso-legal.html", legalPage());
fs.writeFileSync("data/site.json", JSON.stringify({ name: site.name, whatsapp: site.whatsapp, newsletter: site.newsletter, goatcounter: site.goatcounter }));
const iso = (d) => new Date(d).toISOString();
fs.writeFileSync("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${BASE}/</loc><changefreq>always</changefreq></url>
${urls.map(([p, d]) => `<url><loc>${BASE}/${p}</loc><lastmod>${iso(d)}</lastmod></url>`).join("\n")}
<url><loc>${BASE}/quienes-somos.html</loc></url>
<url><loc>${BASE}/aviso-legal.html</loc></url>
</urlset>
`);
fs.writeFileSync("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
console.log(`Páginas generadas: ${written.length} noticias + 2 páginas fijas.`);
