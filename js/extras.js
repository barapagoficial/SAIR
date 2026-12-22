import { chatInput, esErrorTablaInexistente } from "./comunidad.js";
import { app } from "./estado.js";
import { confirmarSAIR, escapeHtml, getGeminiModel, openModal, reemplazarUserEnTexto, showToast } from "./nucleo.js";
import { historiaEnPantalla, htmlVacioHistoria, mostrarSeccionHistoria, pieHistoria, pintarIndiceHistoria } from "./historia.js";
import { actualizarEstadoBotonEnviar } from "./chat.js";
const INTRO_LIMPIEZA_MS = 2600;
export function forzarRepintado() {
  try {
    requestAnimationFrame(() => {
      document.body.style.opacity = "0.999";
      requestAnimationFrame(() => {
        document.body.style.opacity = "";
      });
    });
  } catch (e) {
  }
}
const LOREBOOK_LOCAL_PREFIX = "sair1_lorebook_";
const LOREBOOK_MAX_ENTRADAS = 60;
const LOREBOOK_MAX_CARACTERES_PROMPT = 4e3;
const LOREBOOK_MENSAJES_ESCANEADOS = 6;
const lore = { personajeId: null, entradas: [], enNube: true, editandoId: null };
export function normalizarParaBuscar(t) {
  return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}
function clavesDeTexto(t) {
  return [...new Set(String(t || "").split(",").map((c) => c.trim()).filter((c) => c.length >= 2))].slice(0, 20);
}
function leerLorebookLocal(personajeId) {
  try {
    const d = JSON.parse(localStorage.getItem(LOREBOOK_LOCAL_PREFIX + personajeId) || "[]");
    return Array.isArray(d) ? d : [];
  } catch {
    return [];
  }
}
function guardarLorebookLocal(personajeId, entradas) {
  try {
    localStorage.setItem(LOREBOOK_LOCAL_PREFIX + personajeId, JSON.stringify(entradas));
  } catch {
    throw new Error("No hay espacio en este dispositivo para guardarla");
  }
}
export async function cargarLorebook(personajeId) {
  lore.personajeId = personajeId;
  lore.entradas = [];
  if (!personajeId || !app.currentUser) return;
  if (lore.enNube) {
    const { data, error } = await app.sbClient.from("lorebook_entradas").select("id,nombre,claves,contenido,siempre,activa,creado_en").eq("user_id", app.currentUser.id).eq("personaje_id", personajeId).order("creado_en", { ascending: true });
    if (lore.personajeId !== personajeId) return;
    if (!error) {
      lore.entradas = data || [];
      return;
    }
    if (esErrorTablaInexistente(error)) lore.enNube = false;
    else console.warn("⚠️ No se pudo cargar el Lorebook:", error.message);
  }
  lore.entradas = leerLorebookLocal(personajeId);
}
function entradasLorebookActivas(mensajes, nuevoMensaje) {
  const activas = lore.entradas.filter((e) => e.activa !== false);
  if (!activas.length) return [];
  const reciente = normalizarParaBuscar([...(mensajes || []).slice(-LOREBOOK_MENSAJES_ESCANEADOS).map((m) => m.contenido), nuevoMensaje].join("\n"));
  const menciona = (clave) => {
    const c = normalizarParaBuscar(clave).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return c && new RegExp(`(^|[^a-z0-9ñ])${c}($|[^a-z0-9ñ])`).test(reciente);
  };
  const siempre = activas.filter((e) => e.siempre);
  const mencionadas = activas.filter((e) => !e.siempre && (e.claves || []).some(menciona));
  const elegidas = [];
  let total = 0;
  for (const e of [...siempre, ...mencionadas]) {
    const largo = e.nombre.length + e.contenido.length + 4;
    if (total + largo > LOREBOOK_MAX_CARACTERES_PROMPT) continue;
    elegidas.push(e);
    total += largo;
  }
  return elegidas;
}
export function anexarLorebookAlPrompt(mensajes, nuevoMensaje, systemPrompt) {
  const entradas = entradasLorebookActivas(mensajes, nuevoMensaje);
  if (!entradas.length) return systemPrompt;
  const fichas = entradas.map((e) => `• ${e.nombre}: ${e.contenido}`).join("\n");
  return `${systemPrompt}

[LOREBOOK · MEMORIA DEL MUNDO]
Datos canónicos del mundo que vienen a cuento en este momento de la historia. Son verdad dentro del rol: respétalos y úsalos con naturalidad, sin mencionar que existe un lorebook:
${fichas}
[FIN DEL LOREBOOK]`;
}
async function guardarEntradaLorebook(datos) {
  const personajeId = lore.personajeId;
  if (!personajeId) throw new Error("Abre un chat primero");
  const fila = { nombre: datos.nombre.trim().slice(0, 80), claves: clavesDeTexto(datos.claves), contenido: datos.contenido.trim().slice(0, 1500), siempre: !!datos.siempre, activa: datos.activa !== false };
  if (!fila.nombre || !fila.contenido) throw new Error("Falta el nombre o el texto");
  if (!fila.siempre && !fila.claves.length) throw new Error("Escribe al menos una palabra o marca «Leerla siempre»");
  if (!datos.id && lore.entradas.length >= LOREBOOK_MAX_ENTRADAS) throw new Error(`Máximo ${LOREBOOK_MAX_ENTRADAS} entradas`);
  if (lore.enNube) {
    const r = datos.id ? await app.sbClient.from("lorebook_entradas").update({ ...fila, actualizado_en: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", datos.id).eq("user_id", app.currentUser.id).select("id,nombre,claves,contenido,siempre,activa,creado_en").single() : await app.sbClient.from("lorebook_entradas").insert({ ...fila, user_id: app.currentUser.id, personaje_id: personajeId }).select("id,nombre,claves,contenido,siempre,activa,creado_en").single();
    if (!r.error) {
      if (datos.id) lore.entradas = lore.entradas.map((e) => e.id === datos.id ? r.data : e);
      else lore.entradas.push(r.data);
      return;
    }
    if (!esErrorTablaInexistente(r.error)) throw new Error(r.error.message);
    lore.enNube = false;
    lore.entradas = leerLorebookLocal(personajeId);
  }
  if (datos.id) lore.entradas = lore.entradas.map((e) => e.id === datos.id ? { ...e, ...fila } : e);
  else lore.entradas.push({ ...fila, id: "local-" + Date.now().toString(36), creado_en: (/* @__PURE__ */ new Date()).toISOString() });
  guardarLorebookLocal(personajeId, lore.entradas);
}
async function borrarEntradaLorebook(id) {
  if (lore.enNube && !String(id).startsWith("local-")) {
    const { error } = await app.sbClient.from("lorebook_entradas").delete().eq("id", id).eq("user_id", app.currentUser.id);
    if (error) throw new Error(error.message);
  }
  lore.entradas = lore.entradas.filter((e) => e.id !== id);
  if (!lore.enNube) guardarLorebookLocal(lore.personajeId, lore.entradas);
}
function pintarLorebook() {
  const lista = document.getElementById("lorebook-lista"), editando = !document.getElementById("lorebook-form").hidden, nombre = escapeHtml(app.currentCharacter?.nombre || "este personaje");
  lista.hidden = editando;
  lista.innerHTML = lore.entradas.length ? lore.entradas.map((e) => {
    const pausada = e.activa === false, cuando = pausada ? "En pausa: la IA no la lee" : e.siempre ? "Se lee siempre" : `Se lee con: ${escapeHtml((e.claves || []).join(", "))}`;
    return `<article class="hi-lugar${pausada ? " pausada" : ""}" data-id="${escapeHtml(e.id)}"><h3>${escapeHtml(e.nombre)}</h3><p>${escapeHtml(e.contenido)}</p><footer><small>${cuando}</small><button type="button" class="s6-enlace" data-accion="editar">Editar</button><button type="button" class="s6-enlace" data-accion="alternar">${pausada ? "Activar" : "Pausar"}</button><button type="button" class="s6-enlace" data-accion="borrar">Borrar</button></footer></article>`;
  }).join("") : htmlVacioHistoria("Todavía no hay entradas", "Escribe lugares, personajes secundarios, reglas u objetos importantes. La IA lee cada uno solo cuando alguien lo menciona.");
  const lleno = lore.entradas.length >= LOREBOOK_MAX_ENTRADAS;
  if (editando) pieHistoria("mundo", "", '<button type="button" class="s6-sec" id="lorebook-cancelar">Cancelar</button><button type="submit" form="lorebook-form" class="s6-bot" id="lorebook-guardar">Guardar entrada</button>');
  else pieHistoria("mundo", `${lleno ? `Llegaste al máximo de ${LOREBOOK_MAX_ENTRADAS}.` : app.currentGrupo ? "Valen para todos los chats de este grupo." : `Valen para todos tus chats con ${nombre}.`}${lore.enNube ? "" : " Se guardan solo en este dispositivo."}`, `<button type="button" class="s6-bot" id="lorebook-nueva"${lleno ? " disabled" : ""}>Agregar una entrada</button>`);
  pintarIndiceHistoria();
}
function mostrarFormularioLorebook(entrada = null) {
  lore.editandoId = entrada?.id || null;
  document.getElementById("lorebook-form").hidden = false;
  document.getElementById("lorebook-form-titulo").textContent = entrada ? "Editar entrada" : "Nueva entrada";
  document.getElementById("lorebook-nombre").value = entrada?.nombre || "";
  document.getElementById("lorebook-claves").value = (entrada?.claves || []).join(", ");
  document.getElementById("lorebook-texto").value = entrada?.contenido || "";
  document.getElementById("lorebook-siempre").checked = !!entrada?.siempre;
  pintarLorebook();
  document.getElementById("lorebook-nombre").focus();
}
function ocultarFormularioLorebook() {
  lore.editandoId = null;
  document.getElementById("lorebook-form").hidden = true;
  pintarLorebook();
}
export async function abrirLorebook() {
  if (!app.currentCharacter) {
    showToast("Abre un chat primero", "error");
    return;
  }
  const personaje = app.currentCharacter;
  if (lore.personajeId !== personaje.id) await cargarLorebook(personaje.id);
  if (app.currentCharacter !== personaje) return;
  if (!historiaEnPantalla()) ocultarFormularioLorebook();
  else pintarLorebook();
  mostrarSeccionHistoria("mundo");
}
const USO_CHAT_PREFIX = "sair1_uso_chat_";
const USO_DIA_KEY = "sair1_uso_dia";
let usoSiguienteId = 0;
const usoPeticiones = /* @__PURE__ */ new Map();
function fechaLocalHoy() {
  const d = /* @__PURE__ */ new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function leerUso(clave) {
  try {
    const u = JSON.parse(localStorage.getItem(clave) || "null");
    return u && typeof u === "object" ? u : null;
  } catch {
    return null;
  }
}
function usoVacio(extra = {}) {
  return { entrada: 0, salida: 0, peticiones: 0, ...extra };
}
function leerUsoDia() {
  const u = leerUso(USO_DIA_KEY);
  return u && u.fecha === fechaLocalHoy() ? u : usoVacio({ fecha: fechaLocalHoy() });
}
function leerUsoChat(chatId) {
  return chatId && leerUso(USO_CHAT_PREFIX + chatId) || usoVacio();
}
function sumarUso(chatId, entrada, salida, peticion) {
  const sumar = (u) => {
    u.entrada += entrada;
    u.salida += salida;
    if (peticion) u.peticiones += 1;
    return u;
  };
  try {
    localStorage.setItem(USO_DIA_KEY, JSON.stringify(sumar(leerUsoDia())));
    if (chatId) localStorage.setItem(USO_CHAT_PREFIX + chatId, JSON.stringify(sumar(leerUsoChat(chatId))));
  } catch {
  }
  actualizarIndicadorUso();
}
export function iniciarPeticionUso(chatId = app.currentChatId) {
  const id = ++usoSiguienteId;
  usoPeticiones.set(id, { chatId, entrada: 0, salida: 0, contada: false });
  return id;
}
export function anotarUso(id, meta) {
  const p = usoPeticiones.get(id);
  if (!p || !meta) return;
  const entrada = Number(meta.promptTokenCount) || 0;
  const salida = (Number(meta.candidatesTokenCount) || 0) + (Number(meta.thoughtsTokenCount) || 0);
  const dE = Math.max(0, entrada - p.entrada), dS = Math.max(0, salida - p.salida);
  if (!dE && !dS && p.contada) return;
  sumarUso(p.chatId, dE, dS, !p.contada);
  p.entrada = Math.max(p.entrada, entrada);
  p.salida = Math.max(p.salida, salida);
  p.contada = true;
  if (usoPeticiones.size > 50) usoPeticiones.delete(usoPeticiones.keys().next().value);
}
export function anotarUsoUnico(meta) {
  if (meta) anotarUso(iniciarPeticionUso(), meta);
}
function formatoTokens(n) {
  try {
    return new Intl.NumberFormat("es", { notation: "compact", maximumFractionDigits: 1 }).format(n);
  } catch {
    return String(n);
  }
}
export function actualizarIndicadorUso() {
  const el = document.getElementById("chat-uso-indicator");
  if (!el) return;
  const u = leerUsoChat(app.currentChatId), total = u.entrada + u.salida;
  el.textContent = total ? `🔢 ${formatoTokens(total)} tokens` : "🔢 Uso";
  el.title = total ? `Este chat: ${u.peticiones} respuestas · ${total.toLocaleString("es")} tokens. Pulsa para ver el detalle.` : "Uso de tu API Key en este chat";
}
function abrirUso() {
  const c = leerUsoChat(app.currentChatId), d = leerUsoDia();
  const fila = (t, v) => `<div class="uso-fila"><span>${t}</span><strong>${v}</strong></div>`;
  document.getElementById("uso-detalle").innerHTML = `
<h3 class="uso-titulo">Este chat</h3>${fila("Respuestas y peticiones", c.peticiones.toLocaleString("es"))}${fila("Tokens enviados (contexto)", c.entrada.toLocaleString("es"))}${fila("Tokens generados", c.salida.toLocaleString("es"))}
<h3 class="uso-titulo">Hoy, en todos tus chats</h3>${fila("Peticiones", d.peticiones.toLocaleString("es"))}${fila("Tokens enviados", d.entrada.toLocaleString("es"))}${fila("Tokens generados", d.salida.toLocaleString("es"))}
<p class="uso-nota">Modelo actual: <strong>${escapeHtml(getGeminiModel())}</strong>. El nivel gratuito de Gemini limita las peticiones por minuto y por día según el modelo; consulta tus límites en Google AI Studio. Los datos son aproximados y se guardan solo en este navegador.</p>`;
  openModal("uso-modal");
}
const BORRADOR_PREFIX = "sair1_borrador_";
let borradorTimer = null;
export function guardarBorradorDe(chatId, t) {
  try {
    if (t.trim()) localStorage.setItem(BORRADOR_PREFIX + chatId, JSON.stringify({ t: t.slice(0, 8e3), f: Date.now() }));
    else localStorage.removeItem(BORRADOR_PREFIX + chatId);
  } catch {
  }
}
export function guardarBorradorAhora() {
  clearTimeout(borradorTimer);
  borradorTimer = null;
  if (app.currentChatId) guardarBorradorDe(app.currentChatId, chatInput.value);
}
export function borrarBorrador(chatId) {
  clearTimeout(borradorTimer);
  borradorTimer = null;
  try {
    localStorage.removeItem(BORRADOR_PREFIX + chatId);
  } catch {
  }
}
export function restaurarBorrador(chatId) {
  let t = "";
  try {
    const raw = localStorage.getItem(BORRADOR_PREFIX + chatId);
    if (raw) t = JSON.parse(raw).t || "";
  } catch {
  }
  chatInput.value = t;
  chatInput.style.height = "auto";
  if (t) chatInput.style.height = Math.min(chatInput.scrollHeight, 150) + "px";
  actualizarEstadoBotonEnviar();
  if (t) showToast("📝 Recuperado lo que dejaste escrito");
}
const VOZ_LS = { AUTO: "sair1_voz_auto", VOZ: "sair1_voz_nombre", VEL: "sair1_voz_velocidad" };
const vozDisponible = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const ICONO_ALTAVOZ = '<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>';
const ICONO_DETENER_VOZ = '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"></rect></svg>';
const voz = { burbuja: null, sesion: 0 };
function vozConfig() {
  return { auto: localStorage.getItem(VOZ_LS.AUTO) === "true", nombre: localStorage.getItem(VOZ_LS.VOZ) || "", velocidad: Math.min(1.6, Math.max(0.6, parseFloat(localStorage.getItem(VOZ_LS.VEL)) || 1)) };
}
function vocesEspanol() {
  if (!vozDisponible) return [];
  const todas = speechSynthesis.getVoices();
  const es = todas.filter((v) => /^es([-_]|$)/i.test(v.lang));
  return es.length ? es : todas;
}
function elegirVoz() {
  const { nombre } = vozConfig(), vs = vocesEspanol();
  return vs.find((v) => v.name === nombre) || vs.find((v) => /^es[-_](MX|US|419)/i.test(v.lang)) || vs.find((v) => /^es/i.test(v.lang)) || vs[0] || null;
}
function textoParaVoz(texto) {
  return reemplazarUserEnTexto(String(texto || "")).replace(/```[\s\S]*?```/g, " ").replace(/\{\{\s*(user|char)\s*\}\}/gi, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_~`#>|]+/g, " ").replace(/\s+/g, " ").trim();
}
function trocearParaVoz(texto, max = 220) {
  const frases = texto.match(/[^.!?…]+[.!?…]+["»”)]*|[^.!?…]+$/g) || [];
  const trozos = [];
  for (let f of frases) {
    f = f.trim();
    while (f.length > max) {
      let corte = f.lastIndexOf(",", max);
      if (corte < max * 0.4) corte = f.lastIndexOf(" ", max);
      if (corte <= 0) corte = max;
      trozos.push(f.slice(0, corte + 1).trim());
      f = f.slice(corte + 1).trim();
    }
    if (f) trozos.push(f);
  }
  return trozos;
}
function actualizarBotonLeer(bubble, activo) {
  const btn = bubble?.querySelector(".btn-leer");
  if (!btn) return;
  btn.innerHTML = activo ? `${ICONO_DETENER_VOZ}Detener` : `${ICONO_ALTAVOZ}Leer`;
  btn.setAttribute("aria-pressed", activo ? "true" : "false");
  btn.classList.toggle("leyendo", activo);
}
export function detenerLectura() {
  voz.sesion++;
  if (vozDisponible) {
    try {
      speechSynthesis.cancel();
    } catch {
    }
  }
  if (voz.burbuja) {
    actualizarBotonLeer(voz.burbuja, false);
    voz.burbuja = null;
  }
}
function leerEnVozAlta(texto, bubble = null) {
  if (!vozDisponible) return;
  detenerLectura();
  const partes = trocearParaVoz(textoParaVoz(texto));
  if (!partes.length) return;
  const sesion = voz.sesion, { velocidad } = vozConfig(), v = elegirVoz();
  voz.burbuja = bubble;
  actualizarBotonLeer(bubble, true);
  const siguiente = (i) => {
    if (sesion !== voz.sesion) return;
    if (i >= partes.length) {
      actualizarBotonLeer(voz.burbuja, false);
      voz.burbuja = null;
      return;
    }
    const u = new SpeechSynthesisUtterance(partes[i]);
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    } else u.lang = "es-ES";
    u.rate = velocidad;
    u.onend = () => siguiente(i + 1);
    u.onerror = (e) => {
      if (!["interrupted", "canceled"].includes(e.error)) console.warn("⚠️ Voz:", e.error);
      siguiente(i + 1);
    };
    speechSynthesis.speak(u);
  };
  siguiente(0);
}
export function leerRespuestaNueva(mensajeId, texto) {
  if (!vozDisponible || !vozConfig().auto || !texto?.trim()) return;
  const bubble = document.querySelector(`.message-bubble[data-mensaje-id="${CSS.escape(String(mensajeId || ""))}"]`);
  leerEnVozAlta(texto, bubble);
}
function nombreVoz(v) {
  const nombre = v.name.replace(/\s+-\s+.*$/, ""), pais = /[-_]([A-Z]{2})\b/.exec(v.lang)?.[1];
  let region = "";
  try {
    region = pais ? new Intl.DisplayNames(["es"], { type: "region" }).of(pais) : "";
  } catch {
  }
  return region && !nombre.includes(region) ? `${nombre} (${region})` : nombre;
}
function rellenarVoces() {
  const sel = document.getElementById("voz-voz");
  if (!sel) return;
  const vs = vocesEspanol(), actual = elegirVoz();
  sel.innerHTML = vs.length ? vs.map((v) => `<option value="${escapeHtml(v.name)}">${escapeHtml(nombreVoz(v))}</option>`).join("") : '<option value="">Voz predeterminada</option>';
  if (actual) sel.value = actual.name;
}
let dictado = null;
const micBtn = document.getElementById("chat-mic-btn");
function actualizarBotonMic(activo) {
  if (!micBtn) return;
  micBtn.classList.toggle("escuchando", activo);
  micBtn.setAttribute("aria-pressed", activo ? "true" : "false");
  micBtn.title = activo ? "Dejar de dictar" : "Dictar por voz";
  micBtn.setAttribute("aria-label", micBtn.title);
}
export function detenerDictado() {
  if (dictado) {
    try {
      dictado.abort();
    } catch {
    }
    dictado = null;
    actualizarBotonMic(false);
  }
}
function idiomaDictado() {
  const idioma = String(navigator.language || "").trim();
  if (/^es-(ES|MX|US|CO|AR|CL|PE|VE|EC|GT|CR|PA|DO|PR|BO|UY|PY|SV|HN|NI)$/i.test(idioma)) return idioma;
  return /^es/i.test(idioma) ? "es-US" : "es-ES";
}
function alternarDictado(idiomaForzado) {
  if (dictado) {
    dictado.stop();
    return;
  }
  if (!Reconocimiento) return;
  detenerLectura();
  const rec = new Reconocimiento();
  rec.lang = typeof idiomaForzado === "string" ? idiomaForzado : idiomaDictado();
  rec.interimResults = true;
  rec.continuous = !/Android/i.test(navigator.userAgent);
  const base = chatInput.value, sep = base && !/\s$/.test(base) ? " " : "";
  rec.onresult = (e) => {
    let dicho = "";
    for (let i = 0; i < e.results.length; i++) dicho += e.results[i][0].transcript;
    chatInput.value = (base + sep + dicho.replace(/\s+/g, " ").trim()).slice(0, 8e3);
    chatInput.dispatchEvent(new Event("input", { bubbles: true }));
  };
  rec.onerror = (e) => {
    if (e.error === "aborted") return;
    if (e.error === "language-not-supported" && rec.lang !== "es-ES") {
      rec.onend = null;
      if (dictado === rec) dictado = null;
      actualizarBotonMic(false);
      setTimeout(() => alternarDictado("es-ES"), 0);
      return;
    }
    if (e.error === "network" && navigator.onLine !== false) {
      if (micBtn) micBtn.hidden = true;
      showToast("🎤 Este navegador no tiene servicio de dictado por voz. Usa Chrome o Edge para dictar", "error");
      return;
    }
    const avisos = { "not-allowed": "Permite el micrófono para dictar: toca el candado junto a la dirección de la página", "service-not-allowed": "Permite el micrófono para dictar: toca el candado junto a la dirección de la página", "network": "Sin conexión: el dictado necesita internet", "no-speech": "No se oyó nada. Inténtalo de nuevo", "audio-capture": "No se encontró ningún micrófono", "language-not-supported": "Este navegador no puede dictar en español" };
    showToast("🎤 " + (avisos[e.error] || "No se pudo usar el dictado. Inténtalo de nuevo"), "error");
  };
  rec.onend = () => {
    if (dictado === rec) {
      dictado = null;
      actualizarBotonMic(false);
    }
    chatInput.focus();
  };
  try {
    rec.start();
    dictado = rec;
    actualizarBotonMic(true);
  } catch (err) {
    console.warn("⚠️ Dictado:", err);
    showToast("🎤 No se pudo iniciar el dictado", "error");
  }
}
export { INTRO_LIMPIEZA_MS, lore, vozDisponible, ICONO_ALTAVOZ };
export function iniciar() {
(function iniciarEntrada() {
  try {
    const veil = document.getElementById("intro-veil");
    if (document.body.classList.contains("performance-light")) {
      veil?.remove();
      forzarRepintado();
      return;
    }
    document.body.classList.add("intro-anim");
    if (veil) {
      let retirado = false;
      const retirar = () => {
        if (!retirado) {
          retirado = true;
          veil.remove();
          forzarRepintado();
        }
      };
      veil.addEventListener("animationend", (e) => {
        if (e.target === veil && e.animationName === "veilExit") retirar();
      });
      setTimeout(retirar, INTRO_LIMPIEZA_MS);
    }
    setTimeout(() => document.body.classList.remove("intro-anim"), INTRO_LIMPIEZA_MS);
  } catch (err) {
    console.warn("⚠️ No se pudo iniciar la animación de entrada:", err);
  }
})();
document.querySelector('#historia-modal .hi-pag[data-hi="mundo"] .hi-pie').addEventListener("click", (e) => {
  if (e.target.id === "lorebook-nueva") mostrarFormularioLorebook();
  else if (e.target.id === "lorebook-cancelar") ocultarFormularioLorebook();
});
document.getElementById("lorebook-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("lorebook-guardar");
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    const previa = lore.entradas.find((x) => x.id === lore.editandoId);
    await guardarEntradaLorebook({ id: lore.editandoId, nombre: document.getElementById("lorebook-nombre").value, claves: document.getElementById("lorebook-claves").value, contenido: document.getElementById("lorebook-texto").value, siempre: document.getElementById("lorebook-siempre").checked, activa: previa ? previa.activa !== false : true });
    ocultarFormularioLorebook();
    showToast("Entrada guardada");
  } catch (err) {
    showToast(`❌ ${err.message}`, "error");
  } finally {
    btn.disabled = false;
  }
});
document.getElementById("lorebook-lista")?.addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-accion]");
  if (!b) return;
  const id = b.closest(".hi-lugar")?.dataset.id;
  const entrada = lore.entradas.find((x) => String(x.id) === id);
  if (!entrada) return;
  try {
    if (b.dataset.accion === "editar") {
      mostrarFormularioLorebook(entrada);
      return;
    }
    if (b.dataset.accion === "borrar") {
      if (!await confirmarSAIR(`¿Borrar «${entrada.nombre}»?`, "La IA dejará de leerla y no se puede recuperar.", { aceptar: "Borrar", peligro: true })) return;
      await borrarEntradaLorebook(entrada.id);
    }
    if (b.dataset.accion === "alternar") await guardarEntradaLorebook({ ...entrada, claves: (entrada.claves || []).join(","), activa: entrada.activa === false });
    pintarLorebook();
  } catch (err) {
    showToast(`❌ ${err.message}`, "error");
  }
});
document.getElementById("chat-uso-indicator")?.addEventListener("click", abrirUso);
document.getElementById("chat-uso-indicator")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    abrirUso();
  }
});
document.getElementById("uso-reiniciar")?.addEventListener("click", async () => {
  if (!await confirmarSAIR("¿Poner a cero los contadores?", "Se reinician los contadores de este chat y los de hoy.", { aceptar: "Reiniciar" })) return;
  try {
    if (app.currentChatId) localStorage.removeItem(USO_CHAT_PREFIX + app.currentChatId);
    localStorage.removeItem(USO_DIA_KEY);
  } catch {
  }
  actualizarIndicadorUso();
  abrirUso();
});
chatInput.addEventListener("input", () => {
  clearTimeout(borradorTimer);
  borradorTimer = setTimeout(guardarBorradorAhora, 400);
});
window.addEventListener("pagehide", guardarBorradorAhora);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") guardarBorradorAhora();
});
document.getElementById("chat-messages")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".btn-leer");
  if (!btn) return;
  e.stopPropagation();
  const bubble = btn.closest(".message-bubble");
  if (voz.burbuja === bubble) {
    detenerLectura();
    return;
  }
  leerEnVozAlta(bubble.dataset.originalText || "", bubble);
});
window.addEventListener("pagehide", detenerLectura);
(function iniciarAjustesVoz() {
  const seccion = document.getElementById("voz-section");
  if (!seccion) return;
  if (!vozDisponible) {
    seccion.querySelector(".voz-controles").hidden = true;
    document.getElementById("voz-nota").textContent = "Tu navegador no permite leer en voz alta.";
  } else {
    const cfg = vozConfig(), auto = document.getElementById("voz-auto"), vel = document.getElementById("voz-velocidad");
    auto.checked = cfg.auto;
    vel.value = String(cfg.velocidad);
    auto.addEventListener("change", () => {
      localStorage.setItem(VOZ_LS.AUTO, auto.checked ? "true" : "false");
      if (!auto.checked) detenerLectura();
    });
    vel.addEventListener("input", () => {
      localStorage.setItem(VOZ_LS.VEL, vel.value);
    });
    document.getElementById("voz-voz").addEventListener("change", (e) => localStorage.setItem(VOZ_LS.VOZ, e.target.value));
    document.getElementById("voz-probar").addEventListener("click", () => leerEnVozAlta("Hola, soy la voz que leerá las respuestas de tus personajes."));
    rellenarVoces();
    speechSynthesis.addEventListener?.("voiceschanged", rellenarVoces);
    const chips = document.getElementById("voz-velocidades");
    const marcarVel = () => chips?.querySelectorAll("[data-vel]").forEach((b) => {
      const activo = Math.abs(parseFloat(b.dataset.vel) - parseFloat(vel.value)) < 0.05;
      b.setAttribute("aria-pressed", String(activo));
    });
    chips?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-vel]");
      if (!b) return;
      vel.value = b.dataset.vel;
      vel.dispatchEvent(new Event("input"));
      marcarVel();
    });
    marcarVel();
  }
  if (!Reconocimiento) document.getElementById("voz-nota").textContent += " El dictado por voz no está disponible en este navegador (prueba Chrome o Edge).";
})();
if (Reconocimiento && micBtn) micBtn.hidden = false;
micBtn?.addEventListener("click", alternarDictado);
}
