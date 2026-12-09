# Dos Orillas

Portal de noticias para la comunidad latinoamericana que vive en España.

Cada 15 minutos un proceso automático:

1. Lee los RSS de los medios de `feeds.json` (España y Latinoamérica).
2. Elige las noticias nuevas más relevantes (política migratoria, comunidad, trabajo, remesas, cada país…).
3. Lee cada artículo y pide a Claude una versión propia, de extensión similar, con el recuadro «Qué significa para ti» y la fuente citada.
4. Guarda el resultado en `data/news.json`, que es lo que muestra la web (`index.html`).

## Puesta en marcha (una sola vez)

1. **Clave de la IA.** Crea una clave en [platform.claude.com](https://platform.claude.com) → *API keys* y añade saldo en *Billing*.
2. **Guardar la clave en GitHub.** En este repositorio: *Settings → Secrets and variables → Actions → New repository secret*. Nombre: `ANTHROPIC_API_KEY`. Valor: la clave. Nunca la pegues en el código ni en un chat.

   **Fotos (opcional, gratis).** Crea una cuenta de desarrollador en unsplash.com/developers, crea una aplicación y guarda su *Access Key* igual, como secreto `UNSPLASH_ACCESS_KEY`. También vale una clave de Pexels como `PEXELS_API_KEY`. Cada noticia nueva llevará una foto de archivo con el crédito del fotógrafo. Sin esa clave las noticias salen sin foto.
3. **Publicar la web.** *Settings → Pages → Build and deployment*: Source «Deploy from a branch», rama `main`, carpeta `/ (root)`. La web quedará en `https://<tu-usuario>.github.io/dos-orillas/`.
4. **Probar.** *Actions → Actualizar noticias → Run workflow*. En el registro verás qué fuentes responden y qué noticias se publican.

## Ajustes opcionales

En *Settings → Secrets and variables → Actions → Variables*:

| Variable | Qué hace | Por defecto |
|---|---|---|
| `MODEL` | Modelo de Claude que redacta. `claude-opus-5-5` escribe mejor pero cuesta unas 40 veces más. | `claude-haiku-5-5` |
| `MAX_NEW` | Noticias nuevas como máximo en cada pasada de 15 minutos. | `2` |
| `MAX_PER_DAY` | Noticias redactadas como máximo en 24 horas (controla el gasto). | `30` |

Con Haiku y 30 noticias al día el gasto es de aproximadamente 1-2 € al mes.

Para añadir o quitar medios, edita `feeds.json` (`region`: `ES`, `LATAM` o el código del país: `CO`, `VE`, `PE`, `EC`, `AR`, `HN`, `BO`, `MX`, `CU`, `DO`, `PY`, `CL`).

## Ajustes de la web (`site.json`)

| Campo | Para qué sirve |
|---|---|
| `url` | Dirección pública de la web (cámbiala si pones dominio propio). |
| `owner`, `nif`, `email` | Datos del titular para el aviso legal y el correo de correcciones. |
| `whatsapp` | Enlace de invitación a tu canal de WhatsApp. Aparece un botón «Unirme al canal». |
| `newsletter` | Tu nombre de usuario en [Buttondown](https://buttondown.com) (gratis hasta 100 suscriptores). Aparece el formulario del boletín. |
| `goatcounter` | Tu código de [GoatCounter](https://www.goatcounter.com) para contar visitas sin cookies. |

Tras cambiar `site.json`, el proceso automático regenera las páginas en la siguiente pasada (o lánzalo a mano en Actions).

## Probar en local

```bash
npm install
DRY_RUN=1 node scripts/update.mjs                # solo muestra qué elegiría, sin gastar
ANTHROPIC_API_KEY=... node scripts/update.mjs     # redacta de verdad
node scripts/build.mjs                            # genera las páginas de cada noticia
npx serve .                                       # abre la web en http://localhost:3000
```
