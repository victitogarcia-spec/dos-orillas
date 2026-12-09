// Dos Orillas: actualizador de noticias.
// 1) Lee los RSS de feeds.json  2) Elige las noticias nuevas más relevantes
// 3) Lee cada artículo y pide a Claude una versión propia  4) Guarda data/news.json
//
// Variables de entorno:
//   ANTHROPIC_API_KEY  clave de la API de Claude (obligatoria para redactar)
//   MODEL              modelo a usar (por defecto claude-haiku-5-5)
//   MAX_NEW            noticias nuevas a redactar por ejecución (por defecto 2)
//   MAX_PER_DAY        máximo de noticias redactadas en 24 horas (por defecto 30)
//   DRY_RUN=1          no llama a la IA: solo muestra qué noticias elegiría

import fs from "node:fs";
import crypto from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";

const MODEL = process.env.MODEL || "claude-haiku-5-5";
const MAX_NEW = Number(process.env.MAX_NEW || 2);
const MAX_PER_DAY = Number(process.env.MAX_PER_DAY || 30);
const DRY_RUN = process.env.DRY_RUN === "1";
const DATA = "data/news.json";
const KEEP_DAYS = 7;
const MAX_ITEMS = 500;
const UA = "Mozilla/5.0 (compatible; DosOrillasBot/1.0; +https://github.com/)";

const COUNTRIES = {
  CO: ["Colombia", /colombi/i], VE: ["Venezuela", /venezol/i], PE: ["Perú", /\bper[uú]\b|peruan/i],
  EC: ["Ecuador", /ecuador/i], AR: ["Argentina", /argentin/i], HN: ["Honduras", /hondur/i],
  BO: ["Bolivia", /bolivi/i], MX: ["México", /m[eé]xic/i], CU: ["Cuba", /\bcuba/i],
  DO: ["R. Dominicana", /dominican/i], PY: ["Paraguay", /paragua/i], CL: ["Chile", /\bchile/i],
};
const SECTIONS = ["papeles", "trabajo", "comunidad", "espana", "latam", "dinero", "deportes", "cultura"];
// Palabras clave solo para priorizar qué redactar primero; la sección final la decide la IA.
const PRIORITY = [
  [/inmigra|migrant|extranjer|regulariz|arraigo|\bNIE\b|\bTIE\b|nacionalidad|asilo|refugiad|patera|cayuco|deporta|expuls|visado|frontera/i, 5],
  [/latinoamerican|latino|venezolan|colombian|peruan|ecuatorian|hondureñ|bolivian|paraguay|cuban|dominican/i, 4],
  [/remesa|tipo de cambio|d[oó]lar|envío de dinero/i, 3],
  [/empleo|paro|SEPE|salario|\bSMI\b|alquiler|vivienda|Seguridad Social|laboral/i, 3],
];

// ---------- utilidades ----------
const decode = (s = "") => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const stripTags = (s = "") => decode(s).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (x, name) => {
  const m = x.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]).trim() : "";
};
const normKey = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 90);
const shortId = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 10);
const words = (s) => s.split(/\s+/).filter(Boolean).length;

async function get(url, ms = 15000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*" }, signal: ctl.signal, redirect: "follow" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally { clearTimeout(timer); }
}

// ---------- 1) leer RSS ----------
function parseFeed(xml, feed) {
  const blocks = xml.split(/<item[\s>]|<entry[\s>]/i).slice(1);
  return blocks.map((b) => {
    let link = tag(b, "link");
    if (!link) { const m = b.match(/<link[^>]*href="([^"]+)"/i); link = m ? decode(m[1]) : ""; }
    const title = stripTags(tag(b, "title"));
    const date = Date.parse(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date")) || Date.now();
    const desc = stripTags(tag(b, "content:encoded") || tag(b, "description") || tag(b, "summary"));
    return { title, link: link.trim(), date, desc, source: feed.name, region: feed.region };
  }).filter((i) => i.title && /^https?:\/\//.test(i.link));
}

function priority(item) {
  let p = 0;
  const text = item.title + " " + item.desc;
  for (const [re, w] of PRIORITY) if (re.test(text)) p += w;
  if (item.region !== "ES" && item.region !== "LATAM") p += 1;
  return p + Math.max(0, 2 - (Date.now() - item.date) / 36e5 / 6); // más reciente, algo más arriba
}

// ---------- 2) leer el artículo ----------
async function articleText(item) {
  try {
    const html = await get(item.link, 20000);
    const scope = (html.match(/<article[\s\S]*?<\/article>/i) || [html])[0];
    const paras = [...scope.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => stripTags(m[1]))
      .filter((p) => p.length > 60 && !/cookies|suscr[ií]b|newsletter|publicidad/i.test(p));
    const text = paras.join("\n\n");
    if (words(text) >= 120) return text.slice(0, 20000);
  } catch (e) { console.log(`  · no se pudo leer el artículo (${e.message})`); }
  return words(item.desc) >= 60 ? item.desc : "";
}

// ---------- 3) redactar con Claude ----------
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["relevante", "titular", "entradilla", "cuerpo", "que_significa", "seccion", "pais", "imagen"],
  properties: {
    relevante: { type: "boolean", description: "false si la noticia no interesa a latinoamericanos que viven en España o no hay hechos suficientes" },
    titular: { type: "string" },
    entradilla: { type: "string" },
    cuerpo: { type: "array", items: { type: "string" }, description: "Párrafos. Un subtítulo es un elemento que empieza por '## '." },
    que_significa: { type: "array", items: { type: "string" }, description: "0 a 3 consejos prácticos para la comunidad latina en España; vacío si no aplica" },
    seccion: { type: "string", enum: SECTIONS },
    pais: { type: "string", enum: ["", ...Object.keys(COUNTRIES)] },
    imagen: { type: "string", description: "2 a 4 palabras en inglés para buscar una foto de archivo genérica que ilustre el tema" },
  },
};

const SYSTEM = `Eres redactor de Dos Orillas, un periódico digital para la comunidad latinoamericana que vive en España.
Recibes una noticia publicada por otro medio y escribes la versión de Dos Orillas en español neutro y claro.

Reglas:
- Reescribe con tus propias palabras y tu propia estructura. No copies frases del original. Solo puedes citar entre comillas declaraciones breves de personas.
- Mantén todos los hechos, cifras, nombres, lugares y fechas del original. No inventes nada ni añadas datos que no estén en el texto.
- Extensión similar a la del original (te indico cuántas palabras tiene), con subtítulos si pasa de 300 palabras.
- Tono informativo y cercano, sin opinión.
- "que_significa": solo consejos prácticos y prudentes que se deriven de la noticia (trámites, plazos, dónde informarse). Nunca asesoramiento legal o financiero personalizado.
- Secciones: papeles = política migratoria y extranjería; trabajo = empleo y vivienda; comunidad = latinoamericanos en España; espana = actualidad española general; latam = actualidad de un país latinoamericano; dinero = remesas, divisas, economía doméstica; deportes; cultura = cultura, ocio y planes.
- "pais": el país latinoamericano protagonista, si lo hay.
- "imagen": palabras en inglés para buscar una foto de archivo que ilustre el tema con un lugar, un objeto o una escena sin personas reconocibles (por ejemplo "passport documents desk", "madrid street", "money transfer phone", "football stadium"). Nunca el nombre de una persona.`;

let client;
async function rewrite(item, text) {
  client ||= new Anthropic();
  const params = {
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    system: SYSTEM,
    messages: [{
      role: "user",
      content: `Medio: ${item.source}\nFecha: ${new Date(item.date).toISOString()}\nTitular original: ${item.title}\nPalabras del original: ${words(text)}\n\nTexto:\n${text}`,
    }],
  };
  let res;
  if (MODEL.includes("haiku")) {
    res = await client.messages.create(params);
  } else {
    try {
      // Si el modelo rechaza la petición, la API la reintenta en otro modelo (fallbacks).
      res = await client.beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
    } catch (e) {
      if (!(e instanceof Anthropic.BadRequestError)) throw e;
      res = await client.messages.create(params);
    }
  }
  if (res.stop_reason === "refusal") { console.log("  · la IA declinó esta noticia"); return null; }
  if (res.stop_reason === "max_tokens") { console.log("  · respuesta incompleta"); return null; }
  const txt = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(txt);
}

// ---------- principal ----------
// ---------- 4) foto de archivo (gratis: Unsplash con UNSPLASH_ACCESS_KEY o Pexels con PEXELS_API_KEY) ----------
const UNSPLASH_KEY = process.env.UNSPLASH_ACCESS_KEY || "";
const PEXELS_API_KEY = process.env.PEXELS_API_KEY || "";
const UTM = "utm_source=dos_orillas&utm_medium=referral";
async function getJSON(u, headers) {
  const r = await fetch(u, { headers, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
async function photo(query, used) {
  if (!query) return null;
  try {
    if (UNSPLASH_KEY) {
      const h = { Authorization: `Client-ID ${UNSPLASH_KEY}`, "Accept-Version": "v1" };
      const { results = [] } = await getJSON(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=8&orientation=landscape&content_filter=high`, h);
      const ph = results.find((x) => !used.has(x.id)) || results[0];
      if (ph) {
        used.add(ph.id);
        if (ph.links?.download_location) fetch(ph.links.download_location, { headers: h }).catch(() => {}); // aviso de uso que pide Unsplash
        return { id: ph.id, u: `${ph.urls.raw}&w=1200&h=627&fit=crop`, m: ph.urls.small, alt: ph.alt_description || "", by: ph.user?.name || "", bl: `${ph.user?.links?.html}?${UTM}`, l: `${ph.links.html}?${UTM}`, from: "Unsplash", fl: `https://unsplash.com/?${UTM}` };
      }
    }
    if (PEXELS_API_KEY) {
      const { photos = [] } = await getJSON(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=8&orientation=landscape`, { Authorization: PEXELS_API_KEY });
      const ph = photos.find((x) => !used.has(x.id)) || photos[0];
      if (ph) { used.add(ph.id); return { id: ph.id, u: ph.src.landscape, m: ph.src.medium, alt: ph.alt || "", by: ph.photographer, l: ph.url, from: "Pexels", fl: "https://www.pexels.com" }; }
    }
  } catch (e) { console.log(`  · sin foto (${e.message})`); }
  return null;
}

async function main() {
  const feeds = JSON.parse(fs.readFileSync("feeds.json", "utf8"));
  const store = fs.existsSync(DATA) ? JSON.parse(fs.readFileSync(DATA, "utf8")) : { items: [] };
  const seen = new Set(store.items.flatMap((i) => [i.key, i.a?.fuentes?.[0]?.[1]].filter(Boolean)));
  for (const s of store.skipped || []) seen.add(s);

  console.log(`Leyendo ${feeds.length} fuentes…`);
  const results = await Promise.allSettled(feeds.map(async (f) => parseFeed(await get(f.url), f)));
  const fresh = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") { console.log(`  ✓ ${feeds[i].name}: ${r.value.length}`); fresh.push(...r.value); }
    else console.log(`  ✗ ${feeds[i].name}: ${r.reason?.message || r.reason}`);
  });

  const since = Date.now() - 36 * 36e5;
  const byKey = new Map();
  for (const it of fresh) {
    it.key = normKey(it.title);
    if (it.date < since || seen.has(it.key) || seen.has(it.link) || byKey.has(it.key)) continue;
    byKey.set(it.key, it);
  }
  const queue = [...byKey.values()].sort((a, b) => priority(b) - priority(a));
  const today = store.items.filter((i) => i.pub && i.pub > Date.now() - 864e5).length;
  const limit = Math.max(0, Math.min(MAX_NEW, MAX_PER_DAY - today));
  console.log(`${queue.length} noticias nuevas; ${today} redactadas en las últimas 24 h; en esta pasada se redactan hasta ${limit}.`);

  const skipped = new Set(store.skipped || []);
  const usedPhotos = new Set(store.items.slice(0, 60).map((i) => i.a?.img?.id).filter(Boolean));
  if (!DRY_RUN && !process.env.ANTHROPIC_API_KEY) {
    console.log("Falta el secreto ANTHROPIC_API_KEY en GitHub: no se redacta nada hasta que se añada.");
    return;
  }
  let done = 0, tries = 0;
  const maxTries = Math.max(10, limit * 6); // tope de intentos por pasada para no recorrer toda la cola
  for (const it of queue) {
    if (done >= limit || tries >= maxTries) break;
    tries++;
    console.log(`→ [${it.source}] ${it.title}`);
    if (DRY_RUN) { done++; continue; }
    const text = await articleText(it);
    if (!text) { skipped.add(it.key); continue; }
    let out;
    try { out = await rewrite(it, text); }
    catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new Error("La clave ANTHROPIC_API_KEY no es válida.");
      if (e instanceof Anthropic.RateLimitError) { console.log("  · límite de uso alcanzado; se sigue en la próxima ejecución"); break; }
      console.log(`  · error: ${e.message}`);
      if (/authentication/i.test(e.message)) throw new Error("No se puede usar la API de Anthropic: revisa el secreto ANTHROPIC_API_KEY.");
      continue;
    }
    if (!out || !out.relevante || !out.cuerpo?.length) { skipped.add(it.key); console.log("  · descartada"); continue; }
    const k = SECTIONS.includes(out.seccion) ? out.seccion : (it.region === "ES" ? "espana" : "latam");
    const p = COUNTRIES[out.pais] ? out.pais : (COUNTRIES[it.region] ? it.region : "");
    const img = await photo(out.imagen, usedPhotos);
    store.items.push({
      id: shortId(it.key), key: it.key, t: out.titular, s: it.source, d: it.date, pub: Date.now(), k, p,
      a: { sum: out.entradilla, body: out.cuerpo, ti: out.que_significa?.length ? out.que_significa : null, fuentes: [[it.source, it.link]], ...(img ? { img } : {}) },
    });
    done++;
    console.log(`  ✓ publicada en ${k}${p ? " / " + p : ""}`);
  }
  if (DRY_RUN) return;

  const before = store.items.length;
  const cutoff = Date.now() - KEEP_DAYS * 864e5;
  store.items = store.items.filter((i) => i.d >= cutoff).sort((a, b) => b.d - a.d).slice(0, MAX_ITEMS);
  const changed = done > 0 || store.items.length !== before || skipped.size !== (store.skipped || []).length;
  store.skipped = [...skipped].slice(-2000);
  if (!changed) { console.log("Sin cambios."); return; }
  store.updated = Date.now();
  fs.writeFileSync(DATA, JSON.stringify(store));
  console.log(`Listo: ${done} nuevas, ${store.items.length} en total.`);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
