import { abrirPoliticas } from "./herramientas.js";
import { conOrigen } from "./chat.js";
import { prepararModalRol } from "./arranque.js";
import { CONFIG, actualizarIndicadoresChat, cambiarTextoBarra, closeModal, confirmarSAIR, escapeHtml, etiquetaModelo, getGeminiKey, getGeminiModel, openModal, showToast, textoDeMensajes } from "./nucleo.js";
import { app } from "./estado.js";
import { actualizarBotonGenerarIA, cerrarMenuPrincipal } from "./comunidad.js";
import { anexarGiro, prepararTurnosRol } from "./personajes.js";
const CR_LS = { MOTOR: "sair1_motor_ia", MODELO: "sair1_cr_modelo" };
const CR_PAGO_KEY = "sair1_cr_pago";
const CR_COSTOS = { mensaje: 1, regenerar: 1, editar: 1, continuar: 1, historiador: 20, historiador_sigue: 3, recap: 8, diario: 8, generar_personaje: 3, resumen: 0, grupo_director: 1, grupo_personaje: 2 };
const CR_MODELOS = { flash: "DeepSeek Flash", pro: "DeepSeek Pro" };
const CR_MAX_CARACTERES = 88e3, CR_MAX_MENSAJES = 390;
let crAccionSiguiente = "mensaje";
function crLeer(k) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function crEscribir(k, v) {
  try {
    localStorage.setItem(k, v);
  } catch {
  }
}
export function usaCR() {
  return crLeer(CR_LS.MOTOR) === "cr";
}
export function modeloCR() {
  return crLeer(CR_LS.MODELO) === "pro" ? "pro" : "flash";
}
export function fijarMotorIA(motor, modelo) {
  crEscribir(CR_LS.MOTOR, motor === "cr" ? "cr" : "gemini");
  if (modelo) crEscribir(CR_LS.MODELO, modelo === "pro" ? "pro" : "flash");
  pintarSaldoCR();
  pintarMotorCR();
  if (typeof actualizarIndicadoresChat === "function") actualizarIndicadoresChat();
  if (typeof actualizarBotonGenerarIA === "function") actualizarBotonGenerarIA();
}
export function iaDisponible() {
  return usaCR() || !!getGeminiKey();
}
const CR_AVISO_SIN_IA = "Elige quién le da vida a tus personajes: pon tu API Key de Gemini (gratis) o usa Créditos de Rol, en Ajustes de Rol.";
export function abrirAjustesRol() {
  document.querySelectorAll(".modal-overlay.visible").forEach((m) => {
    if (m.id !== "politicas-modal" && m.id !== "role-modal") closeModal(m.id);
  });
  if (typeof cerrarMenuPrincipal === "function") cerrarMenuPrincipal(false);
  if (typeof prepararModalRol === "function") prepararModalRol();
  openModal("role-modal");
}
let avisoSinIAAbierto = false;
async function ofrecerConfigurarIA() {
  if (avisoSinIAAbierto) return;
  avisoSinIAAbierto = true;
  try {
    const tieneCR = app.crSaldo.cargado && ((app.crSaldo.flash || 0) > 0 || (app.crSaldo.pro || 0) > 0);
    if (await confirmarSAIR("Falta elegir quién responde", tieneCR ? "Tienes Créditos de Rol sin usar: actívalos o pon tu API Key de Gemini." : "Para chatear necesitas tu API Key de Gemini (es gratis) o Créditos de Rol.", { aceptar: "Abrir Ajustes de Rol", cancelar: "Ahora no" })) abrirAjustesRol();
  } finally {
    avisoSinIAAbierto = false;
  }
}
export function exigirIA(mostrarError) {
  if (iaDisponible()) return true;
  if (typeof mostrarError === "function") mostrarError(CR_AVISO_SIN_IA);
  else showToast("⚠️ " + CR_AVISO_SIN_IA, "error");
  ofrecerConfigurarIA();
  return false;
}
export function prepararAccionCR(accion) {
  crAccionSiguiente = accion in CR_COSTOS ? accion : "mensaje";
}
export function etiquetaMotorChat() {
  return usaCR() ? CR_MODELOS[modeloCR()] : etiquetaModelo(getGeminiModel());
}
function formatoCOP(n) {
  return "$" + Number(n || 0).toLocaleString("es-CO");
}
function fechaCortaCR(iso) {
  try {
    return new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return "";
  }
}
function fechaHoraCR(iso) {
  try {
    return new Date(iso).toLocaleString("es", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}
function faltaCR(iso) {
  const ms = new Date(iso).getTime() - Date.now();
  if (!(ms > 0)) return "";
  const h = Math.floor(ms / 36e5), d = Math.floor(h / 24);
  if (d >= 1) return `${d} d ${h % 24} h`;
  if (h >= 1) return `${h} h ${Math.floor(ms / 6e4) % 60} min`;
  return `${Math.max(1, Math.floor(ms / 6e4))} min`;
}
async function tokenSesionCR() {
  const { data } = await app.sbClient.auth.getSession();
  let s = data?.session;
  if (s && s.expires_at && s.expires_at * 1e3 < Date.now() + 6e4) {
    const r = await app.sbClient.auth.refreshSession();
    if (r.data?.session) s = r.data.session;
  }
  if (!s?.access_token) {
    const e = new Error("Inicia sesión para usar tus Créditos de Rol");
    e.status = 401;
    throw e;
  }
  return s.access_token;
}
export async function llamarFuncionCR(nombre, cuerpo, signal) {
  const token = await tokenSesionCR();
  try {
    return await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/${nombre}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, apikey: CONFIG.SUPABASE_ANON_KEY },
      body: JSON.stringify(cuerpo),
      signal
    });
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    const e = new Error("No se pudo conectar con el servicio de Créditos de Rol. Revisa tu conexión.");
    e.tipo = "red";
    throw e;
  }
}
export async function errorRespuestaCR(res) {
  let d = null;
  try {
    d = await res.json();
  } catch {
  }
  const e = new Error(d?.error || `El servicio de Créditos de Rol falló (${res.status})`);
  e.status = res.status;
  e.codigo = d?.codigo || null;
  e.tipo = res.status === 429 ? "cuota" : "cr";
  if (e.codigo === "SALDO_INSUFICIENTE") {
    e.message = "No te quedan Créditos de Rol suficientes. Recarga en la pestaña 💜 Créditos de Rol.";
    if (typeof d?.saldo === "number") actualizarSaldoCR({ [modeloCR()]: d.saldo });
  }
  return e;
}
async function jsonFuncionCR(nombre, cuerpo) {
  const res = await llamarFuncionCR(nombre, cuerpo);
  if (!res.ok) throw await errorRespuestaCR(res);
  return res.json();
}
export function mensajesParaCR(sistema, turnos) {
  const lista = [];
  for (const t of turnos) {
    const texto = String(t?.texto || "").trim();
    if (!texto) continue;
    const role = t.rol === "assistant" ? "assistant" : "user";
    const ultimo = lista[lista.length - 1];
    if (ultimo && ultimo.role === role) ultimo.content += "\n\n" + texto;
    else lista.push({ role, content: texto });
  }
  if (lista.length && lista[0].role === "assistant") lista.unshift({ role: "user", content: "(Comienza el rol.)" });
  const sys = String(sistema || "").trim();
  return sys ? [{ role: "system", content: sys }, ...lista] : lista;
}
function caracteresCR(lista) {
  return lista.reduce((n, m) => n + m.content.length, 0);
}
export async function* streamCR({ accion, mensajes, onFin = null, conAbort = false, chatId = app.currentChatId }) {
  if (caracteresCR(mensajes) > CR_MAX_CARACTERES) throw new Error("La conversación es demasiado larga para enviarla de una vez. Resume el chat (🧠) e inténtalo de nuevo.");
  const controller = new AbortController();
  if (conAbort) app.abortarGeneracion = controller;
  let timeoutId = setTimeout(() => controller.abort("timeout"), 3e5);
  const traducirAbort = () => {
    if (controller.signal.reason === "usuario") {
      app.generacionCancelada = true;
      return new Error("Respuesta detenida. Los CR de esta respuesta ya se usaron.");
    }
    return new Error("Tiempo de espera agotado. La IA no respondió a tiempo.");
  };
  let res;
  try {
    res = await llamarFuncionCR("cr-chat", { modelo: modeloCR(), accion, mensajes, chat_id: chatId || null }, controller.signal);
  } catch (err) {
    clearTimeout(timeoutId);
    if (conAbort && app.abortarGeneracion === controller) app.abortarGeneracion = null;
    if (err?.name === "AbortError" || controller.signal.aborted) throw traducirAbort();
    throw err;
  }
  clearTimeout(timeoutId);
  if (!res.ok) {
    if (conAbort && app.abortarGeneracion === controller) app.abortarGeneracion = null;
    throw await errorRespuestaCR(res);
  }
  if (!res.body) throw new Error("El servicio de Créditos de Rol no devolvió una respuesta válida");
  timeoutId = setTimeout(() => controller.abort("stall"), 9e4);
  const reader = res.body.getReader(), decoder = new TextDecoder();
  let buffer = "", escribio = false, fin = null;
  const leer = (linea) => {
    const l = linea.trim();
    if (!l.startsWith("data:")) return null;
    let obj;
    try {
      obj = JSON.parse(l.slice(5).trim());
    } catch {
      return null;
    }
    if (obj.fin) {
      fin = obj;
      return null;
    }
    return typeof obj.t === "string" ? obj.t : null;
  };
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => controller.abort("stall"), 9e4);
      buffer += decoder.decode(value, { stream: true });
      const lineas = buffer.split("\n");
      buffer = lineas.pop() || "";
      for (const linea of lineas) {
        const t = leer(linea);
        if (t) {
          escribio = true;
          yield t;
        }
      }
    }
    buffer += decoder.decode();
    for (const linea of buffer.split("\n")) {
      const t = leer(linea);
      if (t) {
        escribio = true;
        yield t;
      }
    }
  } catch (err) {
    if (controller.signal.aborted || err?.name === "AbortError") throw traducirAbort();
    throw err;
  } finally {
    clearTimeout(timeoutId);
    if (conAbort && app.abortarGeneracion === controller) app.abortarGeneracion = null;
    if (fin && typeof fin.saldo === "number") actualizarSaldoCR({ [modeloCR()]: fin.saldo });
    if (onFin) try {
      onFin(fin);
    } catch {
    }
  }
  if (!escribio) {
    const e = new Error(fin?.devuelto ? "La IA no generó ninguna respuesta. Tus créditos fueron devueltos; intenta de nuevo." : "La IA no generó ninguna respuesta. Intenta de nuevo.");
    e.tipo = "generico";
    throw e;
  }
}
export async function* enviarCRStream(systemPrompt, mensajes, nuevoMensaje, origen = null) {
  const accion = crAccionSiguiente;
  crAccionSiguiente = "mensaje";
  const { sistema, turnos } = conOrigen(origen, () => prepararTurnosRol(systemPrompt, mensajes, nuevoMensaje));
  const lista = mensajesParaCR(sistema, anexarGiro(turnos, origen).map((t) => ({ rol: t.rol, texto: t.partes.join("\n\n") })));
  app.lastGeminiFinishReason = "";
  yield* streamCR({ accion, mensajes: lista, conAbort: true, chatId: origen ? origen.chatId : app.currentChatId, onFin: (fin) => {
    const m = String(fin?.motivo || "");
    app.lastGeminiFinishReason = !fin ? "SIN_FINAL" : m === "length" ? "MAX_TOKENS" : m === "content_filter" ? "FILTRO" : "STOP";
  } });
}
export async function peticionCRTexto({ systemPrompt, contenido, mensajes, instruccion, accion = "resumen", chatId = app.currentChatId }) {
  const turnos = [];
  if (Array.isArray(mensajes) && mensajes.length) {
    for (const m of mensajes) if (m && (m.rol === "user" || m.rol === "assistant")) turnos.push({ rol: m.rol, texto: m.contenido });
  } else turnos.push({ rol: "user", texto: contenido });
  if (instruccion) turnos.push({ rol: "user", texto: instruccion });
  let lista = mensajesParaCR(systemPrompt, turnos);
  if (lista.length > CR_MAX_MENSAJES) {
    const texto2 = typeof textoDeMensajes === "function" ? textoDeMensajes(mensajes) : turnos.map((t) => t.texto).join("\n\n");
    lista = mensajesParaCR(systemPrompt, [{ rol: "user", texto: `CONVERSACIÓN:

${texto2}` }, { rol: "user", texto: instruccion || "" }]);
  }
  let texto = "", fin = null;
  try {
    for await (const t of streamCR({ accion, mensajes: lista, chatId, onFin: (f) => {
      fin = f;
    } })) texto += t;
  } catch (err) {
    if (texto.trim().length >= 200) return { texto: texto.trim(), cortado: true };
    throw err;
  }
  return { texto: texto.trim(), cortado: !fin || fin.motivo === "length" };
}
function actualizarSaldoCR(s) {
  if (!s) return;
  if (typeof s.flash === "number") app.crSaldo.flash = s.flash;
  if (typeof s.pro === "number") app.crSaldo.pro = s.pro;
  app.crSaldo.cargado = true;
  pintarSaldoCR();
  pintarMotorCR();
}
export async function cargarLotesCR() {
  if (!app.currentUser || !app.sbClient) return app.crLotes;
  const cuenta = app.currentUser.id;
  const { data, error } = await app.sbClient.from("cr_lotes").select("id,modelo,creditos_iniciales,creditos_restantes,vence_en").eq("user_id", app.currentUser.id).gt("vence_en", (/* @__PURE__ */ new Date()).toISOString()).gt("creditos_restantes", 0).order("vence_en", { ascending: true });
  if (app.currentUser?.id !== cuenta) return app.crLotes;
  if (error) {
    console.warn("ℹ️ Créditos de Rol no disponibles:", error.message);
    return app.crLotes;
  }
  app.crLotes = data || [];
  const s = { flash: 0, pro: 0 };
  for (const l of app.crLotes) s[l.modelo] = (s[l.modelo] || 0) + (Number(l.creditos_restantes) || 0);
  actualizarSaldoCR(s);
  avisarVencimientoCR();
  return app.crLotes;
}
function diasParaVencerCR(iso) {
  const hoy = new Date(), dia = new Date(iso);
  hoy.setHours(0, 0, 0, 0);
  dia.setHours(0, 0, 0, 0);
  return Math.round((dia - hoy) / 864e5);
}
export function textoVenceCR(iso) {
  const d = diasParaVencerCR(iso);
  return d <= 0 ? "hoy" : d === 1 ? "mañana" : `en ${d} días`;
}
function avisarVencimientoCR() {
  if (!app.currentUser) return;
  const ahora = Date.now(), grupos = new Map();
  for (const l of app.crLotes) {
    const ms = new Date(l.vence_en).getTime() - ahora, n = Number(l.creditos_restantes) || 0;
    if (!n || !(ms > 0) || ms > 7 * 864e5) continue;
    const clave = `sair1_aviso_vence_${l.id}_${ms <= 864e5 ? 1 : 7}_${String(l.vence_en).slice(0, 10)}`;
    try {
      if (localStorage.getItem(clave)) continue;
      localStorage.setItem(clave, "1");
    } catch {
    }
    const k = `${l.modelo}_${diasParaVencerCR(l.vence_en)}`, g = grupos.get(k) || { m: l.modelo, n: 0, vence: l.vence_en };
    g.n += n;
    grupos.set(k, g);
  }
  if (!grupos.size) return;
  const partes = [...grupos.values()].map((g) => `${g.n.toLocaleString("es")} CR de ${CR_MODELOS[g.m] || g.m} vencen ${textoVenceCR(g.vence)}`);
  setTimeout(() => showToast(`⏳ ${partes.join(" · ")}. ¡Úsalos antes de que se pierdan!`, "info"), 2500);
}
function proximoVencimientoCR(modelo) {
  const l = app.crLotes.find((x) => x.modelo === modelo);
  return l ? l.vence_en : null;
}
function pintarSaldoMenuCR() {
  const saldo = document.getElementById("mp-cr-saldo"), estado = document.getElementById("mp-cr-estado");
  if (!saldo || !estado) return;
  const total = app.crSaldo.cargado ? (app.crSaldo.flash || 0) + (app.crSaldo.pro || 0) : 0;
  saldo.textContent = total > 0 ? `${total.toLocaleString("es", { useGrouping: "always" })} ${total === 1 ? "crédito" : "créditos"}` : "Créditos de Rol";
  estado.textContent = total > 0 ? usaCR() ? "En uso en tus chats" : "Sin usar: chateas con Gemini" : "Chatea sin API Key";
}
export function pintarSaldoCR() {
  pintarSaldoMenuCR();
  const chip = document.getElementById("cr-saldo-chip");
  if (!chip) return;
  const activo = usaCR();
  chip.hidden = false;
  chip.classList.toggle("inactivo", !activo);
  const m = activo ? modeloCR() : app.crSaldo.flash <= 0 && app.crSaldo.pro > 0 ? "pro" : "flash", n = app.crSaldo[m] || 0;
  chip.dataset.nivel = !app.crSaldo.cargado || !activo ? "" : n <= 0 ? "vacio" : n <= 20 ? "bajo" : "";
  if (cambiarTextoBarra(document.getElementById("cr-saldo-chip-texto"), app.crSaldo.cargado ? `${n.toLocaleString("es")} CR` : "… CR")) chip.querySelector("svg").animate([{ transform: "none" }, { transform: "scale(1.35) rotate(-8deg)" }, { transform: "none" }], { duration: 380, easing: "ease-out" });
  const vence = proximoVencimientoCR(m);
  const detalle = `${n} Créditos de Rol (${CR_MODELOS[m]})${vence ? ` · los próximos vencen el ${fechaCortaCR(vence)}` : ""}`;
  chip.title = n <= 0 ? "Aún no tienes Créditos de Rol. Pulsa para ver la tienda." : activo ? `${detalle}. Pulsa para ver tu saldo y recargar.` : `${detalle}. Ahora responde tu API Key de Gemini: pulsa para cambiar a tus CR.`;
  chip.setAttribute("aria-label", chip.title);
}
export function pintarMotorCR() {
  const card = document.getElementById("cr-motor-card");
  if (!card) return;
  const actual = usaCR() ? modeloCR() : "gemini", m = actual === "pro" ? "pro" : "flash";
  card.querySelectorAll('input[name="motor-ia"]').forEach((r) => {
    r.checked = r.value === actual;
  });
  document.getElementById("ro-panel-cr").hidden = actual === "gemini";
  document.getElementById("ro-panel-gemini").hidden = actual !== "gemini";
  const numero = (x) => x.toLocaleString("es", { useGrouping: "always" }), creditos = (x) => `${numero(x)} ${x === 1 ? "crédito" : "créditos"}`;
  const n = app.crSaldo[m] || 0, vence = proximoVencimientoCR(m), hayPro = app.crSaldo.pro > 0 || actual === "pro", varios = app.crLotes.filter((l) => l.modelo === m).length > 1;
  document.getElementById("cr-opcion-flash-saldo").textContent = app.crSaldo.cargado ? creditos(app.crSaldo.flash || 0) : "…";
  document.getElementById("cr-opcion-pro-saldo").textContent = creditos(app.crSaldo.pro || 0);
  document.getElementById("ro-alcanza").innerHTML = `Responde <b>${CR_MODELOS[m]}</b>, sin configurar nada.${!app.crSaldo.cargado ? "" : n > 0 ? ` Te alcanza para ${n === 1 ? "<b>1 mensaje</b>" : `unos <b>${numero(n)} mensajes</b>`}.` : " Todavía no tienes créditos."}`;
  document.getElementById("cr-opcion-flash-detalle").textContent = n > 0 && vence ? `${varios ? "Los próximos vencen" : "Vencen"} el ${fechaCortaCR(vence)}.` : "";
  document.getElementById("ro-gasto").innerHTML = [["Mensaje o regenerar", CR_COSTOS.mensaje], ["Resumen de la historia", CR_COSTOS.recap], ["Crear personaje con IA", CR_COSTOS.generar_personaje], ["Diario", CR_COSTOS.diario], ["Turno en grupo", `desde ${CR_COSTOS.grupo_personaje}`], ["Capítulo de novela", CR_COSTOS.historiador]].map(([que, cr]) => `<div><dt>${que}</dt><dd>${cr} CR</dd></div>`).join("");
  document.getElementById("cr-ir-tienda").textContent = n > 0 ? "Comprar más" : "Ver la tienda";
  document.getElementById("cr-opcion-pro").hidden = !hayPro;
  document.getElementById("cr-pro-pronto").hidden = hayPro;
}
export function irATiendaCR() {
  document.querySelectorAll(".modal-overlay.visible").forEach((m) => {
    if (m.id !== "politicas-modal") closeModal(m.id);
  });
  const chat = document.getElementById("chat-view");
  if (chat && chat.classList.contains("visible")) document.getElementById("chat-back-btn")?.click();
  const tab = document.querySelector('.dashboard-tab[data-view="creditos"]');
  tab?.click();
  try {
    tab?.scrollIntoView({ inline: "center", block: "nearest" });
  } catch {
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}
const CR_PAQUETE_DESTACADO = "flash_grande";
let crTienda = { paquetes: [], drops: [], cupos: {}, apartados: {}, compras: [], consumos: [], cargando: false, turno: 0 };
const CR_ACCIONES = {
  mensaje: { uno: "mensaje", varios: "mensajes" },
  regenerar: { uno: "respuesta regenerada", varios: "respuestas regeneradas" },
  editar: { uno: "mensaje editado", varios: "mensajes editados" },
  continuar: { uno: "respuesta continuada", varios: "respuestas continuadas" },
  historiador: { uno: "capítulo de novela", varios: "capítulos de novela" },
  historiador_sigue: { uno: "continuación de capítulo", varios: "continuaciones de capítulo" },
  recap: { uno: "resumen de la historia", varios: "resúmenes de la historia" },
  diario: { uno: "diario de personajes", varios: "diarios de personajes" },
  generar_personaje: { uno: "personaje creado con IA", varios: "personajes creados con IA" },
  resumen: { uno: "guardado de memoria", varios: "guardados de memoria" },
  grupo_director: { uno: "turno de grupo", varios: "turnos de grupo" },
  grupo_personaje: { uno: "respuesta en grupo", varios: "respuestas en grupo" }
};
function diaRelativoCR(fecha) {
  const d = new Date(fecha), hoy = /* @__PURE__ */ new Date();
  const clave = (x) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
  if (clave(d) === clave(hoy)) return "Hoy";
  if (clave(d) === clave(ayer)) return "Ayer";
  return d.toLocaleDateString("es", { weekday: "short", day: "numeric", month: "short" });
}
function htmlMovimientosCR(consumos) {
  if (!consumos.length) return "";
  const dias = [];
  for (const c of consumos) {
    const dia = diaRelativoCR(c.creado_en);
    let g = dias[dias.length - 1];
    if (!g || g.dia !== dia) dias.push(g = { dia, total: 0, filas: /* @__PURE__ */ new Map() });
    const devuelto = c.estado === "devuelto";
    const clave = `${c.accion}|${devuelto ? "d" : c.estado === "reservado" ? "r" : "c"}`;
    const f = g.filas.get(clave) || { accion: c.accion, estado: devuelto ? "devuelto" : c.estado === "reservado" ? "reservado" : "cobrado", n: 0, cr: 0 };
    f.n++;
    f.cr += Number(c.creditos) || 0;
    g.filas.set(clave, f);
    if (!devuelto) g.total += Number(c.creditos) || 0;
  }
  const filaHtml = (f) => {
    const a = CR_ACCIONES[f.accion] || { uno: f.accion, varios: f.accion };
    const valor = f.estado === "devuelto" ? "Devuelto" : f.estado === "reservado" ? "En curso" : f.cr === 0 ? "Gratis" : `${f.cr.toLocaleString("es")} CR`;
    return `<li><span>${escapeHtml(`${f.n} ${f.n === 1 ? a.uno : a.varios}`)}</span><em>${valor}</em></li>`;
  };
  return dias.map((g) => `<div class="tc-dia"><h3>${escapeHtml(g.dia)}<span>${g.total.toLocaleString("es")} CR</span></h3><ul class="tc-filas">${[...g.filas.values()].map(filaHtml).join("")}</ul></div>`).join("");
}
async function cargarTiendaCR() {
  const ahora = (/* @__PURE__ */ new Date()).toISOString();
  const desde30 = new Date(Date.now() - 30 * 864e5).toISOString();
  const [paq, drops, compras, consumos] = await Promise.all([
    app.sbClient.from("cr_paquetes").select("id,nombre,modelo,creditos,precio_cop,dias_vigencia,orden").order("orden"),
    app.sbClient.from("cr_drops").select("id,nombre,paquete_id,cupos,bono_pct,abre_en,cierra_en").or(`cierra_en.is.null,cierra_en.gt."${ahora}"`).order("abre_en"),
    app.sbClient.from("cr_compras").select("referencia,paquete_id,drop_id,monto_cop,creditos,estado,creado_en,reservado_hasta").eq("user_id", app.currentUser.id).order("creado_en", { ascending: false }).limit(6),
    app.sbClient.from("cr_consumos").select("accion,creditos,estado,creado_en").eq("user_id", app.currentUser.id).gt("creado_en", desde30).order("creado_en", { ascending: false }).limit(400),
    cargarLotesCR()
  ]);
  const error = paq.error || drops.error;
  if (error) throw new Error(error.message);
  const abiertos = (drops.data || []).filter((d) => new Date(d.abre_en).getTime() <= Date.now());
  const cupos = {}, apartados = {};
  await Promise.all(abiertos.map(async (d) => {
    const [c, a] = await Promise.all([
      app.sbClient.rpc("cr_cupos_disponibles", { p_drop_id: d.id }),
      app.sbClient.rpc("cr_apartados_drop", { p_drop_id: d.id })
    ]);
    cupos[d.id] = c.error ? null : Number(c.data) || 0;
    const fila = Array.isArray(a.data) ? a.data[0] : a.data;
    apartados[d.id] = !a.error && fila ? { n: Number(fila.apartados) || 0, libera: fila.libera_en } : { n: 0, libera: null };
  }));
  return { paquetes: paq.data || [], drops: drops.data || [], cupos, apartados, compras: compras.data || [], consumos: consumos.error ? [] : consumos.data || [] };
}
export async function renderTiendaCR() {
  const container = document.getElementById("characters-container");
  if (!container || !app.currentUser) return;
  const turno = ++crTienda.turno;
  container.innerHTML = `<div class="tc s6 tc-carga" aria-busy="true"><section class="tc-izq"><h1>Cargando la tienda…</h1><div class="tc-lista">${"<span></span>".repeat(3)}</div></section><aside class="tc-rinde"></aside></div>`;
  try {
    const datos = await cargarTiendaCR();
    if (turno !== crTienda.turno || app.currentView !== "creditos") return;
    Object.assign(crTienda, datos);
    pintarTiendaCR();
  } catch (err) {
    if (turno !== crTienda.turno) return;
    console.error("Tienda de CR:", err);
    container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><h3>No se pudo cargar la tienda</h3><p>${escapeHtml(err.message || "Intenta de nuevo en un momento")}</p><button type="button" class="btn btn-primary" id="cr-reintentar">Reintentar</button></div>`;
  }
}
function estadoPaqueteCR(p) {
  const ahora = Date.now();
  const propios = crTienda.drops.filter((d) => d.paquete_id === p.id);
  const abiertos = propios.filter((d) => new Date(d.abre_en).getTime() <= ahora);
  const conCupo = abiertos.find((d) => crTienda.cupos[d.id] === null || crTienda.cupos[d.id] > 0);
  const mia = abiertos.find((d) => crTienda.compras.some((c) => c.drop_id === d.id && c.estado === "pendiente" && new Date(c.reservado_hasta).getTime() > ahora));
  if (mia) return { tipo: "mia", drop: mia, libera: crTienda.compras.find((c) => c.drop_id === mia.id && c.estado === "pendiente").reservado_hasta };
  if (conCupo) return { tipo: "abierto", drop: conCupo, quedan: crTienda.cupos[conCupo.id] };
  const apartado = abiertos.find((d) => (crTienda.apartados[d.id]?.n || 0) > 0);
  if (apartado) return { tipo: "apartado", drop: apartado, libera: crTienda.apartados[apartado.id].libera };
  if (abiertos.length) return { tipo: "agotado", drop: abiertos[0] };
  const proximo = propios.find((d) => new Date(d.abre_en).getTime() > ahora);
  if (proximo) return { tipo: "proximo", drop: proximo };
  return { tipo: "sin_drop" };
}
function elegidoTiendaCR() {
  const { paquetes } = crTienda;
  if (paquetes.some((p) => p.id === crTienda.elegido)) return paquetes.find((p) => p.id === crTienda.elegido);
  const estados = paquetes.map((p) => [p, estadoPaqueteCR(p)]);
  const mia = estados.find(([, e]) => e.tipo === "mia");
  if (mia) return mia[0];
  const abiertos = estados.filter(([, e]) => e.tipo === "abierto" && !yaTieneCupoCR(e)).map(([p]) => p);
  return abiertos[Math.min(1, abiertos.length - 1)] || paquetes[0] || null;
}
function yaTieneCupoCR(est) {
  return !!est.drop && crTienda.compras.some((c) => c.drop_id === est.drop.id && c.estado === "aprobada");
}
function bonoPaqueteCR(p, est) {
  return est.drop && est.drop.bono_pct > 0 ? Math.floor(p.creditos * est.drop.bono_pct / 100) : 0;
}
function cuposCortosCR(est) {
  if (est.tipo === "mia") return ["Apartado para ti", true];
  if (est.tipo === "abierto") {
    if (yaTieneCupoCR(est)) return ["Ya tienes tu cupo", false];
    if (est.quedan === null) return ["Disponible", false];
    return [est.quedan === 1 ? "Queda 1" : `Quedan ${est.quedan}`, est.quedan <= 2];
  }
  if (est.tipo === "apartado") return ["Alguien está pagando", false];
  if (est.tipo === "agotado") return ["Agotado", false];
  if (est.tipo === "proximo") return [`Abre en ${faltaCR(est.drop.abre_en)}`, false];
  return ["Sin cupos ahora", false];
}
function htmlPaqueteCR(p, elegido) {
  const est = estadoPaqueteCR(p), bono = bonoPaqueteCR(p, est), [cupos, aviso] = cuposCortosCR(est), numero = (n) => n.toLocaleString("es", { useGrouping: "always" });
  const extra = bono ? `+${numero(bono)} de regalo` : p.id === CR_PAQUETE_DESTACADO ? "Mejor precio" : "";
  return `<label class="tc-pq"><input type="radio" name="tc-paquete" value="${escapeHtml(p.id)}"${elegido?.id === p.id ? " checked" : ""}><b>${numero(p.creditos)} CR${extra ? `<small>${extra}</small>` : ""}</b><strong>${formatoCOP(p.precio_cop)}</strong><span>${escapeHtml(p.nombre)}, dura ${p.dias_vigencia} días</span><em${aviso ? ' class="poco"' : ""}>${escapeHtml(cupos)}</em></label>`;
}
function htmlRindeCR(p) {
  if (!p) return "";
  const est = estadoPaqueteCR(p), total = p.creditos + bonoPaqueteCR(p, est), numero = (n) => n.toLocaleString("es", { useGrouping: "always" });
  const comprar = (texto) => `<button type="button" class="s6-bot cr-comprar" data-drop="${escapeHtml(est.drop.id)}" data-paquete="${escapeHtml(p.id)}">${texto} ${formatoCOP(p.precio_cop)}</button>`;
  const parado = (texto) => `<button type="button" class="s6-bot" disabled>${texto}</button>`;
  let boton = "", nota = "";
  if (est.tipo === "abierto") {
    if (yaTieneCupoCR(est)) {
      boton = parado("Ya tienes tu cupo");
      nota = "Es un cupo por persona en cada drop. Pronto sale otro.";
    } else {
      boton = comprar("Comprar por");
      nota = `Al pagar, tu cupo queda apartado 15 minutos.${est.drop.cierra_en ? ` El drop cierra en ${escapeHtml(faltaCR(est.drop.cierra_en))}.` : ""}`;
    }
  } else if (est.tipo === "mia") {
    boton = comprar("Continuar mi pago de");
    nota = `Tienes este cupo apartado. Se libera en ${escapeHtml(faltaCR(est.libera))} si no completas el pago.`;
  } else if (est.tipo === "apartado") {
    boton = '<button type="button" class="s6-bot cr-recargar">Volver a revisar</button>';
    nota = `Alguien está pagando el último cupo. Si no completa el pago, se libera en ${escapeHtml(faltaCR(est.libera))}.`;
  } else if (est.tipo === "agotado") {
    boton = parado("Cupos agotados");
    nota = "Pronto sale otro drop.";
  } else if (est.tipo === "proximo") {
    boton = parado(`Abre en ${escapeHtml(faltaCR(est.drop.abre_en))}`);
    nota = `Próximo drop: ${escapeHtml(fechaHoraCR(est.drop.abre_en))}, con ${est.drop.cupos} cupos.`;
  } else {
    boton = parado("Sin cupos ahora");
    nota = "Los cupos salen por tandas. Te avisamos en Novedades.";
  }
  const filas = [["mensajes", CR_COSTOS.mensaje], ["diarios o resúmenes", CR_COSTOS.diario], ["capítulos de novela", CR_COSTOS.historiador], ["personajes creados con IA", CR_COSTOS.generar_personaje]];
  return `<h2>Con ${numero(total)} CR puedes hacer</h2><ul>${filas.map(([que, costo], i) => `<li${i ? ' class="o"' : ""}><b>${i ? "o " : ""}${numero(Math.floor(total / costo))}</b><span>${que}</span></li>`).join("")}</ul>${boton}<p>${nota}</p><p>Responde ${escapeHtml(CR_MODELOS[p.modelo] || p.modelo)}. Cada mensaje te sale a ${formatoCOP(Math.round(p.precio_cop / total))}. Pagas en Wompi (Bancolombia) con tarjeta, PSE, Nequi y más: SAIR nunca ve los datos de tu tarjeta. <button type="button" class="s6-enlace cr-ver-terminos">Términos de compra</button></p>`;
}
const CR_ESTADOS_COMPRA = { pendiente: "Pendiente", sin_completar: "Sin completar", aprobada: "Aprobada", rechazada: "Rechazada", expirada: "Sin completar", reversada: "Reversada" };
function estadoCompraCR(c) {
  if (c.estado === "pendiente" && c.reservado_hasta && new Date(c.reservado_hasta).getTime() + 30 * 6e4 < Date.now()) return "sin_completar";
  return c.estado;
}
function htmlSaldoTiendaCR() {
  const m = usaCR() ? modeloCR() : app.crSaldo.flash <= 0 && app.crSaldo.pro > 0 ? "pro" : "flash", saldo = app.crSaldo[m] || 0, numero = (n) => n.toLocaleString("es", { useGrouping: "always" });
  if (saldo <= 0) return '<h1>Rolea sin configurar nada</h1><p class="tc-vence">Con Créditos de Rol tus personajes responden al instante, sin API Key. El modo gratis con tu clave de Gemini sigue ahí cuando quieras.</p>';
  const porFecha = /* @__PURE__ */ new Map();
  for (const l of app.crLotes.filter((x) => x.modelo === m)) {
    const f = new Date(l.vence_en).toLocaleDateString("es", { day: "numeric", month: "long" }), g = porFecha.get(f) || { n: 0, iso: l.vence_en };
    g.n += Number(l.creditos_restantes) || 0;
    porFecha.set(f, g);
  }
  const fecha = (f, g) => diasParaVencerCR(g.iso) <= 7 ? `<b>${textoVenceCR(g.iso)}</b>, el ${escapeHtml(f)}` : `el ${escapeHtml(f)}`;
  const grupos = [...porFecha], modelo = m === "pro" ? ` de ${CR_MODELOS.pro}` : "";
  const vence = grupos.length === 1 ? `Tus ${numero(saldo)} CR${modelo} vencen ${fecha(...grupos[0])}. Si recargas antes, se extienden.` : grupos.length ? `Tienes ${numero(saldo)} CR${modelo}: ${grupos.map(([f, g]) => `${numero(g.n)} vencen ${fecha(f, g)}`).join("; ")}. Si recargas antes, se extienden.` : "";
  const activar = usaCR() ? "" : '<div class="tc-activar"><p>Ahora chateas con Gemini, así que no se están gastando.</p><button type="button" class="s6-sec" id="cr-activar">Usar mis créditos</button></div>';
  return `<h1>Te alcanza para ${saldo === 1 ? "1 mensaje" : `unos ${numero(saldo)} mensajes`}</h1><p class="tc-vence">${vence}</p>${activar}`;
}
function htmlDetallesTiendaCR() {
  const { paquetes, compras, consumos = [] } = crTienda, movimientos = htmlMovimientosCR(consumos);
  const gastos = [["Mensaje, regenerar, editar o continuar", `${CR_COSTOS.mensaje} CR`], ["Turno en un grupo", `${CR_COSTOS.grupo_personaje} CR por cada personaje que responde, y hasta ${CR_COSTOS.grupo_director} más por decidir quién habla`], ["Crear o completar un personaje con IA", `${CR_COSTOS.generar_personaje} CR`], ["Diario o resumen de la historia", `${CR_COSTOS.diario} CR`], ["Capítulo de novela", `${CR_COSTOS.historiador} CR`], ["Memoria automática del chat", "Gratis"]];
  return `<div class="tc-mas"><details class="s6-det"><summary>En qué se gastan</summary><dl class="tc-gastos">${gastos.map(([que, cuanto]) => `<div><dt>${que}</dt><dd>${cuanto}</dd></div>`).join("")}</dl><p>Si la IA falla y no escribe nada, el crédito vuelve solo.</p></details>${compras.length ? `<details class="s6-det"><summary>Tus compras</summary><ul class="tc-filas">${compras.map((c) => {
    const p = paquetes.find((x) => x.id === c.paquete_id), estado = estadoCompraCR(c);
    return `<li><span><b>${escapeHtml(p?.nombre || c.paquete_id)}</b><small>${escapeHtml(fechaCortaCR(c.creado_en))}, ${formatoCOP(c.monto_cop)}</small></span><em class="${escapeHtml(estado)}">${CR_ESTADOS_COMPRA[estado] || escapeHtml(c.estado)}</em></li>`;
  }).join("")}</ul></details>` : ""}${movimientos ? `<details class="s6-det"><summary>Tus movimientos de 30 días</summary>${movimientos}</details>` : ""}</div>`;
}
function pintarRindeCR() {
  const caja = document.getElementById("tc-rinde");
  if (caja) caja.innerHTML = htmlRindeCR(elegidoTiendaCR());
}
function pintarTiendaCR() {
  const container = document.getElementById("characters-container");
  if (!container) return;
  const { paquetes } = crTienda, elegido = elegidoTiendaCR();
  container.innerHTML = `<div class="tc s6"><section class="tc-izq">${htmlSaldoTiendaCR()}<div class="tc-lista" role="radiogroup" aria-label="Paquetes de créditos">${paquetes.map((p) => htmlPaqueteCR(p, elegido)).join("")}</div>${paquetes.some((p) => p.modelo === "pro") ? "" : `<p class="tc-pro">El modelo Pro llega en un próximo drop.</p>`}</section><aside class="tc-rinde" id="tc-rinde" aria-live="polite">${htmlRindeCR(elegido)}</aside>${htmlDetallesTiendaCR()}</div>`;
}
let crCompraActual = null;
function abrirCompraCR(dropId, paqueteId) {
  const p = crTienda.paquetes.find((x) => x.id === paqueteId);
  const d = crTienda.drops.find((x) => x.id === dropId);
  if (!p || !d) return;
  crCompraActual = { dropId, paqueteId };
  const bono = d.bono_pct > 0 ? Math.floor(p.creditos * d.bono_pct / 100) : 0;
  document.getElementById("cr-compra-resumen").innerHTML = `
<div class="cr-compra-fila"><span>Paquete</span><strong>${escapeHtml(p.nombre)}</strong></div>
<div class="cr-compra-fila"><span>Créditos</span><strong>${(p.creditos + bono).toLocaleString("es")} CR${bono ? ` <em class="cr-bono">incluye +${bono}</em>` : ""}</strong></div>
<div class="cr-compra-fila"><span>Vigencia</span><strong>${p.dias_vigencia} días</strong></div>
<div class="cr-compra-fila total"><span>Total</span><strong>${formatoCOP(p.precio_cop)} COP</strong></div>`;
  const btn = document.getElementById("cr-compra-ir");
  const acepto = document.getElementById("cr-compra-acepto");
  acepto.checked = false;
  btn.disabled = true;
  btn.textContent = "Ir a pagar con Wompi";
  openModal("cr-compra-modal");
}
async function irAPagarCR() {
  if (!crCompraActual || !document.getElementById("cr-compra-acepto").checked) return;
  const btn = document.getElementById("cr-compra-ir");
  btn.disabled = true;
  btn.textContent = "Apartando tu cupo…";
  try {
    const redirect = `${location.origin}${location.pathname}?cr_pago=1`;
    const r = await jsonFuncionCR("cr-compra", { accion: "reservar", drop_id: crCompraActual.dropId, redirect_url: redirect });
    if (!r.checkout_url) throw new Error("No se pudo preparar el pago");
    if (r.pruebas) showToast("🧪 Modo de prueba de Wompi: no se cobra dinero real", "info");
    btn.textContent = "Abriendo Wompi…";
    location.href = r.checkout_url;
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "Ir a pagar con Wompi";
    showToast(`❌ ${err.message}`, "error");
    if (err.codigo) {
      closeModal("cr-compra-modal");
      if (app.currentView === "creditos") renderTiendaCR();
    }
  }
}
function avisarResultadoCompraCR(r) {
  if (!r) return;
  if (r.estado === "aprobada") {
    if (r.ya_estaba) return;
    showToast(`🎉 ¡+${Number(r.creditos || 0).toLocaleString("es")} Créditos de Rol! Ya puedes usarlos`, "success");
    if (!usaCR()) fijarMotorIA("cr", app.crSaldo.flash <= 0 && app.crSaldo.pro > 0 ? "pro" : "flash");
  } else if (r.estado === "rechazada") showToast("❌ El pago no se completó. No se te cobró y el cupo quedó libre.", "error");
  else if (r.estado === "pendiente") showToast("⏳ Tu pago sigue en proceso. Te avisamos al confirmarse.", "info");
  else if (r.estado === "expirada") showToast("⌛ Una reserva sin pagar venció y se liberó el cupo.", "info");
  else if (r.estado === "revisar") showToast(`⚠️ ${r.mensaje || "Hay algo raro con tu pago. Escríbenos a soporte."}`, "error");
}
async function verificarPagoPendienteCR() {
  let id = null;
  try {
    id = sessionStorage.getItem(CR_PAGO_KEY);
  } catch {
  }
  if (!id || !app.currentUser) return false;
  showToast("⏳ Confirmando tu pago con Wompi…", "info");
  try {
    const r = await jsonFuncionCR("cr-compra", { accion: "verificar", transaccion_id: id });
    try {
      sessionStorage.removeItem(CR_PAGO_KEY);
    } catch {
    }
    if (r.saldo) actualizarSaldoCR(r.saldo);
    await cargarLotesCR();
    avisarResultadoCompraCR(r);
    irATiendaCR();
  } catch (err) {
    if (err.status === 403 || err.status === 400) {
      try {
        sessionStorage.removeItem(CR_PAGO_KEY);
      } catch {
      }
    }
    showToast(`⚠️ ${err.message}${err.status >= 500 || err.tipo === "red" ? " Lo intentaremos de nuevo al volver a abrir SAIR." : ""}`, "error");
  }
  return true;
}
let crPendientesRevisados = null;
async function revisarComprasPendientesCR() {
  if (!app.currentUser || crPendientesRevisados === app.currentUser.id) return;
  crPendientesRevisados = app.currentUser.id;
  const desde = new Date(Date.now() - 3 * 24 * 36e5).toISOString();
  const { data, error } = await app.sbClient.from("cr_compras").select("referencia").eq("user_id", app.currentUser.id).in("estado", ["pendiente", "rechazada", "expirada"]).gt("creado_en", desde).limit(1);
  if (error || !data?.length) return;
  try {
    const r = await jsonFuncionCR("cr-compra", { accion: "pendientes" });
    if (r.saldo) actualizarSaldoCR(r.saldo);
    const aprobadas = (r.resultados || []).filter((x) => x.estado === "aprobada" && !x.ya_estaba);
    if (aprobadas.length) {
      await cargarLotesCR();
      avisarResultadoCompraCR({ estado: "aprobada", creditos: aprobadas.reduce((n, x) => n + (Number(x.creditos) || 0), 0) });
      if (app.currentView === "creditos") renderTiendaCR();
    }
  } catch (err) {
    console.warn("ℹ️ No se pudieron revisar las compras pendientes:", err.message);
  }
}
export async function iniciarCreditosRol() {
  if (!app.currentUser) return;
  pintarSaldoCR();
  try {
    await cargarLotesCR();
    if (!getGeminiKey() && (app.crSaldo.flash > 0 || app.crSaldo.pro > 0)) {
      const modelo = app.crSaldo.flash > 0 && (modeloCR() === "flash" || app.crSaldo.pro <= 0) ? "flash" : "pro";
      if (!usaCR() || modeloCR() !== modelo) fijarMotorIA("cr", modelo);
    }
  } catch {
  }
  const verificando = await verificarPagoPendienteCR();
  if (!verificando) revisarComprasPendientesCR();
}
export { CR_COSTOS, CR_MODELOS, CR_AVISO_SIN_IA };
export function iniciar() {
document.getElementById("cr-motor-card")?.addEventListener("change", (e) => {
  const r = e.target.closest('input[name="motor-ia"]');
  if (!r) return;
  if (r.value === "gemini") {
    fijarMotorIA("gemini");
    showToast(getGeminiKey() ? "🔑 Ahora responde tu API Key de Gemini" : "🔑 Modo API Key: pega tu clave de Gemini abajo", "info");
    return;
  }
  fijarMotorIA("cr", r.value);
  const n = app.crSaldo[r.value] || 0;
  if (app.crSaldo.cargado && n <= 0) showToast("💜 Modo Créditos de Rol activado. Aún no tienes créditos: consíguelos en la tienda", "info");
  else showToast(`⚡ Ahora responde ${CR_MODELOS[r.value]} con tus Créditos de Rol`, "success");
});
document.getElementById("cr-ir-tienda")?.addEventListener("click", irATiendaCR);
document.getElementById("cr-saldo-chip")?.addEventListener("click", () => {
  if (app.crSaldo.cargado && (app.crSaldo.flash || 0) <= 0 && (app.crSaldo.pro || 0) <= 0) {
    irATiendaCR();
    return;
  }
  if (typeof prepararModalRol === "function") prepararModalRol();
  openModal("role-modal");
});
document.getElementById("characters-container")?.addEventListener("change", (e) => {
  if (e.target.name !== "tc-paquete") return;
  crTienda.elegido = e.target.value;
  pintarRindeCR();
});
document.getElementById("characters-container")?.addEventListener("click", (e) => {
  if (app.currentView !== "creditos") return;
  const b = e.target.closest("button");
  if (!b) return;
  if (b.matches(".cr-comprar")) abrirCompraCR(b.dataset.drop, b.dataset.paquete);
  else if (b.matches(".cr-recargar, #cr-reintentar")) renderTiendaCR();
  else if (b.matches(".cr-ver-terminos")) abrirPoliticas("terminos");
  else if (b.id === "cr-activar") {
    fijarMotorIA("cr", app.crSaldo.flash <= 0 && app.crSaldo.pro > 0 ? "pro" : "flash");
    showToast("Listo: tus personajes ahora responden con tus Créditos de Rol", "success");
    pintarTiendaCR();
  }
});
document.getElementById("cr-compra-ir")?.addEventListener("click", irAPagarCR);
document.getElementById("cr-compra-acepto")?.addEventListener("change", (e) => {
  document.getElementById("cr-compra-ir").disabled = !e.target.checked;
});
document.getElementById("cr-compra-terminos")?.addEventListener("click", (e) => {
  e.preventDefault();
  abrirPoliticas("terminos");
});
(function capturarRegresoWompi() {
  try {
    const params = new URLSearchParams(location.search);
    if (!params.has("cr_pago")) return;
    const id = params.get("id");
    if (id && /^[A-Za-z0-9_-]{4,80}$/.test(id)) sessionStorage.setItem(CR_PAGO_KEY, id);
    ["cr_pago", "id", "env"].forEach((k) => params.delete(k));
    const q = params.toString();
    history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash);
  } catch {
  }
})();
}
