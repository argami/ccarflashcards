/**
 * ccarf-sync — almacén de progreso para las flashcards CCAR-F.
 *
 * Dos verbos, ni un usuario:
 *   GET  /s/<code>            -> 200 {rev, ts, payload} | 404 {error:"empty"}
 *   PUT  /s/<code>  {rev,payload} -> 200 {rev, ts} | 409 {error:"conflict", rev}
 *
 * El mismo Worker sirve al RPG: basta con cambiar la letra del espacio de
 * claves (`/p/<code>`). Un código vale para las dos cosas, y las partidas
 * viven en claves distintas (s: mazo, p: mundo) sin pisarse. Los eventos del
 * RPG entran en Analytics Engine con el prefijo "rpg-" para no contaminar las
 * cifras de las flashcards.
 *
 * El código es la única credencial: 10 caracteres en base32 de Crockford.
 * La escritura es optimista (compare-and-swap sobre `rev`), así que dos
 * dispositivos que suben a la vez no se pisan: el segundo recibe 409, relee,
 * mergea y reintenta.
 *
 * Además registra un punto por operación en Analytics Engine para poder contar
 * cuánta gente usa el sync. Nunca se guarda el código en claro: solo su
 * sha256 truncado a 16 hex, que sirve para contar códigos distintos y nada más.
 *
 *   GET /stats?k=<STATS_KEY>  -> panel HTML (o JSON con &format=json)
 */

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,PUT,OPTIONS",
  "access-control-allow-headers": "content-type, x-dev",
  "access-control-max-age": "86400",
};

const CODE_RE = /^[0-9A-HJKMNP-TV-Z]{10}$/; // Crockford base32, sin I L O U
const MAX_BYTES = 256 * 1024;
const TTL_SECONDS = 60 * 60 * 24 * 180;      // 6 meses sin actividad
const DATASET = "ccarf_sync";

/**
 * Códigos que no cuentan en las estadísticas (los tuyos, los de prueba).
 * Solo el sha256 truncado: el código en claro no se guarda en ningún sitio.
 *   node -e "console.log(require('crypto').createHash('sha256').update('CZP2R3PEE2').digest('hex').slice(0,16))"
 */
const EXCLUDE = [
  "9d9bbb1b144fcf30", // CZP2R3PEE2 — el código del autor no cuenta
  "35fec6be1ac1fcd3", // DB1CARDS01 — prueba del paso a D1
  "5c410891410b8716", // TESTAE0001
  "ddfa09061b63b3df", // TESTSTATS1
  "61bdb3487ed81633", // ZZZZZZZZZZ
  "1d65bf29403e4fb1", // AAAAAAAAAA
  "7d86384b92803db8", // V9MDJ8YWQ4
  "ebde9c372863a10e", // ZE4RDXX4WG
  "30742a12005c2ff2", // DEVTEST001
  "103ac2d508c4e2f5", // 0NCQJTQGTV
  "d22d592846478efd", // BSGYK45YVC
  "c34c663e1e32a30c", // W3E6A1BJHN
  "df30102c45c1c6d3", // AAQHK6JW58
  "922b52a04188dafa", // BHGKRXY5BQ
  "f54764679dc98e87", // 7ZP35H3S56
  "848548f4bf4a8189", // DBNNC95XGV
  "d3bcff8e793a820b", // 6J078GQKB1
  "094cc872bb40aa60", // G7YP52M8Z4
  "2bd1f1386314659a", // prueba de navegador (código no apuntado)
  "c63b5730c2973133", // ZZQQ7W3K9M — prueba de contador
  "bc40d8b663da1477", // ZZQQ7W3K9N — prueba de contador
  "0e57598935fdaf03", // ZZQQ7W3K9P — prueba de país
];
/** El código del autor: excluido de las cifras, pero se lee aparte en el pie del panel. */
const OWN_CODE = "CZP2R3PEE2";

/* Las cifras de arriba son las de las flashcards: el RPG escribe en el mismo
   dataset con los eventos prefijados "rpg-", y sin este filtro sus jugadores
   se contaban como personas estudiando. */
const NOT_EXCLUDED =
  " AND blob2 NOT LIKE 'rpg-%'" +
  (EXCLUDE.length ? ` AND blob1 NOT IN (${EXCLUDE.map((h) => `'${h}'`).join(", ")})` : "");

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS,
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function hashCode(code) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return [...new Uint8Array(buf)]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Cuántas cartas llevan progreso real y cuántas respuestas hay en el mazo. */
function payloadShape(payload) {
  const cards = (payload && payload.cards) || {};
  let withProgress = 0;
  for (const id in cards) {
    const c = cards[id];
    if (c && (Number(c.ok) || 0) + (Number(c.bad) || 0) > 0) withProgress++;
  }
  const answers = (payload && payload.deck && payload.deck.answers) || {};
  return { withProgress, answers: Object.keys(answers).length };
}

/** Id aleatorio de navegador que manda el cliente (no identifica a nadie). */
const DEV_RE = /^[0-9a-f]{16}$/;
function countryOf(request) {
  const c = request.cf && request.cf.country;
  return typeof c === "string" && /^[A-Z]{2}$/.test(c) ? c : "";
}

function devOf(request) {
  const d = (request.headers.get("x-dev") || "").toLowerCase();
  return DEV_RE.test(d) ? d : "";
}

function log(env, ctx, h, kind, rev, payload, dev, country) {
  if (!env.AE) return;
  const shape = payloadShape(payload);
  try {
    env.AE.writeDataPoint({
      indexes: [h],
      // blob4 = país de la conexión (geo de Cloudflare). No es identidad, es
      // solo para poder decir "alguien desde México" sin adivinar.
      blobs: [h, kind, dev || "", country || ""],
      doubles: [rev, shape.withProgress, shape.answers],
    });
  } catch (e) {
    // la analítica nunca puede romper el sync
    console.warn("ae write failed", e && e.message);
  }
}

/* ---------------------------------------------------------------- /stats --- */

async function q(env, sql, ms = 8000) {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT}/analytics_engine/sql`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${env.CF_AE_TOKEN}` },
      body: sql,
      signal: AbortSignal.timeout(ms),
    }
  );
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`respuesta no JSON (${res.status}): ${text.slice(0, 200)}`);
  }
  if (!res.ok || body.errors) {
    throw new Error(JSON.stringify(body.errors || body).slice(0, 300));
  }
  return body.data || [];
}

/** Suma por día del máximo acumulado de cada código hasta ese día. */
function answersSeries(rows) {
  const perCode = new Map();
  for (const r of rows) {
    const day = String(r.day).slice(0, 10);
    if (!perCode.has(r.blob1)) perCode.set(r.blob1, []);
    perCode.get(r.blob1).push([day, Number(r.m) || 0]);
  }
  const totals = new Map();
  for (const days of perCode.values()) {
    days.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    let run = 0;
    for (const [day, m] of days) {
      if (m > run) run = m;
      totals.set(day, (totals.get(day) || 0) + run);
    }
  }
  return [...totals.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([day, answers]) => ({ day, answers }));
}

/* El propio código no cuenta en las estadísticas, pero conviene saber si sigue sincronizando. */
async function ownStatus(env) {
  if (!OWN_CODE) return null;
  try {
    const fila = await leerFila(env, "s", OWN_CODE);
    if (!fila) return { code: OWN_CODE, existe: false };
    const p = JSON.parse(fila.payload) || {};
    const shape = payloadShape(p);
    return {
      code: OWN_CODE,
      existe: true,
      excluido: EXCLUDE.includes(await hashCode(OWN_CODE)),
      rev: fila.rev ?? null,
      ts: fila.ts ?? null,
      cards: shape.withProgress,
      answers: shape.answers,
    };
  } catch (e) {
    return null;
  }
}

function haceCuanto(ts, lang) {
  const en = lang === "en";
  if (!ts) return en ? "no writes yet" : "sin escrituras";
  const m = Math.floor((Date.now() - ts) / 60000);
  const hhmm = new Date(ts).toISOString().slice(11, 16) + " UTC";
  const rel =
    m < 1 ? (en ? "less than a minute ago" : "hace menos de un minuto")
    : m < 60 ? (en ? `${m} min ago` : `hace ${m} min`)
    : m < 1440 ? (en ? `${Math.floor(m / 60)} h ago` : `hace ${Math.floor(m / 60)} h`)
    : (en ? `${Math.floor(m / 1440)} d ago` : `hace ${Math.floor(m / 1440)} d`);
  return `${hhmm} (${rel})`;
}

function ownLine(o, lang) {
  if (!o) return "";
  const en = lang === "en";
  const tu = en ? "you" : "tú";
  if (!o.existe) {
    return `<b>${tu}</b> · ${esc(o.code)} · ${en ? "no record yet" : "todavía sin registro"}`;
  }
  const nota = o.excluido
    ? (en ? "(kept out of the numbers)" : "(fuera de las cifras)")
    : (en ? "(counted in the numbers)" : "(está contando en las cifras)");
  const cartas = en ? "cards with progress" : "cartas con progreso";
  const resp = en ? "answers" : "respuestas";
  return `<b>${tu}</b> · ${esc(o.code)} · rev ${o.rev} · ${o.cards} ${cartas} · ` +
         `${o.answers} ${resp} · ${esc(haceCuanto(o.ts, lang))} ` +
         `<span style="color:#b0aa9c">${nota}</span>`;
}

function sinEpoch(v) {
  if (!v || String(v).startsWith("1970-01-01")) return null;
  return v;
}

/**
 * Cifras que la base sabe exactas.
 *
 * Analytics Engine guarda el flujo de eventos y no se puede borrar ni corregir:
 * un código de prueba queda ahí para siempre y hay que mantener una lista de
 * exclusiones. La tabla `mazos`, en cambio, es el estado de ahora mismo: filas
 * de verdad, borrables. Así que personas, progreso y respuestas se cuentan
 * aquí, y de AE solo se piden las series y lo que la base no guarda (curva
 * diaria, país, dispositivos, operaciones).
 *
 * Se filtra en JS y no en SQL porque EXCLUDE guarda hashes y la tabla el
 * código en claro: comparar exige calcular el sha256 de cada fila.
 */
async function cardsSql(env) {
  const db = baseDe(env, "s");
  if (!db) return null;
  try {
    const rs = await db.prepare("SELECT code, ts, payload FROM mazos").all();
    const filas = (rs && rs.results) || [];
    if (!filas.length) return null;
    const ahora = Date.now();
    const o = {
      codes: 0, with_progress: 0, answers: 0,
      online_2m: 0, active_1h: 0, active_7d: 0, active_30d: 0, last_seen: null,
    };
    let ultimo = 0;
    for (const f of filas) {
      if (EXCLUDE.includes(await hashCode(f.code))) continue;
      o.codes++;
      const ts = Number(f.ts) || 0;
      if (ts > ultimo) ultimo = ts;
      const hace = ahora - ts;
      if (hace <= 120e3) o.online_2m++;
      if (hace <= 3600e3) o.active_1h++;
      if (hace <= 7 * 86400e3) o.active_7d++;
      if (hace <= 30 * 86400e3) o.active_30d++;
      let p = null;
      try { p = JSON.parse(f.payload); } catch (e) { p = null; }
      if (p) {
        const sh = payloadShape(p);
        o.answers += sh.answers;
        if (sh.withProgress > 0) o.with_progress++;
      }
    }
    if (ultimo) o.last_seen = new Date(ultimo).toISOString().slice(0, 19).replace("T", " ");
    return o;
  } catch (e) {
    return null;
  }
}

async function stats(env, format, withCodes, lang) {
  const out = { errors: {}, lang: LANG_OK.includes(lang) ? lang : "es" };
  // D1 no tiene TTL: la poda por inactividad (180 dias) se aprovecha al abrir
  // el panel, que es cuando alguien mira de todos modos.
  out.podadas = await podar(env, "s");
  const safe = async (name, sql) => {
    try {
      return await q(env, sql);
    } catch (e) {
      out.errors[name] = String(e.message || e);
      return [];
    }
  };

  const totalsP = safe(
    "totals",
    `SELECT count(DISTINCT blob1) AS codes, count() AS events,
            min(timestamp) AS first_seen, max(timestamp) AS last_seen
       FROM ${DATASET} WHERE 1=1${NOT_EXCLUDED}`
  );
  const withProgressP = safe(
    "progress",
    `SELECT count(DISTINCT blob1) AS codes FROM ${DATASET}
       WHERE double2 > 0${NOT_EXCLUDED}`
  );
  // Un código cuenta como "usado en 2º dispositivo" solo si lo han tocado
  // dos ids de navegador distintos. Antes contaba cualquier lectura, y el
  // propio navegador que escribe lee antes de cada escritura: salía el 100 %.
  const onSecondDeviceP = safe(
    "devices",
    `SELECT count() AS codes FROM (
       SELECT blob1 FROM ${DATASET}
        WHERE blob3 != ''${NOT_EXCLUDED}
        GROUP BY blob1 HAVING count(DISTINCT blob3) >= 2
     )`
  );
  const answersNowP = safe(
    "answers",
    `SELECT sum(m) AS answers FROM (
       SELECT blob1, max(double3) AS m FROM ${DATASET}
        WHERE 1=1${NOT_EXCLUDED} GROUP BY blob1
     )`
  );
  // curva: respuestas guardadas al final de cada día. Analytics Engine no
  // admite funciones de ventana, así que el acumulado por código se hace aquí.
  const answerRowsP = safe(
    "answers_daily",
    `SELECT blob1, toDate(timestamp) AS day, max(double3) AS m
       FROM ${DATASET}
      WHERE blob2 IN ('new','push')${NOT_EXCLUDED}
      GROUP BY blob1, day ORDER BY day`
  );
  // "En línea": códigos que han escrito (no solo abierto) en los últimos 2 min.
  const onlineP = safe(
    "online",
    `SELECT count(DISTINCT blob1) AS codes FROM ${DATASET}
      WHERE blob2 IN ('new','push') AND timestamp > now() - INTERVAL '2' MINUTE${NOT_EXCLUDED}`
  );
  // Agregado por pais, nunca por codigo: el panel no lista identificadores.
  // Se colapsa cada codigo a su ultimo estado (max de cartas y respuestas) y
  // despues se cuenta por pais, para que un codigo no pese doble por escribir
  // cien veces.
  const perCountryP = safe(
    "by_country",
    `SELECT pais, count() AS codes, countIf(cartas > 0) AS con_progreso,
            sum(resp) AS respuestas, max(ultima) AS last
       FROM (
         SELECT blob1 AS h, argMax(blob4, timestamp) AS pais,
                max(double2) AS cartas, max(double3) AS resp, max(timestamp) AS ultima
           FROM ${DATASET} WHERE 1=1${NOT_EXCLUDED} GROUP BY blob1
       )
      GROUP BY pais ORDER BY codes DESC, respuestas DESC`
  );
  const active1hP = safe(
    "active1h",
    `SELECT count(DISTINCT blob1) AS codes FROM ${DATASET}
      WHERE timestamp > now() - INTERVAL '1' HOUR${NOT_EXCLUDED}`
  );
  const events1hP = safe(
    "events1h",
    `SELECT count() AS events FROM ${DATASET}
      WHERE timestamp > now() - INTERVAL '1' HOUR${NOT_EXCLUDED}`
  );
  const active7P = safe(
    "active7",
    `SELECT count(DISTINCT blob1) AS codes       FROM ${DATASET}
      WHERE timestamp > now() - INTERVAL '7' DAY${NOT_EXCLUDED}`
  );
  const active30P = safe(
    "active30",
    `SELECT count(DISTINCT blob1) AS codes       FROM ${DATASET}
      WHERE timestamp > now() - INTERVAL '30' DAY${NOT_EXCLUDED}`
  );
  const weeklyP = safe(
    "weekly",
    `SELECT toStartOfWeek(timestamp) AS week, count(DISTINCT blob1) AS codes
       FROM ${DATASET} WHERE blob2 = 'new'${NOT_EXCLUDED}
      GROUP BY week ORDER BY week`
  );
  const [totals, withProgress, onSecondDevice, answersNow, answerRows, online, byCountry, active1h, events1h, active7, active30, weekly] = await Promise.all([totalsP, withProgressP, onSecondDeviceP, answersNowP, answerRowsP, onlineP, perCountryP, active1hP, events1hP, active7P, active30P, weeklyP]);

  const n = (rows, key = "codes") => (rows[0] && Number(rows[0][key])) || 0;

  out.data = {
    codes: n(totals),
    events: n(totals, "events"),
    with_progress: n(withProgress),
    online_2m: n(online),
    active_1h: n(active1h),
    events_1h: n(events1h, "events"),
    pulled_elsewhere: n(onSecondDevice),
    answers: n(answersNow, "answers"),
    answers_daily: answersSeries(answerRows),
    active_7d: n(active7),
    active_30d: n(active30),
    first_seen: sinEpoch(totals[0] && totals[0].first_seen),
    last_seen: sinEpoch(totals[0] && totals[0].last_seen),
    weekly_new: weekly.map((r) => ({ week: r.week, codes: Number(r.codes) })),
    by_country: byCountry.map((r) => ({
      country: String(r.pais || "").trim() || "—",
      codes: Number(r.codes) || 0,
      with_progress: Number(r.con_progreso) || 0,
      answers: Number(r.respuestas) || 0,
      last: sinEpoch(r.last),
    })),
  };

  // lo que la base sabe exacto manda; AE solo rellena lo que no llega
  const db = await cardsSql(env);
  if (db) {
    for (const k of ["codes", "with_progress", "answers", "online_2m",
                     "active_1h", "active_7d", "active_30d"]) {
      out.data[k] = db[k];
    }
    if (db.last_seen) out.data.last_seen = db.last_seen;
    out.data.from_db = true;
  } else {
    out.data.from_db = false;
  }

  out.data.own = await ownStatus(env);

  if (format === "json") {
    if (withCodes) {
      out.codes_list = await safe(
        "codes_list",
        `SELECT blob1, count() AS n, count(DISTINCT blob3) AS devs,
                argMax(blob4, timestamp) AS country,
                min(timestamp) AS first, max(timestamp) AS last
           FROM ${DATASET} WHERE 1=1${NOT_EXCLUDED} GROUP BY blob1 ORDER BY first`
      );
    }
    return json(out, 200);
  }
  return html(out, env);
}

/** Código ISO de país → nombre, para que la tabla no sea un jeroglífico. */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]
  ));
}

/* ------------------------------------------------------------- idiomas --- */
/**
 * El panel se lee en español o en inglés: `?lang=en`. El español es lo de
 * siempre, así que es el valor por defecto.
 */
const LANG_OK = ["es", "en"];

const T = {
  sub:       ["códigos de sincronización", "sync codes"],
  subDb:     ["personas, progreso y respuestas contados en la base",
              "people, progress and answers counted in the database"],
  gPeople:   ["Personas y progreso", "People and progress"],
  gActive:   ["Activos", "Active"],
  gOps:      ["Operaciones", "Operations"],
  online:    ["En línea · 2 min", "Online · 2 min"],
  people:    ["Personas", "People"],
  progress:  ["Con progreso real", "Real progress"],
  device:    ["2º device", "2nd device"],
  answers:   ["Respondidas", "Saved answers"],
  h1:        ["1 h", "1 h"],
  d7:        ["7 días", "7 days"],
  d30:       ["30 días", "30 days"],
  total:     ["Total", "Total"],
  nOnline:   ["actualizado 2m", "updated last 2m"],
  nPeople:   ["códigos únicos", "unique codes"],
  nProgress: ["mín 1 respuesta", "min 1 answer"],
  nDevice:   ["varios dispositivos", "multiple devices"],
  nAnswers:  ["", ""],
  nActive:   ["R+W", "R+W"],
  nWeek:     ["esta semana", "this week"],
  nMonth:    ["este mes", "this month"],
  nOps1h:    ["R+W", "R+W"],
  nOpsAll:   ["R+W", "R+W"],
  week:      ["Códigos nuevos por semana", "New codes per week"],
  daily:     ["Respondidas por día", "Saved answers per day"],
  country:   ["Por país", "By country"],
  cCountry:  ["país", "country"],
  cCodes:    ["códigos", "codes"],
  cProg:     ["con progreso", "with progress"],
  cAns:      ["respuestas", "answers"],
  cLast:     ["última", "last"],
  first:     ["primero", "first"],
  last:      ["último", "last"],
  noData:    ["sin datos", "no data"],
  none:      ["ningún código sin excluir todavía — o todo el tráfico es tuyo y está en la lista de EXCLUDE",
              "no codes left after exclusions — or all the traffic is yours and sits in the EXCLUDE list"],
  you:       ["tú", "you"],
  notYet:    ["todavía sin registro", "no record yet"],
  outOf:     ["(fuera de las cifras)", "(kept out of the numbers)"],
  inNums:    ["(está contando en las cifras)", "(counted in the numbers)"],
  cards:     ["cartas con progreso", "cards with progress"],
  answersS:  ["respuestas", "answers"],
};

/** Código ISO → nombre del país. Intl viene con el runtime: no hace falta tabla. */
const NOMBRES = {};
function paisNombre(iso, lang) {
  const k = String(iso || "").toUpperCase();
  if (!k || k === "—") return "—";
  const loc = lang === "en" ? "en" : "es";
  try {
    if (!NOMBRES[loc]) NOMBRES[loc] = new Intl.DisplayNames([loc], { type: "region" });
    const nombre = NOMBRES[loc].of(k);
    if (nombre && nombre !== k) return nombre;
  } catch (e) {}
  return k;
}

function html(out, env) {
  const d = out.data || {};
  const errs = Object.entries(out.errors || {});
  const lang = out.lang || "es";

  // el titulo de tarjeta reserva dos lineas: 'Respuestas guardadas' parte en dos.
  const tr = (key) => {
    const p = T[key] || [key, key];
    return lang === "en" ? p[1] : p[0];
  };
  // en los titulos de grupo caben los dos en una linea
  const trL = (key) => tr(key);

  const card = (label, value, note) => `
    <div class="card"><div class="k">${label}</div>
      <div class="v">${esc(value)}</div><div class="n">${note || ""}</div></div>`;

  const maxW = Math.max(1, ...(d.weekly_new || []).map((w) => w.codes));
  const bars = (d.weekly_new || [])
    .map(
      (w) => `<tr><td>${esc(String(w.week).slice(0, 10))}</td>
        <td><span class="bar" style="width:${Math.round((w.codes / maxW) * 100)}%"></span></td>
        <td class="num">${esc(w.codes)}</td></tr>`
    )
    .join("");

  const answerRows = d.answers_daily || [];
  const maxA = Math.max(1, ...answerRows.map((r) => r.answers));
  const answerBars = answerRows.length
    ? `<h2 style="font:600 13px/1.4 ui-monospace,monospace;letter-spacing:.06em;
         text-transform:uppercase;color:#8a8578;margin:26px 0 8px">${trL("daily")}</h2>
       <table>${answerRows
         .map(
           (r) => `<tr><td>${esc(r.day)}</td>
        <td><span class="bar" style="width:${Math.round((r.answers / maxA) * 100)}%"></span></td>
        <td class="num">${esc(r.answers)}</td></tr>`
         )
         .join("")}</table>`
    : "";

  const enlace = (code, texto) =>
    `<a${code === lang ? ' class="on"' : ""} href="?k=${encodeURIComponent(env.STATS_KEY || "")}&lang=${code}">${texto}</a>`;

  return new Response(
    `<!doctype html><meta charset="utf-8"><title>CCAR-F sync · stats</title>
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="refresh" content="60">
<style>
 :root{color-scheme:light dark}
 body{font:15px/1.5 ui-sans-serif,system-ui,-apple-system,sans-serif;
      margin:0 auto;padding:28px;max-width:900px;
      background:#f6f4ef;color:#1a2b47}
 header{display:flex;align-items:baseline;justify-content:space-between;gap:14px}
 h1{font:600 20px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;margin:0 0 4px}
 .lang{display:flex;gap:10px;font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;
       letter-spacing:.12em;white-space:nowrap}
 .lang a{color:#8a8578;text-decoration:none;padding-bottom:3px;border-bottom:1px solid transparent}
 .lang a.on{color:#1a2b47;border-bottom-color:#c8412f}
 .sub{color:#6b6b6b;font-size:13px;margin-bottom:22px}
 .grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:26px}
 @media(max-width:780px){ .grid{grid-template-columns:repeat(3,minmax(0,1fr))} }
 @media(max-width:520px){ .grid{grid-template-columns:repeat(2,minmax(0,1fr))} }
 .fila{display:grid;grid-template-columns:3fr 2fr;gap:12px;align-items:start}
 .fila .grid{grid-template-columns:repeat(3,minmax(0,1fr))}
 .fila .grid.dos{grid-template-columns:repeat(2,minmax(0,1fr))}
 @media(max-width:780px){ .fila{grid-template-columns:1fr} }
 .card{background:#fffefb;border:1px solid #e2ddd2;border-radius:10px;padding:14px 16px}
 .k{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#8a8578;
    min-height:2.6em;display:-webkit-box;-webkit-box-orient:vertical;
    -webkit-line-clamp:2;overflow:hidden}
 .grupo{font:600 12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;
        letter-spacing:.12em;text-transform:uppercase;color:#8a8578;
        margin:0 0 9px;display:flex;align-items:center;gap:10px}
 .grupo:after{content:"";flex:1;height:1px;background:#e2ddd2}
 .v{font:600 30px/1.1 ui-monospace,SFMono-Regular,Menlo,monospace;margin:6px 0 2px;white-space:nowrap}
 .n{font-size:12px;color:#8a8578}
 table{border-collapse:collapse;width:100%;max-width:640px}
 td{padding:5px 10px 5px 0;font-size:13px;border-bottom:1px solid #eee9df}
 .num{text-align:right;font-variant-numeric:tabular-nums}
 .bar{display:block;height:9px;background:#c8412f;border-radius:5px;min-width:2px}
 .err{margin-top:20px;padding:10px 12px;border-left:3px solid #c8412f;background:#fdf0ee;
      font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap}
 @media (prefers-color-scheme:dark){
   body{background:#121418;color:#dfe7f5}
   .card{background:#191c21;border-color:#2b3038}
   .k,.n,.sub{color:#8b94a5} td{border-color:#242a31}
   .lang a.on{color:#dfe7f5}
   .bar{background:#e8736a} .err{background:#241f14;border-color:#e8736a;color:#e6c48a}
 }
</style>
<header>
  <h1>CCAR-F sync</h1>
  <nav class="lang">${enlace("es", "ES")}${enlace("en", "EN")}</nav>
</header>
<div class="sub">${trL("sub")}${
  d.from_db ? ` · ${trL("subDb")}` : ` · <code>${DATASET}</code>`
}</div>
  <div class="grupo">${trL("gPeople")}</div>
  <div class="grid">
    ${card(tr("online"), d.online_2m ?? "—", tr("nOnline"))}
    ${card(tr("people"), d.codes ?? "—", tr("nPeople"))}
    ${card(tr("progress"), d.with_progress ?? "—", tr("nProgress"))}
    ${card(tr("device"), d.pulled_elsewhere ?? "—", tr("nDevice"))}
    ${card(tr("answers"), d.answers ?? "—", tr("nAnswers"))}
  </div>
  <div class="fila">
    <div>
      <div class="grupo">${trL("gActive")}</div>
      <div class="grid">
        ${card(tr("h1"), d.active_1h ?? "—", tr("nActive"))}
        ${card(tr("d7"), d.active_7d ?? "—", tr("nWeek"))}
        ${card(tr("d30"), d.active_30d ?? "—", tr("nMonth"))}
      </div>
    </div>
    <div>
      <div class="grupo">${trL("gOps")}</div>
      <div class="grid dos">
        ${card(tr("h1"), d.events_1h ?? "—", tr("nOps1h"))}
        ${card(tr("total"), d.events ?? "—", tr("nOpsAll"))}
      </div>
    </div>
  </div>
${
  bars
    ? `<h2 style="font:600 13px/1.4 ui-monospace,monospace;letter-spacing:.06em;
        text-transform:uppercase;color:#8a8578;margin:0 0 8px">${trL("week")}</h2>
       <table>${bars}</table>`
    : ""
}
${
  (d.by_country || []).length
    ? `<h2 style="font:600 13px/1.4 ui-monospace,monospace;letter-spacing:.06em;
         text-transform:uppercase;color:#8a8578;margin:26px 0 8px">${trL("country")}</h2>
       <table><tr><td>${trL("cCountry")}</td><td class="num">${trL("cCodes")}</td>
         <td class="num">${trL("cProg")}</td><td class="num">${trL("cAns")}</td>
         <td>${trL("cLast")}</td></tr>
       ${d.by_country
         .map(
           (r) => `<tr><td>${esc(paisNombre(r.country, lang))}</td>
        <td class="num">${esc(r.codes)}</td><td class="num">${esc(r.with_progress)}</td>
        <td class="num">${esc(r.answers)}</td><td>${esc(String(r.last || "—").slice(5, 16))}</td></tr>`
         )
         .join("")}</table>`
    : ""
}
${answerBars}
<div class="sub" style="margin-top:18px;border-top:1px solid #e2ddd2;padding-top:12px">
  ${ownLine(d.own, lang) || ""}
</div>
<div class="sub" style="margin-top:10px">
  ${
    d.codes
      ? `${trL("first")}: ${esc(d.first_seen || T.noData[lang === "en" ? 1 : 0])} · ` +
        `${trL("last")}: ${esc(d.last_seen || T.noData[lang === "en" ? 1 : 0])}`
      : trL("none")
  }
</div>
${errs.length ? `<div class="err">${esc(errs.map(([k, v]) => `${k}: ${v}`).join("\n"))}</div>` : ""}`,
    {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-robots-tag": "noindex",
      },
    }
  );
}

/* --------------------------------------------------------------- /reino --- */
/**
 * Presencia: una sala por dominio, una por zona. Se entra con un WebSocket y
 * el objeto solo reenvía posiciones a los demás. No toca KV, no escribe
 * analítica y no guarda el código de nadie: al salir el último, se duerme.
 *
 *   GET /reino/<zona>  (Upgrade: websocket)   -> 101
 *     ?n=nombre&p=personaje&a=altura&px=&pz=&r=&hp=&lvl=
 *   mensajes del cliente: {"t":"pos","px":..,"pz":..,"r":..,"hp":..,"lvl":..}
 *   mensajes del servidor: {"t":"join"|"pos"|"bye", id, nombre, personaje, ...}
 * Los ids son efímeros (8 hex por conexión): dos desconocidos se ven sin
 * saber nada el uno del otro salvo el nombre que hayan escrito.
 */
export class Reino {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  /** La conexión más nueva de cada código es la que cuenta. Así dos pestañas
   *  abiertas no se pelean ni pintan dos veces al mismo jugador. */
  activo(ws) {
    const a = ws.deserializeAttachment() || {};
    if (!a.id) return true;
    let max = -1;
    for (const w of this.state.getWebSockets()) {
      const b = w.deserializeAttachment() || {};
      if (b.id === a.id && (b.born || 0) > max) max = b.born || 0;
    }
    return (a.born || 0) >= max;
  }

  /** Socket más reciente de un id (el que manda). */
  sock(id) {
    let best = null, born = -1;
    for (const ws of this.state.getWebSockets()) {
      const a = ws.deserializeAttachment() || {};
      if (a.id === id && (a.born || 0) > born) { born = a.born || 0; best = ws; }
    }
    return best;
  }

  /** Estado de los duelos. Vive en memoria: un duelo dura menos que la
   *  hibernación del objeto, y si se pierde, el cliente solo ve "sin duelo". */
  duelos() {
    if (!this._d) this._d = new Map();
    return this._d;
  }

  /** Daño de una ronda y vida resultante. Acierto pega 10 al rival; fallo
   *  cuesta 5 a uno mismo. Lo decide el servidor, no el cliente. */
  ronda(duelo, r, ok) {
    if (!duelo.ok[r]) duelo.ok[r] = {};
    duelo.ok[r][ok.id] = ok.acierto ? 1 : 0;
    const [h, g] = [duelo.host, duelo.guest];
    if (duelo.ok[r][h] === undefined || duelo.ok[r][g] === undefined) return null;
    const ah = duelo.ok[r][h], ag = duelo.ok[r][g];
    if (ah) duelo.vida[g] -= 10;
    else duelo.vida[h] -= 5;
    if (ag) duelo.vida[h] -= 10;
    else duelo.vida[g] -= 5;
    duelo.vida[h] = Math.max(0, duelo.vida[h]);
    duelo.vida[g] = Math.max(0, duelo.vida[g]);
    return { r, host: ah, guest: ag, vida: { ...duelo.vida } };
  }

  difundir(msg, excepto) {
    const s = typeof msg === "string" ? msg : JSON.stringify(msg);
    for (const ws of this.state.getWebSockets()) {
      if (ws === excepto) continue;
      try {
        ws.send(s);
      } catch (e) {}
    }
  }

  async fetch(request) {
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return json({ en_la_zona: this.state.getWebSockets().length });
    }
    const url = new URL(request.url);
    const q = (k, max) => String(url.searchParams.get(k) || "").slice(0, max);
    const num = (k, def) => {
      const v = Number(url.searchParams.get(k));
      return Number.isFinite(v) ? v : def;
    };

    const [client, server] = Object.values(new WebSocketPair());
    this.state.acceptWebSocket(server);

    // El id sale del código cuando lo hay: la misma persona en dos pestañas
    // (o recargando) es un solo avatar, no dos. Sin código, uno efímero.
    const codigo = q("c", 12).toUpperCase();
    const id = CODE_RE.test(codigo)
      ? (await hashCode(codigo)).slice(0, 8)
      : crypto.randomUUID().replace(/-/g, "").slice(0, 8);
    const yo = {
      id,
      born: Date.now() * 1000 + Math.floor(Math.random() * 999),
      nombre: q("n", 18) || "errante",
      personaje: q("p", 12) || "knight",
      altura: q("a", 6) || "medio",
      px: num("px", 0),
      pz: num("pz", 0),
      r: num("r", 0),
      hp: num("hp", 0),
      lvl: num("lvl", 1),
    };
    server.serializeAttachment(yo);

    try {
      server.send(JSON.stringify({ t: "yo", id }));
    } catch (e) {}

    // quien llega recibe la lista de los que ya están
    for (const ws of this.state.getWebSockets()) {
      if (ws === server) continue;
      const a = ws.deserializeAttachment();
      if (a && a.id) {
        try {
          server.send(JSON.stringify({ t: "join", ...a }));
        } catch (e) {}
      }
    }
    // y los demás se enteran de que llegó
    this.difundir({ t: "join", ...yo }, server);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    let d;
    try {
      d = JSON.parse(raw);
    } catch (e) {
      return;
    }
    const a = ws.deserializeAttachment() || {};
    if (!a.id || !d) return;
    if (d.t !== "pos") return this.dueloMsg(ws, a, d);

    const px = Number(d.px), pz = Number(d.pz);
    if (!Number.isFinite(px) || !Number.isFinite(pz)) return;
    const r = Number(d.r) || 0, hp = Number(d.hp) || 0, lvl = Number(d.lvl) || 1;

    ws.serializeAttachment({ ...a, px, pz, r, hp, lvl });
    if (!this.activo(ws)) return;      // pestaña vieja del mismo código: no habla
    this.difundir({ t: "pos", id: a.id, px, pz, r, hp, lvl }, ws);
  }

  /** Retos, respuestas y resultado. El servidor lleva la cuenta de la vida:
   *  el premio en EXP lo paga él, así que no se puede falsear desde el cliente. */
  dueloMsg(ws, a, d) {
    const aId = String(d.to || "").slice(0, 12);
    if (d.t === "reto") {
      if (!aId || aId === a.id) return;
      const dst = this.sock(aId);
      if (!dst) return;
      try { dst.send(JSON.stringify({ t: "reto", de: a.id, nombre: a.nombre })); } catch (e) {}
      return;
    }
    if (d.t === "acepta") {
      const host = this.sock(aId);
      if (!host || aId === a.id) return;
      const ha = host.deserializeAttachment() || {};
      const id = crypto.randomUUID().slice(0, 8);
      const duelo = {
        id, host: aId, guest: a.id, ronda: 0, ok: {},
        vida: { [aId]: 100, [a.id]: 100 },
        nombres: { [aId]: ha.nombre || "rival", [a.id]: a.nombre || "rival" },
        seed: Math.floor(Math.random() * 1e9),
      };
      this.duelos().set(id, duelo);
      const msg = { t: "duelo", d: id, seed: duelo.seed, host: duelo.host, guest: duelo.guest,
                    rondas: 5, nombres: duelo.nombres, vida: duelo.vida };
      for (const s2 of [host, this.sock(a.id)]) {
        if (s2) try { s2.send(JSON.stringify(msg)); } catch (e) {}
      }
      return;
    }
    if (d.t === "resp" || d.t === "timeout") {
      const duelo = this.duelos().get(String(d.d || ""));
      if (!duelo || duelo.fin) return;
      const r = Number(d.r);
      if (!Number.isFinite(r) || r !== duelo.ronda) return;
      const res = this.ronda(duelo, r, { id: a.id, acierto: d.t === "resp" && d.ok === 1 });
      if (!res) return;                        // falta el otro; se espera su respuesta
      const [h, g] = [duelo.host, duelo.guest];
      const fin = duelo.vida[h] <= 0 || duelo.vida[g] <= 0 || r >= 4;
      const out = { t: "ronda", d: duelo.id, ...res, ronda: r };
      if (fin) {
        duelo.fin = true;
        const ganador = duelo.vida[h] === duelo.vida[g] ? "empate"
          : duelo.vida[h] > duelo.vida[g] ? h : g;
        out.fin = { ganador, vida: { ...duelo.vida }, exp: 60, coins: 5 };
        this.duelos().delete(duelo.id);
      } else {
        duelo.ronda = r + 1;
      }
      this.difundirDuello(out, [h, g]);
      return;
    }
  }

  difundirDuello(msg, ids) {
    const s = JSON.stringify(msg);
    for (const id of ids) {
      const ws = this.sock(id);
      if (ws) try { ws.send(s); } catch (e) {}
    }
  }

  olvidar(ws) {
    const a = ws.deserializeAttachment() || {};
    if (!a.id) return;
    for (const w of this.state.getWebSockets()) {
      if (w === ws) continue;
      const b = w.deserializeAttachment() || {};
      if (b.id === a.id) return;       // esa persona sigue dentro por otra pestaña
    }
    this.difundir({ t: "bye", id: a.id }, ws);
  }

  async webSocketClose(ws, code, reason) {
    this.olvidar(ws);
    try {
      ws.close(code === 1005 ? 1000 : code, reason);
    } catch (e) {}
  }

  async webSocketError(ws) {
    this.olvidar(ws);
  }
}

/* ------------------------------------------------------------------ main --- */

/* ------------------------------------------------------------------ D1 --- */
/* Los dos espacios de claves viven en SQLite, cada uno en su propia base:
 *
 *   p:  partidas del RPG   -> D1 ccarf-rpg    (tabla partidas)
 *   s:  mazos flashcards   -> D1 ccarf-cards  (tabla mazos)
 *
 * Dos bases separadas a proposito: cada una tiene su cupo (100.000 filas
 * escritas al dia en el plan gratuito), su propio time travel de 7 dias y su
 * propia poda. Una limpieza agresiva del RPG no puede llevarse por delante los
 * mazos, y las cifras de escritura se leen sin mezclarse.
 *
 * Mientras dura la mudanza se sigue leyendo KV si la fila no existe todavia, y
 * lo que se sirve desde ahi se copia a D1 en el acto.
 */

const ESQL = {
  p: {
    leer: "SELECT rev, ts, payload FROM partidas WHERE code = ?",
    insert: "INSERT INTO partidas(code, rev, ts, payload) VALUES(?1, 1, ?2, ?3)",
    update: "UPDATE partidas SET rev = rev + 1, ts = ?1, payload = ?2 WHERE code = ?3 AND rev = ?4",
    copiar: "INSERT INTO partidas(code, rev, ts, payload) VALUES(?1, ?2, ?3, ?4) ON CONFLICT(code) DO NOTHING",
    copiarGana: "INSERT INTO partidas(code, rev, ts, payload) VALUES(?1, ?2, ?3, ?4) " +
      "ON CONFLICT(code) DO UPDATE SET rev = excluded.rev, ts = excluded.ts, payload = excluded.payload " +
      "WHERE excluded.rev > partidas.rev",
    podarViejos: "DELETE FROM partidas WHERE ts < ?1",
  },
  s: {
    leer: "SELECT rev, ts, payload FROM mazos WHERE code = ?",
    insert: "INSERT INTO mazos(code, rev, ts, payload) VALUES(?1, 1, ?2, ?3)",
    update: "UPDATE mazos SET rev = rev + 1, ts = ?1, payload = ?2 WHERE code = ?3 AND rev = ?4",
    copiar: "INSERT INTO mazos(code, rev, ts, payload) VALUES(?1, ?2, ?3, ?4) ON CONFLICT(code) DO NOTHING",
    copiarGana: "INSERT INTO mazos(code, rev, ts, payload) VALUES(?1, ?2, ?3, ?4) " +
      "ON CONFLICT(code) DO UPDATE SET rev = excluded.rev, ts = excluded.ts, payload = excluded.payload " +
      "WHERE excluded.rev > mazos.rev",
    podarViejos: "DELETE FROM mazos WHERE ts < ?1",
  },
};
let dbns = null;
function baseDe(env, ns) {
  if (!dbns) dbns = { p: env.RPG_DB, s: env.CARDS_DB };
  return dbns[ns] || null;
}
/** KV solo se mira como respaldo de la mudanza, y solo si se pide. */
async function deKV(env, ns, code) {
  if (!env.CCARF_KV) return null;
  try {
    const o = await env.CCARF_KV.get(ns + ":" + code, { type: "json" });
    if (!o || typeof o.rev !== "number" || o.rev < 1) return null;
    return { rev: o.rev, ts: Number(o.ts) || 0, payload: JSON.stringify(o.payload) };
  } catch (e) {
    return null;
  }
}

async function leerFila(env, ns, code, mirarKV = true) {
  const db = baseDe(env, ns);
  if (db) {
    const fila = await db.prepare(ESQL[ns].leer).bind(code).first();
    if (fila) return fila;
  }
  if (!mirarKV) return null;
  // respaldo: existe en el KV viejo, se trae y se deja ya copiado en D1
  const vieja = await deKV(env, ns, code);
  if (!vieja) return null;
  if (db) {
    try {
      await db.prepare(ESQL[ns].copiar).bind(code, vieja.rev, vieja.ts, vieja.payload).run();
    } catch (e) {}
  }
  return vieja;
}

/** GET y PUT sobre la tabla del espacio de claves `ns` ('s' o 'p'). */
async function storeD1(ns, request, env, ctx, code) {
  const db = baseDe(env, ns);
  if (!db) return json({ error: "sin almacen" }, 503);
  const sql = ESQL[ns];
  const pre = ns === "s" ? "" : "rpg-";   // prefijo de los eventos de analitica

  if (request.method === "GET") {
    const fila = await leerFila(env, ns, code);
    if (!fila) return json({ error: "empty" }, 404);
    let payload = null;
    try { payload = JSON.parse(fila.payload); } catch (e) {}
    const h = await hashCode(code);
    log(env, ctx, h, pre + "pull", fila.rev, payload, devOf(request), countryOf(request));
    return new Response(JSON.stringify({ rev: fila.rev, ts: fila.ts, payload }), {
      headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  }

  if (request.method === "PUT") {
    const text = await request.text();
    if (text.length > MAX_BYTES) return json({ error: "too big" }, 413);
    let body;
    try { body = JSON.parse(text); } catch (e) { return json({ error: "bad json" }, 400); }
    if (!body || typeof body !== "object" || !body.payload) {
      return json({ error: "missing payload" }, 400);
    }

    const rev = Number.isInteger(body.rev) ? body.rev : -1;
    const fila = await leerFila(env, ns, code);
    const currentRev = fila && Number.isInteger(fila.rev) ? fila.rev : 0;
    if (rev !== currentRev) return json({ error: "conflict", rev: currentRev }, 409);

    const texto = JSON.stringify(body.payload);
    const ts = Date.now();
    let nuevoRev;
    if (fila) {
      const r = await db.prepare(sql.update).bind(ts, texto, code, currentRev).run();
      if (!r.meta || r.meta.changes !== 1) {           // alguien escribio entre medias
        const otra = await db.prepare(sql.leer).bind(code).first();
        return json({ error: "conflict", rev: otra ? otra.rev : 0 }, 409);
      }
      nuevoRev = currentRev + 1;
    } else {
      try {
        await db.prepare(sql.insert).bind(code, ts, texto).run();
      } catch (e) {
        const otra = await db.prepare(sql.leer).bind(code).first();
        return json({ error: "conflict", rev: otra ? otra.rev : 0 }, 409);
      }
      nuevoRev = 1;
    }

    const h = await hashCode(code);
    log(env, ctx, h, pre + (currentRev === 0 ? "new" : "push"), nuevoRev, body.payload,
        devOf(request), countryOf(request));
    return json({ rev: nuevoRev, ts });
  }

  return json({ error: "method not allowed" }, 405);
}

/** Poda por inactividad: D1 no tiene TTL, así que se borra a mano. */
async function podar(env, ns, dias = 180) {
  const db = baseDe(env, ns);
  if (!db) return 0;
  try {
    const r = await db.prepare(ESQL[ns].podarViejos).bind(Date.now() - dias * 86400000).run();
    return (r.meta && r.meta.changes) || 0;
  } catch (e) {
    return 0;
  }
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }

    const url = new URL(request.url);
    const parts = url.pathname.split("/").filter(Boolean);

    if (parts.length === 1 && parts[0] === "stats") {
      const key = url.searchParams.get("k") || "";
      if (!env.STATS_KEY || key !== env.STATS_KEY) {
        return new Response("not found", { status: 404 });
      }
      if (!env.CF_AE_TOKEN || !env.CF_ACCOUNT) {
        return new Response(
          "Falta configurar el token: npx wrangler secret put CF_AE_TOKEN (y CF_ACCOUNT en wrangler.toml)",
          { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } }
        );
      }
      return stats(env, url.searchParams.get("format"),
        url.searchParams.get("codes") === "1", url.searchParams.get("lang"));
    }

    // presencia del RPG: una sala por zona, sin tocar KV
    if (parts[0] === "reino" && parts.length <= 2) {
      if (!env.REINO) return json({ error: "sin presencia" }, 503);
      // una sola sala para todo el mundo: con una por dominio dos amigos
      // podían estar a un paso y no verse nunca
      return env.REINO.get(env.REINO.idFromName("mundo")).fetch(request);
    }

    /* Mudanza: /copiar trae del KV viejo lo que falte en D1 y /podar borra el
       KV ya copiado. Valen para los dos espacios: ?ns=s (mazos) o ?ns=p (RPG). */
    if (parts.length === 1 && (parts[0] === "copiar" || parts[0] === "podar")) {
      if (!env.STATS_KEY || url.searchParams.get("k") !== env.STATS_KEY) {
        return json({ error: "not found" }, 404);
      }
      const ns = url.searchParams.get("ns") === "s" ? "s" : "p";
      const db = baseDe(env, ns);
      if (!db) return json({ error: "sin D1", ns }, 503);
      if (!env.CCARF_KV) return json({ error: "sin KV viejo", ns }, 503);
      const seco = url.searchParams.get("dry") === "1";
      const prefijo = ns + ":";
      try {
        let cursor;
        let listadas = 0, copiadas = 0, saltadas = 0, borradas = 0, sinTocar = 0;
        for (;;) {
          const page = await env.CCARF_KV.list({ prefix: prefijo, cursor });
          for (const k of page.keys) {
            listadas++;
            const code = k.name.slice(prefijo.length);
            const body = await env.CCARF_KV.get(k.name, { type: "json" });
            if (!body || typeof body.rev !== "number") { sinTocar++; continue; }
            const fila = await db.prepare(ESQL[ns].leer).bind(code).first();
            const alDia = fila && Number.isInteger(fila.rev) && fila.rev >= body.rev;
            if (!alDia) {
              if (!seco) {
                await db.prepare(ESQL[ns].copiarGana)
                  .bind(code, body.rev, Number(body.ts) || 0, JSON.stringify(body.payload)).run();
              }
              copiadas++;
            } else {
              saltadas++;
            }
            // la poda nunca copia: si el KV manda, se queda donde esta
            if (parts[0] === "podar" && alDia && !seco) {
              await env.CCARF_KV.delete(k.name);
              borradas++;
            }
          }
          if (page.list_complete) break;
          cursor = page.cursor;
        }
        return json({ ns, seco, listadas, copiadas, saltadas, borradas, sinTocar });
      } catch (e) {
        return json({ error: String((e && e.message) || e), ns, paso: parts[0] }, 500);
      }
    }

    // dos espacios de claves: s: = mazo de flashcards, p: = partida del RPG
    if (parts.length !== 2 || (parts[0] !== "s" && parts[0] !== "p")) {
      return json({ error: "not found" }, 404);
    }

    const ns = parts[0];
    const code = parts[1].toUpperCase();
    if (!CODE_RE.test(code)) return json({ error: "bad code" }, 400);
    const key = ns + ":" + code;

    // los dos espacios de claves viven en su propia base D1
    if ((ns === "p" && env.RPG_DB) || (ns === "s" && env.CARDS_DB)) {
      return storeD1(ns, request, env, ctx, code);
    }

    // respaldo: KV, solo si la base D1 de ese espacio no esta configurada
    const kv = ns === "s" ? env.CCARF_KV : (env.CCARF_RPG_KV || env.CCARF_KV);
    const viejo = ns === "p" ? env.CCARF_KV : null;   // solo mientras dura la mudanza
    if (!kv) return json({ error: "sin almacen rpg" }, 503);

    // lee de los dos y se queda con la revision mas alta: el dia que la copia
    // a medias deje una copia vieja en el namespace nuevo, esta no gana
    const leerLosDos = async () => {
      const [a, b] = await Promise.all([
        kv.get(key, { type: "json" }).catch(() => null),
        viejo ? viejo.get(key, { type: "json" }).catch(() => null) : null,
      ]);
      const ra = a && Number.isInteger(a.rev) ? a.rev : -1;
      const rb = b && Number.isInteger(b.rev) ? b.rev : -1;
      return rb > ra ? { crudo: b, rev: rb } : { crudo: a, rev: ra };
    };

    if (request.method === "GET") {
      const { crudo } = await leerLosDos();
      if (crudo === null || crudo === undefined) return json({ error: "empty" }, 404);
      const raw = JSON.stringify(crudo);
      let parsed = null;
      try {
        parsed = JSON.parse(raw);
      } catch {}
      const h = await hashCode(code);
      log(env, ctx, h, ns === "s" ? "pull" : "rpg-pull", parsed ? parsed.rev : 0,
          parsed && parsed.payload, devOf(request), countryOf(request));
      return new Response(raw, {
        headers: {
          ...CORS,
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
        },
      });
    }

    if (request.method === "PUT") {
      const text = await request.text();
      if (text.length > MAX_BYTES) return json({ error: "too big" }, 413);

      let body;
      try {
        body = JSON.parse(text);
      } catch {
        return json({ error: "bad json" }, 400);
      }
      if (!body || typeof body !== "object" || !body.payload) {
        return json({ error: "missing payload" }, 400);
      }

      const rev = Number.isInteger(body.rev) ? body.rev : -1;
      const { rev: revVisto } = await leerLosDos();
      const currentRev = revVisto > 0 ? revVisto : 0;
      if (rev !== currentRev) return json({ error: "conflict", rev: currentRev }, 409);

      const next = { rev: currentRev + 1, ts: Date.now(), payload: body.payload };
      try {
        await kv.put(key, JSON.stringify(next), { expirationTtl: TTL_SECONDS });
      } catch (e) {
        // cuota diaria de escrituras agotada: se intenta en el namespace viejo y,
        // si tampoco, se avisa para que el cliente reintente mas tarde
        try {
          if (!viejo) throw e;
          await viejo.put(key, JSON.stringify(next), { expirationTtl: TTL_SECONDS });
        } catch (e2) {
          return json({ error: "sin cuota de escritura, reintenta luego" }, 503);
        }
      }

      const h = await hashCode(code);
      const kind = currentRev === 0 ? "new" : "push";
      log(env, ctx, h, ns === "s" ? kind : "rpg-" + kind, next.rev, body.payload,
          devOf(request), countryOf(request));

      return json({ rev: next.rev, ts: next.ts });
    }

    return json({ error: "method not allowed" }, 405);
  },
};
