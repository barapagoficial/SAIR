import { agregarBotones, agregarBubble, animarLateral, cerrarMenusTarjetas, conVueloDePortada, extraerJSONDeTexto, htmlFinalMensaje, listarPersonajesComunidad, parsearSystemPrompt, prepararLateral, renderChatList, renderizarChatPaginado, seleccionarChat, tecladoTactil, tiempoRelativoAnuncio } from "./comunidad.js";
import { fijarMotorIA, irATiendaCR, mensajesParaCR, peticionCRTexto, streamCR, usaCR } from "./creditos.js";
import { accionesSinSujetoUsuario, actualizarHistorialChat, avisoCastellanismos, bloqueGiro, cargarHistorialCompleto, colorAuraDe, gestosGastadosIA, gestosRepetidosIA, guardarMensaje, listarPersonajes, notaRolPorDefecto, promptPersonajeParaIA } from "./personajes.js";
import { actualizarBubbleVariante, actualizarEstadoBotonEnviar, ajustarFijadosTrasCorte, bloqueFijadosParaIA, cerrarFueraDeVista, conOrigen, confirmarCorteChat, contarMensajesVisibles, contenidoVariante, copiarHistorial, dejarVistaChat, empezarGeneracion, establecerHistorialChat, excluirFijadosDe, fijarVariantesElegidas, finalizarGeneracionUI, generacionEnCurso, mostrarErrorEnBurbuja, nombreOrigen, nuevaBurbujaRespuesta, nuevoIdMensaje, origenEnVista, persistirVariantes, restaurarTrasFallo, variantesDe, vistaChat } from "./chat.js";
import { app } from "./estado.js";
import { CACHE, ICONOS, MAX_VARIANTES, actualizarIndicadoresChat, animacionesCompletas, aplicarAvataresMensajes, aplicarFondoChat, borrarDatosLocalesChat, closeModal, confirmarSAIR, escapeHtml, hexToRgba, lightenColor, openModal, procesarHistorialSiEsNecesario, razonAvisoNormas, reemplazarUserEnTexto, refrescarMedidorContexto, renderMarkdown, sanitizeImageUrl, scrollChatToBottom, showToast, verificarYMostrarModalRol } from "./nucleo.js";
import { htmlVacioHistoria, mostrarSeccionHistoria, pieHistoria } from "./historia.js";
import { bloqueNotasRolTrasfondo } from "./herramientas.js";
import { anexarLorebookAlPrompt, cargarLorebook, guardarBorradorAhora, normalizarParaBuscar } from "./extras.js";
const GRUPO_COSTO_DIRECTOR = 1, GRUPO_COSTO_PERSONAJE = 2, GRUPO_MAX_MIEMBROS = 5, GRUPO_MIN_MIEMBROS = 2;
const GRUPO_PROTAGONISMOS = { mucho: "Habla mucho", normal: "Normal", poco: "Habla poco", callado: "Solo si le hablan" };
const GRUPO_PROTAGONISMOS_CORTO = { mucho: "Mucho", normal: "Normal", poco: "Poco", callado: "Si le hablan" };
const GRUPO_ANCHO_CARA = { mucho: 1.5, normal: 1.15, poco: .9, callado: .75 };
const GRUPO_RELACIONES = { normal: "Sin definir", amigos: "Amigos", pareja: "Pareja", familia: "Familia", companeros: "Compañeros", rivales: "Rivales", se_odian: "Se odian", no_se_conocen: "No se conocen", no_se_hablan: "No se hablan" };
const GRUPO_RELACION_TEXTO = {
  amigos: "son amigos",
  pareja: "son pareja",
  familia: "son familia",
  companeros: "son compañeros",
  rivales: "son rivales",
  se_odian: "se odian",
  no_se_conocen: "todavía no se conocen: no sabes su nombre ni nada de su vida hasta que lo veas o te lo diga",
  no_se_hablan: "no se hablan: nunca le diriges la palabra directamente; si te habla, lo ignoras o le respondes a otro"
};
const GRUPO_PROTAGONISMO_TEXTO = {
  mucho: "Eres de los que más hablan en el grupo: tomas la iniciativa y te metes en todo.",
  poco: "Hablas poco: frases cortas y solo cuando de verdad tienes algo que decir.",
  callado: "Prefieres observar: solo hablas cuando alguien te habla o te nombra directamente."
};
const COLS_PJ_GRUPO = "id,nombre,avatar_url,descripcion_corta,system_prompt,saludo,theme_color,color_aura,publico,user_id";
const MARCA_MENTE = /\[\[\s*MENTE\s*\]\]/i;
const MARCA_DICE = /\[\[\s*DICE\s*\]\]/i;
let gruposCache = { usuario: null, lista: [], personajes: new Map() };
let editorGrupo = null;
let entradaGrupos = 0;
let turnoGrupoCancelado = false;
export function miembrosGrupo(g = app.currentGrupo) {
  if (!g) return [];
  return (g.miembros || []).map((m, i) => ({ ...m, indice: i, pj: g.personajes?.get(m.id) })).filter((m) => m.pj);
}
export function nombreMiembro(m) {
  return String(m?.pj?.nombre || "").trim() || "Personaje";
}
function colorMiembro(pj) {
  return colorAuraDe(pj);
}
function htmlAvatarPersonajeGrupo(pj, clase = "grupo-av") {
  const img = sanitizeImageUrl(pj?.avatar_url);
  const inicial = escapeHtml(String(pj?.nombre || "?").charAt(0).toUpperCase());
  return `<span class="${clase}" style="--c:${colorMiembro(pj)}" aria-hidden="true">${img ? `<img src="${img.replace(/"/g, "&quot;")}" alt="" loading="lazy">` : inicial}</span>`;
}
export function htmlMosaicoGrupo(pjs) {
  const lista = (pjs || []).filter(Boolean).slice(0, 4);
  return `<span class="grupo-mosaico" data-n="${lista.length}" aria-hidden="true">${lista.map((pj) => {
    const img = sanitizeImageUrl(pj.avatar_url);
    return img ? `<img src="${img.replace(/"/g, "&quot;")}" alt="" loading="lazy">` : `<span style="--c:${colorMiembro(pj)}">${escapeHtml(String(pj.nombre || "?").charAt(0).toUpperCase())}</span>`;
  }).join("")}</span>`;
}
export function traducirErrorGrupo(err) {
  const msg = String(err?.message || err || "");
  if (/GRUPO_PERSONAJE_NO_DISPONIBLE/.test(msg)) return "Uno de los personajes ya no está disponible (lo borraron o lo hicieron privado). Quítalo del grupo.";
  if (/GRUPO_INVALIDO|grupos_/.test(msg)) return "Revisa el grupo: necesita un nombre y de 2 a 5 personajes distintos.";
  if (/grupos|grupo_id|mentes/.test(msg) && /does not exist|schema cache|could not find/i.test(msg)) return "Los grupos todavía no están disponibles. Inténtalo más tarde.";
  return msg || "Algo salió mal con el grupo";
}
async function listarGrupos() {
  const { data, error } = await app.sbClient.from("grupos").select("id,nombre,escenario,miembros,relaciones,por_turno,actualizado_en").eq("user_id", app.currentUser.id).order("actualizado_en", { ascending: false });
  if (error) throw new Error(error.message);
  return data || [];
}
async function cargarPersonajesGrupo(ids, refrescar = false) {
  if (gruposCache.usuario !== app.currentUser?.id) {
    gruposCache = { usuario: app.currentUser?.id || null, lista: [], personajes: new Map() };
  }
  const faltan = [...new Set(ids)].filter((id) => id && (refrescar || !gruposCache.personajes.get(id)?.system_prompt));
  if (refrescar) for (const id of faltan) gruposCache.personajes.delete(id);
  if (faltan.length) {
    const { data, error } = await app.sbClient.from("personajes").select(COLS_PJ_GRUPO).in("id", faltan);
    if (error) throw new Error(error.message);
    for (const p of data || []) gruposCache.personajes.set(p.id, p);
  }
  return gruposCache.personajes;
}
function luzReparto(pjs) {
  const lista = (pjs || []).filter(Boolean);
  if (!lista.length) return "";
  const n = lista.length;
  const capas = lista.map((p, i) => `radial-gradient(55% 140% at ${Math.round((i + 0.5) / n * 100)}% 100%, ${hexToRgba(colorMiembro(p), 0.42)}, transparent 72%)`);
  return `--luz:${capas.join(",")}`;
}
function htmlRepartoGrupo(pjs, clase = "grupo-reparto") {
  return `<div class="${clase}" style="${luzReparto(pjs)}"><div class="grupo-reparto-avs">${pjs.map((p) => htmlAvatarPersonajeGrupo(p)).join("")}</div></div>`;
}
const ICONO_MAS_GRUPO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
async function cargarUltimosGrupos() {
  const usuario = app.currentUser.id;
  const { data, error } = await app.sbClient.from("chats").select("id,grupo_id,actualizado_en,mensajes(rol,contenido)").eq("user_id", usuario).not("grupo_id", "is", null).in("mensajes.rol", ["user", "assistant"]).order("orden", { referencedTable: "mensajes", ascending: false, nullsFirst: false }).order("creado_en", { referencedTable: "mensajes", ascending: false, nullsFirst: false }).limit(1, { referencedTable: "mensajes" }).order("actualizado_en", { ascending: false });
  if (error) throw new Error(error.message);
  const ultimos = new Map();
  for (const c of data || []) if (!ultimos.has(c.grupo_id)) ultimos.set(c.grupo_id, { fecha: c.actualizado_en, mensaje: c.mensajes?.[0] || null });
  if (gruposCache.usuario === usuario) gruposCache.ultimos = ultimos;
}
export async function renderGrupos() {
  const container = document.getElementById("characters-container");
  if (!container || !app.currentUser) return;
  const guardados = gruposCache.usuario === app.currentUser.id && gruposCache.lista.length;
  container.innerHTML = `<div class="gr s6"><header class="gr-cab"><p>Cada turno cuesta ${GRUPO_COSTO_DIRECTOR} CR, más ${GRUPO_COSTO_PERSONAJE} CR por cada personaje que responde.</p><button type="button" class="s6-bot" data-grupo-accion="crear">${ICONO_MAS_GRUPO}Crear grupo</button></header><div class="gr-lista" id="grupos-lista" aria-live="polite">${guardados ? "" : '<div class="gr-g gr-hueso" aria-hidden="true"></div>'}</div></div>`;
  entradaGrupos = 0;
  const usuario = app.currentUser.id;
  if (guardados) pintarGrupos();
  try {
    const lista = await listarGrupos();
    await Promise.all([
      cargarPersonajesGrupo(lista.flatMap((g) => (g.miembros || []).map((m) => m.id))),
      lista.length ? cargarUltimosGrupos().catch((err) => console.warn("⚠️ Últimos mensajes de los grupos:", err?.message || err)) : null
    ]);
    if (app.currentUser?.id !== usuario) return;
    gruposCache.lista = lista;
    if (app.currentView === "grupos") pintarGrupos();
  } catch (err) {
    const el = document.getElementById("grupos-lista");
    if (el && app.currentView === "grupos") el.innerHTML = `<div class="gr-vacio"><h2>No se pudieron cargar tus grupos</h2><p>${escapeHtml(traducirErrorGrupo(err))}</p></div>`;
  }
}
function escenaVisibleGrupo(texto) {
  return reemplazarUserEnTexto(String(texto || "")).replace(/\{\{user\}\}/gi, "tú");
}
export function textoListaNombres(nombres) {
  if (nombres.length <= 1) return nombres.join("");
  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}
function htmlCaraGrupo(pj, peso, n) {
  const img = sanitizeImageUrl(pj.avatar_url), nombre = escapeHtml(pj.nombre || "Personaje");
  return `<span style="--c:${colorMiembro(pj)};--g:${peso};--n:${n}"><i>${escapeHtml(String(pj.nombre || "?").charAt(0).toUpperCase())}</i>${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy">` : ""}<b>${nombre}</b></span>`;
}
function htmlTarjetaGrupo(g) {
  const presentes = (g.miembros || []).map((m) => ({ ...m, pj: gruposCache.personajes.get(m.id) })).filter((m) => m.pj);
  const faltan = (g.miembros || []).length - presentes.length, ultimo = gruposCache.ultimos?.get(g.id), mensaje = ultimo?.mensaje;
  const id = escapeHtml(g.id), nombre = escapeHtml(g.nombre), turno = GRUPO_COSTO_DIRECTOR + GRUPO_COSTO_PERSONAJE * Math.min(Math.max(Number(g.por_turno) || 2, 1), 3, Math.max(presentes.length, 1));
  const caras = presentes.map((m, i) => htmlCaraGrupo(m.pj, GRUPO_ANCHO_CARA[m.protagonismo] || GRUPO_ANCHO_CARA.normal, i)).join("");
  const texto = mensaje ? `<p class="gr-ult">${htmlFinalMensaje(mensaje, "", true, 170)}</p>` : g.escenario ? `<p class="gr-escena">${escapeHtml(escenaVisibleGrupo(g.escenario))}</p>` : "";
  return `<article class="gr-g" data-id="${id}" style="--c:${presentes[0] ? colorMiembro(presentes[0].pj) : "#a855f7"}"><div class="gr-foto" data-grupo-accion="chatear" data-id="${id}" aria-hidden="true">${caras}</div><div class="gr-txt"><h2><button type="button" class="gr-ir" data-grupo-accion="chatear" data-id="${id}">${nombre}</button></h2><p class="gr-de"><span class="s6-oculto">Con ${textoListaNombres(presentes.map((m) => escapeHtml(m.pj.nombre)))}. </span>${mensaje ? `<time datetime="${escapeHtml(ultimo.fecha || "")}">${escapeHtml(tiempoRelativoAnuncio(ultimo.fecha))}</time>` : "<span>Sin empezar</span>"}<span>Hasta ${turno} CR por turno</span></p>${faltan ? `<p class="gr-falta">${faltan === 1 ? "Un personaje ya no está disponible" : `${faltan} personajes ya no están disponibles`}</p>` : ""}${texto}<button type="button" class="gr-entrar" data-grupo-accion="chatear" data-id="${id}" tabindex="-1" aria-hidden="true">${ICONOS.chat}${mensaje ? "Continuar" : "Empezar la escena"}</button></div><details class="pj-sup gr-sup"><summary aria-label="Opciones de ${nombre}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg></summary><div class="gr-menu"><button type="button" data-grupo-accion="editar" data-id="${id}">${ICONOS.editar}Editar</button><button type="button" class="peligro" data-grupo-accion="borrar" data-id="${id}">${ICONOS.borrar}Eliminar</button></div></details></article>`;
}
function pintarGrupos() {
  const el = document.getElementById("grupos-lista");
  if (!el) return;
  const fecha = (g) => Math.max(Date.parse(g.actualizado_en) || 0, Date.parse(gruposCache.ultimos?.get(g.id)?.fecha) || 0);
  const lista = [...gruposCache.lista].sort((a, b) => fecha(b) - fecha(a));
  entradaGrupos ||= performance.now();
  el.style.setProperty("--ya", `${Math.round(performance.now() - entradaGrupos)}ms`);
  el.closest(".gr")?.classList.toggle("vacia", !lista.length);
  el.innerHTML = lista.length ? lista.map(htmlTarjetaGrupo).join("") : `<div class="gr-vacio"><div class="gr-sitios" aria-hidden="true"><span></span><span></span><span></span></div><h2>Junta a tus personajes en una escena</h2><p>Elige de 2 a 5, tuyos o de la Comunidad, y cuéntales dónde están. Cada uno piensa por su cuenta, decide si habla y escribe su propio diario secreto.</p><button type="button" class="s6-bot" data-grupo-accion="crear">${ICONO_MAS_GRUPO}Crear mi primer grupo</button><p class="gr-nota">Los grupos funcionan con Créditos de Rol. Cada turno cuesta ${GRUPO_COSTO_DIRECTOR} CR, más ${GRUPO_COSTO_PERSONAJE} CR por cada personaje que responde.</p></div>`;
}
async function moverGrupos(pintar) {
  if (!document.startViewTransition || !animacionesCompletas() || app.currentView !== "grupos") return pintar();
  const nombrar = (si) => document.querySelectorAll(".gr-g[data-id]").forEach((t) => {
    t.style.viewTransitionName = si ? `gr-${t.dataset.id}` : "";
  });
  nombrar(true);
  const cambio = document.startViewTransition(() => {
    pintar();
    nombrar(true);
  });
  cambio.ready.catch(() => {});
  cambio.finished.catch(() => {}).finally(() => nombrar(false));
  await cambio.updateCallbackDone;
}
async function borrarGrupo(id) {
  const g = gruposCache.lista.find((x) => x.id === id);
  if (!g) return;
  if (!await confirmarSAIR(`¿Eliminar «${g.nombre}»?`, "Se borran el grupo, sus chats y los diarios secretos de sus personajes. Los personajes no se borran. No se puede deshacer.", { aceptar: "Eliminar", peligro: true })) return;
  try {
    const { data: chats } = await app.sbClient.from("chats").select("id").eq("user_id", app.currentUser.id).eq("grupo_id", id);
    const { error } = await app.sbClient.from("grupos").delete().eq("id", id).eq("user_id", app.currentUser.id);
    if (error) throw new Error(error.message);
    for (const c of chats || []) borrarDatosLocalesChat(c.id);
    try {
      localStorage.removeItem(`sair1_lorebook_${id}`);
    } catch {
    }
    gruposCache.lista = gruposCache.lista.filter((x) => x.id !== id);
    await moverGrupos(pintarGrupos);
    showToast("Grupo eliminado");
  } catch (err) {
    showToast(traducirErrorGrupo(err), "error");
  }
}
function claveParGrupo(a, b) {
  return [a, b].sort().join("|");
}
const GRUPO_PRESENCIA = { mucho: [1.5, "100%"], normal: [1.1, "88%"], poco: [0.85, "70%"], callado: [0.7, "54%"] };
function abrirEditorGrupo(grupo = null) {
  const relaciones = /* @__PURE__ */ new Map();
  for (const r of grupo?.relaciones || []) if (r?.a && r?.b) relaciones.set(claveParGrupo(r.a, r.b), { tipo: GRUPO_RELACIONES[r.tipo] ? r.tipo : "normal", nota: String(r.nota || "") });
  const miembros = (grupo?.miembros || []).filter((m) => gruposCache.personajes.has(m.id)).map((m) => ({ id: m.id, papel: String(m.papel || ""), protagonismo: GRUPO_PROTAGONISMOS[m.protagonismo] ? m.protagonismo : "normal" }));
  editorGrupo = {
    id: grupo?.id || null,
    porTurno: Math.min(Math.max(Number(grupo?.por_turno) || 2, 1), 3),
    miembros,
    relaciones,
    elegido: null,
    buscando: false,
    comunidad: null,
    q: ""
  };
  document.getElementById("grupo-titulo").textContent = grupo ? "Editar grupo" : "Nuevo grupo";
  document.getElementById("grupo-nombre").value = grupo?.nombre || "";
  document.getElementById("grupo-escenario").value = grupo?.escenario || "";
  document.getElementById("grupo-buscar").value = "";
  document.getElementById("grupo-guardar").textContent = grupo ? "Guardar cambios" : "Crear grupo";
  document.getElementById("grupo-miembros").innerHTML = "";
  mostrarBuscadorGrupo(false);
  editorGrupo.firma = firmaEditorGrupo();
  openModal("grupo-modal");
  document.getElementById("ge-cuerpo").scrollTop = 0;
}
function firmaEditorGrupo() {
  const { miembros, relaciones, porTurno } = editorGrupo;
  return JSON.stringify([document.getElementById("grupo-nombre").value, document.getElementById("grupo-escenario").value, miembros, [...relaciones].filter(([, r]) => r.tipo !== "normal" || r.nota), porTurno]);
}
export function grupoSinGuardar() {
  return !!editorGrupo && document.getElementById("grupo-modal").classList.contains("visible") && editorGrupo.firma !== firmaEditorGrupo();
}
export async function confirmarCerrarGrupo() {
  const editor = editorGrupo;
  if (!await confirmarSAIR("¿Salir sin guardar?", "Se pierde lo que cambiaste en este grupo.", { aceptar: "Salir sin guardar", cancelar: "Seguir editando", peligro: true })) return;
  if (editorGrupo === editor) editorGrupo = null;
  closeModal("grupo-modal");
}
function nombreAutomaticoGrupo() {
  return textoListaNombres(editorGrupo.miembros.map((m) => String(gruposCache.personajes.get(m.id)?.nombre || "Personaje").split(" ")[0])).slice(0, 60);
}
function pintarRepartoEditor() {
  const el = document.getElementById("grupo-miembros"), { miembros, elegido } = editorGrupo;
  if ([...el.querySelectorAll(".ge-pj")].map((b) => b.dataset.id).join() !== miembros.map((m) => m.id).join() || !el.children.length) {
    const mas = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
    el.innerHTML = miembros.map((m) => {
      const pj = gruposCache.personajes.get(m.id), img = sanitizeImageUrl(pj?.avatar_url), [primero, ...resto] = String(pj?.nombre || "Personaje").split(" ");
      return `<button type="button" class="ge-pj" data-id="${escapeHtml(m.id)}">${img ? `<img src="${escapeHtml(img)}" alt="">` : `<i aria-hidden="true">${escapeHtml(primero.charAt(0).toUpperCase())}</i>`}<span><b>${escapeHtml(primero)}${resto.length ? `<em> ${escapeHtml(resto.join(" "))}</em>` : ""}</b><small></small></span></button>`;
    }).join("") + (miembros.length < GRUPO_MIN_MIEMBROS ? Array(GRUPO_MIN_MIEMBROS - miembros.length).fill(`<button type="button" class="ge-hueco" data-agregar>${mas}Elegir</button>`).join("") : miembros.length < GRUPO_MAX_MIEMBROS ? `<button type="button" class="ge-suma" data-agregar>${mas}Agregar</button>` : "");
    el.classList.toggle("muchos", miembros.length > 3);
  }
  el.querySelectorAll(".ge-pj").forEach((b) => {
    const m = miembros.find((x) => x.id === b.dataset.id), [ancho, alto] = GRUPO_PRESENCIA[m.protagonismo];
    b.style.cssText = `--g:${ancho};--h:${alto};--c:${colorMiembro(gruposCache.personajes.get(m.id))}`;
    b.setAttribute("aria-pressed", String(m.id === elegido));
    b.querySelector("small").textContent = m.protagonismo === "normal" ? "" : GRUPO_PROTAGONISMOS[m.protagonismo];
  });
  el.classList.toggle("con-elegido", !!elegido);
  document.getElementById("ge-guia").textContent = miembros.length < GRUPO_MIN_MIEMBROS ? "Elige de 2 a 5 personajes, tuyos o de la Comunidad." : "Si quieres, toca a alguien para decidir cuánto habla y cómo se lleva con los demás.";
}
function pintarDetalleEditor() {
  const el = document.getElementById("grupo-detalle"), m = editorGrupo.miembros.find((x) => x.id === editorGrupo.elegido);
  el.hidden = !m;
  if (!m) return;
  const pj = gruposCache.personajes.get(m.id), nombre = escapeHtml(pj?.nombre || "Personaje");
  const otros = editorGrupo.miembros.filter((x) => x !== m).map((x) => {
    const p = gruposCache.personajes.get(x.id), otro = escapeHtml(p?.nombre || "Personaje"), clave = claveParGrupo(m.id, x.id), r = editorGrupo.relaciones.get(clave) || { tipo: "normal", nota: "" };
    return `<div class="ge-rel" data-par="${escapeHtml(clave)}">${htmlAvatarPersonajeGrupo(p, "grupo-av grupo-av-mini")}<b>${otro}</b><select aria-label="Relación con ${otro}">${Object.entries(GRUPO_RELACIONES).map(([k, v]) => `<option value="${k}"${k === r.tipo ? " selected" : ""}>${v}</option>`).join("")}</select><input type="text" maxlength="120" placeholder="Detalle (opcional)" aria-label="Detalle de la relación con ${otro}" value="${escapeHtml(r.nota)}"></div>`;
  }).join("");
  el.style.setProperty("--c", colorMiembro(pj));
  el.innerHTML = `<header><h3>${nombre}</h3><button type="button" class="s6-sec" id="grupo-detalle-listo">Listo</button></header><h4>Cuánto habla</h4><div class="ge-seg" role="group" aria-label="Cuánto habla ${nombre}">${Object.entries(GRUPO_PROTAGONISMOS_CORTO).map(([k, v]) => `<button type="button" data-prota="${k}" aria-pressed="${k === m.protagonismo}">${v}</button>`).join("")}</div><label for="grupo-papel">Su papel en la historia</label><input type="text" id="grupo-papel" maxlength="160" autocomplete="off" placeholder="Opcional. Por ejemplo, la que tiene las llaves" value="${escapeHtml(m.papel)}">${otros ? `<h4>Cómo se lleva con los demás</h4>${otros}` : ""}<button type="button" class="s6-enlace" id="grupo-quitar">Quitar a ${nombre} del grupo</button>`;
}
function pintarTurnoEditor() {
  const n = editorGrupo.porTurno, faltan = GRUPO_MIN_MIEMBROS - editorGrupo.miembros.length;
  document.querySelectorAll("#grupo-por-turno [data-n]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.n) === n)));
  document.getElementById("grupo-costo-turno").textContent = faltan > 0 ? faltan === 1 ? "Falta 1 personaje." : `Faltan ${faltan} personajes.` : `Cada mensaje tuyo cuesta ${n === 1 ? "" : `de ${GRUPO_COSTO_DIRECTOR + GRUPO_COSTO_PERSONAJE} a `}${GRUPO_COSTO_DIRECTOR + GRUPO_COSTO_PERSONAJE * Math.min(n, editorGrupo.miembros.length)} CR.`;
  document.getElementById("grupo-guardar").disabled = faltan > 0;
  document.getElementById("grupo-nombre").placeholder = nombreAutomaticoGrupo() || "Opcional";
}
function pintarEditorGrupo() {
  if (!editorGrupo) return;
  pintarRepartoEditor();
  pintarDetalleEditor();
  pintarTurnoEditor();
}
function mostrarBuscadorGrupo(v) {
  if (!editorGrupo) return;
  const antes = editorGrupo.buscando;
  editorGrupo.buscando = v;
  document.getElementById("grupo-buscador").hidden = !v;
  document.getElementById("grupo-form").inert = v;
  document.querySelector("#grupo-modal .s6-x").hidden = v;
  pintarEditorGrupo();
  if (v) {
    editorGrupo.q = document.getElementById("grupo-buscar").value = "";
    document.getElementById("grupo-resultados").scrollTop = 0;
    pintarResultadosGrupo();
    document.getElementById(tecladoTactil.matches ? "ge-volver" : "grupo-buscar").focus({ preventScroll: true });
  } else if (antes) document.querySelector("#grupo-miembros [data-agregar], #grupo-miembros .ge-pj")?.focus({ preventScroll: true });
}
function marcarElegidosGrupo() {
  const { miembros } = editorGrupo, lleno = miembros.length >= GRUPO_MAX_MIEMBROS;
  document.querySelectorAll("#grupo-resultados .ge-resultado").forEach((b) => {
    const dentro = miembros.some((m) => m.id === b.dataset.id);
    b.setAttribute("aria-pressed", String(dentro));
    b.disabled = lleno && !dentro;
  });
  document.getElementById("ge-van").innerHTML = miembros.map((m) => htmlAvatarPersonajeGrupo(gruposCache.personajes.get(m.id))).join("");
  document.getElementById("ge-cuantos").textContent = lleno ? `Ya son ${GRUPO_MAX_MIEMBROS}, el máximo` : miembros.length < GRUPO_MIN_MIEMBROS ? miembros.length ? "Falta 1 más" : "Elige al menos 2" : `${miembros.length} de ${GRUPO_MAX_MIEMBROS}`;
}
let buscarGrupoTimer = 0, buscarGrupoTurno = 0;
async function pintarResultadosGrupo() {
  const cont = document.getElementById("grupo-resultados");
  if (!cont || !editorGrupo) return;
  if (!CACHE.personajes) {
    try {
      CACHE.personajes = await listarPersonajes();
      CACHE.cacheTime.personajes = Date.now();
    } catch {
      CACHE.personajes = [];
    }
  }
  if (!editorGrupo) return;
  const editor = editorGrupo, q = normalizarParaBuscar(editor.q);
  const propios = (CACHE.personajes || []).filter((p) => !q || normalizarParaBuscar(p.nombre).includes(q));
  const turno = ++buscarGrupoTurno;
  const pintar = (comunidad) => {
    if (turno !== buscarGrupoTurno || editorGrupo !== editor) return;
    const fila = (p) => `<button type="button" class="ge-resultado" data-id="${escapeHtml(p.id)}">${htmlAvatarPersonajeGrupo(p)}<span>${escapeHtml(p.nombre)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>`;
    const vistos = new Set(propios.map((p) => p.id));
    const externos = (comunidad || []).filter((p) => !vistos.has(p.id));
    for (const p of [...propios, ...externos]) if (!gruposCache.personajes.has(p.id)) gruposCache.personajes.set(p.id, p);
    const partes = [];
    if (propios.length) partes.push(`<h3>Tus personajes</h3><div>${propios.slice(0, 30).map((p) => fila(p)).join("")}</div>`);
    if (propios.length > 30) partes.push('<p class="ge-ayuda">Tienes más. Búscalos por su nombre.</p>');
    if (externos.length) partes.push(`<h3>De la Comunidad</h3><div>${externos.slice(0, 20).map((p) => fila(p)).join("")}</div>`);
    if (comunidad === null) partes.push('<p class="ge-ayuda">Buscando en la Comunidad…</p>');
    else if (comunidad === undefined) partes.push('<p class="ge-ayuda">No se pudo cargar la Comunidad. Revisa tu conexión.</p>');
    else if (!partes.length) partes.push('<p class="ge-ayuda">No hay personajes con ese nombre.</p>');
    cont.innerHTML = partes.join("");
    marcarElegidosGrupo();
  };
  clearTimeout(buscarGrupoTimer);
  if (!q && editor.comunidad) return pintar(editor.comunidad);
  pintar(null);
  buscarGrupoTimer = setTimeout(async () => {
    try {
      const { filas } = await listarPersonajesComunidad({ q: editor.q, orden: "populares" });
      if (!q) editor.comunidad = filas || [];
      pintar(filas || []);
    } catch {
      pintar(void 0);
    }
  }, q ? 300 : 0);
}
function quitarMiembroGrupo(id) {
  editorGrupo.miembros = editorGrupo.miembros.filter((m) => m.id !== id);
  if (editorGrupo.elegido === id) editorGrupo.elegido = null;
}
async function asegurarCRGrupo() {
  if (usaCR()) return true;
  const total = (app.crSaldo.flash || 0) + (app.crSaldo.pro || 0);
  if (app.crSaldo.cargado && total > 0) {
    if (await confirmarSAIR("Los grupos usan Créditos de Rol", "En un grupo cada personaje piensa con su propia IA, así que solo funcionan con Créditos de Rol. ¿Cambiar a Créditos de Rol?", { aceptar: "Usar Créditos de Rol" })) {
      fijarMotorIA("cr", (app.crSaldo.flash || 0) > 0 ? "flash" : "pro");
      return true;
    }
    return false;
  }
  if (await confirmarSAIR("Exclusivo de Créditos de Rol", "En un grupo cada personaje piensa con su propia IA, así que los grupos solo funcionan con Créditos de Rol. Consigue un paquete para empezar.", { aceptar: "Ver paquetes" })) {
    if (document.getElementById("chat-view")?.classList.contains("visible")) document.getElementById("chat-back-btn")?.click();
    irATiendaCR();
  }
  return false;
}
export function exigirCRGrupo() {
  if (usaCR()) return true;
  asegurarCRGrupo();
  return false;
}
export function salirModoGrupo() {
  app.currentGrupo = null;
  app.mentesGrupo = { chatId: null, datos: {} };
  document.getElementById("chat-view")?.classList.remove("es-grupo");
  document.getElementById("grupo-estilos")?.remove();
}
function aplicarEstilosGrupo() {
  let st = document.getElementById("grupo-estilos");
  if (!st) {
    st = document.createElement("style");
    st.id = "grupo-estilos";
    document.head.appendChild(st);
  }
  st.textContent = miembrosGrupo().map((m) => {
    const img = sanitizeImageUrl(m.pj.avatar_url);
    return `.grupo-c-${m.indice}{--autor-color:${colorMiembro(m.pj)}}${img ? `.grupo-c-${m.indice} .grupo-autor-av{background-image:url("${img.replace(/["\\\n]/g, "")}");color:transparent}` : ""}`;
  }).join("");
}
export async function abrirChatGrupo(grupoId) {
  if (!await asegurarCRGrupo()) return;
  guardarBorradorAhora();
  const vista = dejarVistaChat(), sigue = () => vista === vistaChat;
  try {
    const { data: g, error } = await app.sbClient.from("grupos").select("id,nombre,escenario,miembros,relaciones,por_turno,actualizado_en").eq("id", grupoId).eq("user_id", app.currentUser.id).single();
    if (error) throw new Error(error.message);
    const mapa = await cargarPersonajesGrupo((g.miembros || []).map((m) => m.id), true);
    if (!sigue()) return;
    const personajes = /* @__PURE__ */ new Map();
    for (const m of g.miembros || []) if (mapa.get(m.id)?.system_prompt !== undefined) personajes.set(m.id, mapa.get(m.id));
    if (personajes.size < GRUPO_MIN_MIEMBROS) throw new Error("Este grupo necesita al menos 2 personajes disponibles. Edítalo y agrega otro.");
    salirModoGrupo();
    app.currentGrupo = { ...g, personajes };
    const primero = miembrosGrupo()[0].pj;
    app.currentCharacter = { id: g.id, nombre: g.nombre, avatar_url: primero.avatar_url, saludo: "", system_prompt: "", descripcion_corta: g.escenario || "", publico: false, theme_color: "#a855f7", intensidad: "suave", esGrupo: true };
    cargarLorebook(g.id).catch((err) => console.warn("⚠️ Lorebook:", err));
    app.currentChatId = null;
    await verificarYMostrarModalRol();
    if (!sigue()) return;
    await conVueloDePortada(g.id, () => {
      if (!sigue()) return;
      aplicarEstilosGrupo();
      const avatarEl = document.getElementById("chat-char-avatar");
      avatarEl.innerHTML = htmlMosaicoGrupo(miembrosGrupo().map((m) => m.pj));
      document.getElementById("chat-char-name").textContent = g.nombre;
      const mAv = document.getElementById("chat-mobile-avatar"), mNom = document.getElementById("chat-mobile-name");
      if (mAv) mAv.innerHTML = avatarEl.innerHTML;
      if (mNom) mNom.textContent = g.nombre;
      actualizarIndicadoresChat();
      prepararLateral();
      const chatViewEl = document.getElementById("chat-view");
      chatViewEl.classList.add("visible", "es-grupo");
      document.getElementById("dashboard").style.display = "none";
      document.body.style.overflow = "hidden";
      const color = "#a855f7";
      chatViewEl.style.setProperty("--pink", color);
      chatViewEl.style.setProperty("--pink-glow", hexToRgba(color, 0.35));
      chatViewEl.style.setProperty("--grad-main", `linear-gradient(135deg, ${color} 0%, var(--purple) 50%, var(--blue) 100%)`);
      chatViewEl.style.setProperty("--grad-main-hover", `linear-gradient(135deg, ${lightenColor(color, 15)} 0%, var(--purple) 50%, var(--blue) 100%)`);
      aplicarAvataresMensajes();
      aplicarFondoChat();
    });
    if (!sigue()) return;
    await renderChatList();
    if (!sigue()) return;
    animarLateral(1200);
    if (app.chatsCache.length) await seleccionarChat(app.chatsCache[0].id);
    else document.getElementById("chat-new-btn")?.click();
  } catch (err) {
    if (!sigue()) return;
    salirModoGrupo();
    showToast(traducirErrorGrupo(err), "error");
  }
}
export function autorMensajeGrupo(texto) {
  const t = String(texto || "");
  const miembros = miembrosGrupo().sort((a, b) => nombreMiembro(b).length - nombreMiembro(a).length);
  for (const m of miembros) {
    const n = nombreMiembro(m);
    if (t.startsWith(`${n}:`)) return { miembro: m, texto: t.slice(n.length + 1).replace(/^[ \t]+/, "") };
  }
  return { miembro: null, texto: t };
}
function htmlAutorGrupo(miembro) {
  if (!miembro) return "";
  return `<div class="grupo-autor"><span class="grupo-autor-av" aria-hidden="true">${escapeHtml(nombreMiembro(miembro).charAt(0).toUpperCase())}</span><span class="grupo-autor-nombre">${escapeHtml(nombreMiembro(miembro))}</span></div>`;
}
function marcarBurbujaGrupo(bubble, miembro) {
  bubble.classList.add("grupo-msg");
  [...bubble.classList].filter((c) => /^grupo-c-\d+$/.test(c)).forEach((c) => bubble.classList.remove(c));
  if (miembro) bubble.classList.add(`grupo-c-${miembro.indice}`);
}
export function htmlBurbujaGrupo(bubble, texto) {
  const { miembro, texto: visible } = autorMensajeGrupo(texto);
  marcarBurbujaGrupo(bubble, miembro);
  return htmlAutorGrupo(miembro) + renderMarkdown(visible);
}
export function tarjetaInicioGrupo() {
  const div = document.createElement("div");
  div.className = "grupo-inicio";
  const miembros = miembrosGrupo();
  div.innerHTML = `${htmlRepartoGrupo(miembros.map((m) => m.pj), "grupo-reparto grupo-inicio-reparto")}<h3>${escapeHtml(app.currentGrupo?.nombre || "Grupo")}</h3><p class="grupo-inicio-miembros">${escapeHtml(textoListaNombres(miembros.map(nombreMiembro)))}</p>${app.currentGrupo?.escenario ? `<p class="grupo-inicio-escena">${escapeHtml(escenaVisibleGrupo(app.currentGrupo.escenario))}</p>` : ""}<p class="grupo-inicio-ayuda">Escribe para entrar en la escena, o toca <strong>Seguir</strong> con la caja vacía para que empiecen ellos.</p>`;
  return div;
}
function claveMentes(chatId) {
  return `sair1_mentes_${chatId}`;
}
function normalizarMentes(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}
function fusionarMentes(a, b, cortados) {
  const fuera = cortados || /* @__PURE__ */ new Set();
  const salida = {};
  for (const id of /* @__PURE__ */ new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
    const da = a?.[id] && typeof a[id] === "object" ? a[id] : null;
    const db = b?.[id] && typeof b[id] === "object" ? b[id] : null;
    const [base, otro] = !da ? [db, null] : !db ? [da, null] : String(db.t || "") > String(da.t || "") ? [db, da] : [da, db];
    const entradas = /* @__PURE__ */ new Map();
    for (const e of [...Array.isArray(otro?.diario) ? otro.diario : [], ...Array.isArray(base.diario) ? base.diario : []]) {
      if (!e || typeof e !== "object" || fuera.has(String(e.msg))) continue;
      entradas.set(e.msg ? `m:${e.msg}` : `t:${e.t}|${e.texto}`, e);
    }
    const diario = [...entradas.values()].sort((x, y) => String(x.t || "").localeCompare(String(y.t || ""))).slice(-40);
    salida[id] = { ...otro || {}, ...base, diario, opina: { ...otro?.opina || {}, ...base.opina || {} } };
  }
  return salida;
}
export async function cargarMentesGrupo(chatId) {
  let local = {};
  try {
    local = normalizarMentes(JSON.parse(localStorage.getItem(claveMentes(chatId)) || "{}"));
  } catch {
  }
  app.mentesGrupo = { chatId, datos: local, cortados: /* @__PURE__ */ new Set() };
  try {
    const { data, error } = await app.sbClient.from("chats").select("mentes").eq("id", chatId).eq("user_id", app.currentUser.id).single();
    if (error) throw error;
    const nube = normalizarMentes(data?.mentes);
    if (app.mentesGrupo.chatId === chatId && Object.keys(nube).length) {
      app.mentesGrupo.datos = fusionarMentes(nube, app.mentesGrupo.datos, app.mentesGrupo.cortados);
      try {
        localStorage.setItem(claveMentes(chatId), JSON.stringify(app.mentesGrupo.datos));
      } catch {
      }
    }
  } catch (err) {
    console.warn("⚠️ Mentes del grupo:", err?.message || err);
  }
}
async function guardarMentesGrupo(estado = app.mentesGrupo) {
  const chatId = estado.chatId;
  if (!chatId) return;
  let datos = estado.datos, nubeLeida = false;
  try {
    const { data, error } = await app.sbClient.from("chats").select("mentes").eq("id", chatId).eq("user_id", app.currentUser.id).single();
    if (error) throw error;
    nubeLeida = true;
    const nube = normalizarMentes(data?.mentes);
    if (Object.keys(nube).length) datos = estado.datos = fusionarMentes(nube, estado.datos, estado.cortados);
  } catch (err) {
    console.warn("⚠️ No se pudieron leer los diarios del grupo:", err?.message || err);
  }
  try {
    localStorage.setItem(claveMentes(chatId), JSON.stringify(datos));
  } catch {
  }
  if (!nubeLeida) return;
  try {
    const { error } = await app.sbClient.from("chats").update({ mentes: datos }).eq("id", chatId).eq("user_id", app.currentUser.id);
    if (error) throw error;
  } catch (err) {
    console.warn("⚠️ No se pudieron guardar los diarios del grupo:", err?.message || err);
  }
}
function recortarTexto(t, max) {
  return String(t || "").replace(/\s+/g, " ").trim().slice(0, max);
}
function claveOpinionGrupo(nombre) {
  const n = normalizarParaBuscar(nombre);
  if (!n) return null;
  const usuario = normalizarParaBuscar(app.userRoleName || "");
  if (/\{\{user\}\}|^user$|^usuario$/.test(n) || usuario && n === usuario) return "user";
  const m = miembrosGrupo().find((x) => normalizarParaBuscar(nombreMiembro(x)) === n || normalizarParaBuscar(nombreMiembro(x)).split(" ")[0] === n.split(" ")[0]);
  return m ? m.id : null;
}
function aplicarMenteGrupo(miembro, mente, mensajeId) {
  if (!miembro || !mente || typeof mente !== "object") return;
  const datos = app.mentesGrupo.datos;
  const d = datos[miembro.id] && typeof datos[miembro.id] === "object" ? datos[miembro.id] : { diario: [], animo: "", quiere: "", opina: {} };
  if (!Array.isArray(d.diario)) d.diario = [];
  if (!d.opina || typeof d.opina !== "object") d.opina = {};
  const diario = recortarTexto(mente.diario, 500);
  d.t = (/* @__PURE__ */ new Date()).toISOString();
  if (diario) {
    d.diario = d.diario.filter((e) => e?.msg !== mensajeId);
    d.diario.push({ t: (/* @__PURE__ */ new Date()).toISOString(), texto: diario, msg: mensajeId || null });
    d.diario = d.diario.slice(-40);
  }
  if (mente.animo) d.animo = recortarTexto(mente.animo, 60);
  if (mente.quiere) d.quiere = recortarTexto(mente.quiere, 200);
  if (mente.opina && typeof mente.opina === "object") {
    for (const [k, v] of Object.entries(mente.opina).slice(0, 8)) {
      const clave = claveOpinionGrupo(k);
      if (clave && clave !== miembro.id && v) d.opina[clave] = recortarTexto(v, 240);
    }
  }
  datos[miembro.id] = d;
}
function podarMentesGrupo(idsCortados) {
  const ids = new Set((idsCortados || []).map(String));
  if (!ids.size) return;
  if (!(app.mentesGrupo.cortados instanceof Set)) app.mentesGrupo.cortados = /* @__PURE__ */ new Set();
  for (const id of ids) app.mentesGrupo.cortados.add(id);
  for (const d of Object.values(app.mentesGrupo.datos)) if (d && Array.isArray(d.diario)) d.diario = d.diario.filter((e) => !ids.has(String(e?.msg)));
}
function finObjetoJSON(t) {
  const inicio = t.search(/\S/);
  if (inicio < 0 || t[inicio] !== "{") return -1;
  let nivel = 0, enTexto = false, escape = false;
  for (let i = inicio; i < t.length; i++) {
    const c = t[i];
    if (enTexto) {
      if (escape) escape = false;
      else if (c === "\\") escape = true;
      else if (c === '"') enTexto = false;
    } else if (c === '"') enTexto = true;
    else if (c === "{") nivel++;
    else if (c === "}" && --nivel === 0) return i + 1;
  }
  return -1;
}
function separarMenteGrupo(texto) {
  const t = String(texto || "");
  const m = t.match(MARCA_MENTE);
  if (m && !t.slice(0, m.index).trim()) {
    const resto = t.slice(m.index + m[0].length);
    const d = resto.match(MARCA_DICE);
    if (d) return { visible: resto.slice(d.index + d[0].length), crudo: resto.slice(0, d.index) };
    const fin = finObjetoJSON(resto);
    if (fin < 0) return { visible: "", crudo: resto };
    return { visible: resto.slice(fin).replace(/^\s*\[\[?\s*D?I?C?E?\]?\]?/i, ""), crudo: resto.slice(0, fin) };
  }
  if (!m && /^\s*\[\[?\s*M?E?N?T?E?\]?$/i.test(t)) return { visible: "", crudo: "" };
  const sinDice = (s) => s.replace(MARCA_DICE, "");
  if (!m) return { visible: sinDice(t).replace(/\n?\s*\[\[?\s*M?E?N?T?E?\]?\s*$/i, ""), crudo: "" };
  return { visible: sinDice(t.slice(0, m.index)), crudo: t.slice(m.index + m[0].length) };
}
function limpiarVisibleGrupo(texto, nombre) {
  let t = String(texto || "").trim();
  const n = String(nombre || "").trim();
  if (n) {
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    t = t.replace(new RegExp(`^(?:\\*\\*)?${esc}(?:\\*\\*)?\\s*:\\s*(?:\\*\\*)?`, "i"), "").trim();
  }
  return t;
}
function leerMenteGrupo(crudo) {
  if (!String(crudo || "").trim()) return null;
  try {
    const j = extraerJSONDeTexto(crudo);
    return j && typeof j === "object" ? j : null;
  } catch {
    return null;
  }
}
function relacionGrupo(a, b) {
  return (app.currentGrupo?.relaciones || []).find((r) => r.a === a && r.b === b || r.a === b && r.b === a) || null;
}
function nombreParaOpinion(clave) {
  if (clave === "user") return "{{user}}";
  const m = miembrosGrupo().find((x) => x.id === clave);
  return m ? nombreMiembro(m) : null;
}
function bloqueMenteGrupo(miembro) {
  const d = app.mentesGrupo.datos[miembro.id];
  const titulo = `[TU MENTE · secreta: solo la conoces tú, ${nombreMiembro(miembro)}. Los demás NO saben nada de esto]`;
  if (!d || !(d.diario?.length || d.animo || d.quiere || Object.keys(d.opina || {}).length)) return `${titulo}\nTodavía no has escrito nada en tu diario.`;
  const lineas = [titulo];
  if (d.animo) lineas.push(`Cómo te sientes: ${d.animo}`);
  if (d.quiere) lineas.push(`Lo que quieres ahora: ${d.quiere}`);
  const opiniones = Object.entries(d.opina || {}).map(([k, v]) => [nombreParaOpinion(k), v]).filter(([n]) => n);
  if (opiniones.length) lineas.push(`Lo que piensas de cada uno:\n${opiniones.map(([n, v]) => `- ${n}: ${v}`).join("\n")}`);
  const ultimas = (d.diario || []).slice(-8).map((e) => `- ${e.texto}`);
  if (ultimas.length) lineas.push(`Lo último que escribiste en tu diario:\n${ultimas.join("\n")}`);
  return lineas.join("\n");
}
function fichaPersonajeGrupo(pj) {
  const nombre = String(pj.nombre || "").trim() || "el personaje";
  const ficha = promptPersonajeParaIA(pj.system_prompt).replace(/^\[Escenario\][ \t]*$/m, `[De dónde viene ${nombre} · es la situación de su chat a solas, NO lo que pasa en este grupo: la escena real es la de [LA ESCENA]]`);
  const saludo = String(pj.saludo || "").trim();
  const soloSaludo = !parsearSystemPrompt(pj.system_prompt).personalidad.trim();
  const desc = String(pj.descripcion_corta || "").trim();
  const extra = soloSaludo && saludo ? `${desc ? `[Descripción]\n${desc}\n\n` : ""}[Cómo se presentaba ${nombre} en su chat propio · solo para captar su voz, no es lo que está pasando ahora]\n${saludo.slice(0, 1500)}\n\nDeduce de ahí quién es ${nombre}, cómo habla y su tono, y mantenlos estables.` : "";
  return [ficha, extra].filter(Boolean).join("\n\n");
}
function baseRolGrupoSAIR(nombre) {
  return [
    "[CÓMO SE ROLEA EN UN GRUPO DE SAIR]",
    `Esto es un rol por chat en grupo: varios personajes en la misma escena y a cada uno lo lleva una IA distinta. Tú eres SOLO ${nombre} y sabes solo lo que ${nombre} sabe. Escribe como alguien metido en la escena: corto, vivo y fácil de entender a la primera.`,
    `- La ficha manda: ${nombre} es y habla como dice su ficha durante todo el chat. Sus emociones se notan a su manera; no se vuelve tímido, dulce o dramático si su ficha no lo es.`,
    `- Escribe solo lo que ${nombre} dice y hace ahora. Nunca hables, actúes ni decidas por {{user}} ni por otro personaje. Lo que escribe {{user}}, aunque no diga quién lo hace, lo hizo {{user}}. Si narra algo de otro personaje o del entorno, haz que pase y sigue desde ahí.`,
    "- Háblale a quien quieras de la escena y reacciona a los demás. Tienes tu propia agenda: no le das la razón a todos ni giras siempre alrededor de {{user}}.",
    `- Acciones entre *asteriscos* narradas en tercera persona (*${nombre} se cruza de brazos*) y diálogos sin comillas. Entre 20 y 110 palabras, uno o dos párrafos. No empieces con tu nombre seguido de dos puntos: la app ya muestra quién habla.`,
    "- Español latinoamericano de tú: nada de «vale», «tío», «pillar», «espabilar», «molar», «taco», «vosotros» ni voseo.",
    "- Varía los gestos y no uses los gastados (morderse el labio, lamerse o pasarse la lengua por los labios, soltar el aire).",
    "- Lo que piensas en secreto va en tu diario. Lo que ocultas sigue oculto hasta que decidas soltarlo o la historia lo saque.",
    "- Si tu ficha menciona a gente que no está en este grupo, solo aparece si ya salió en la conversación.",
    "- Mueve la escena y, de vez en cuando, déjale a {{user}} algo con qué responder, sin llenarlo de preguntas.",
    "- Respeta lo que ya pasó: lo que se dijo, quién tiene cada cosa, dónde está cada uno y qué hora es."
  ].join("\n");
}
function promptSistemaPersonajeGrupo(miembro, resumen) {
  const pj = miembro.pj, nombre = nombreMiembro(miembro);
  const partes = [baseRolGrupoSAIR(nombre), `[TU PERSONAJE: ${nombre}]\n${fichaPersonajeGrupo(pj)}`];
  const papel = [miembro.papel ? `Tu papel en este grupo: ${miembro.papel}.` : "", GRUPO_PROTAGONISMO_TEXTO[miembro.protagonismo] || ""].filter(Boolean).join(" ");
  if (papel) partes.push(`[TU PAPEL EN EL GRUPO]\n${papel}`);
  partes.push(`[LA ESCENA · grupo «${app.currentGrupo.nombre}»]\n${String(app.currentGrupo.escenario || "").trim() || "No hay escena escrita: arranca desde lo que ya pasó en la conversación."}\nEsta es la situación real de ahora. Si tu ficha cuenta otro lugar o cómo conociste a {{user}}, eso es de tu chat a solas: aquí no pasó.`);
  const otros = miembrosGrupo().filter((m) => m.id !== miembro.id).map((m) => {
    const r = relacionGrupo(miembro.id, m.id);
    const rel = r && (r.tipo !== "normal" || r.nota) ? ` Entre ustedes: ${[GRUPO_RELACION_TEXTO[r.tipo], r.nota].filter(Boolean).join(" · ")}.` : "";
    const papelOtro = m.papel ? ` Su papel: ${m.papel}.` : "";
    const desc = recortarTexto(m.pj.descripcion_corta, 220);
    return `- ${nombreMiembro(m)}: ${desc || "otro personaje del grupo"}.${papelOtro}${rel}`;
  });
  otros.push(`- {{user}}: ${notaRolPorDefecto()}`);
  partes.push(`[LOS DEMÁS EN LA ESCENA · lo que se ve de ellos, no lo que piensan. Sus presentaciones se escribieron para sus chats a solas: lo que dicen de «tú» o de dónde están no pasa en esta escena]\n${otros.join("\n")}`);
  const trasfondo = bloqueNotasRolTrasfondo();
  if (trasfondo) partes.push(trasfondo);
  partes.push(bloqueMenteGrupo(miembro));
  if (resumen) partes.push(`[MEMORIA DEL CHAT · lo que ya pasó antes de los mensajes de abajo]:\n${resumen}\n[FIN DE LA MEMORIA]\nSigue desde ahí respetando los hechos, quién hizo qué, los objetos, el lugar y el momento. Los «Datos fijos» son verdad: si alguien los pregunta o los usa, dilos tal cual. Tu personalidad y tu forma de hablar salen de tu ficha: si la memoria te describe distinto, manda la ficha.`);
  const fijados = typeof bloqueFijadosParaIA === "function" ? bloqueFijadosParaIA(app.currentGrupo.nombre) : "";
  if (fijados) partes.push(fijados);
  partes.push(`[Final] Eres solo ${nombre}. Escribe solo lo que hace y dice ${nombre}. Cada respuesta tuya empieza con [[MENTE]] y tu JSON secreto, y sigue con [[DICE]] y tu mensaje.`);
  return partes.join("\n\n");
}
function instruccionTurnoGrupo(miembro, sinUsuario, gestos, { sinSujeto = [], gastados = [], espana = "" } = {}) {
  const nombre = nombreMiembro(miembro);
  return [
    `[TU TURNO · ${nombre}] Reacciona ahora como ${nombre} a lo último que pasó${sinUsuario ? " (nadie te habló a ti en particular: sigue la escena por tu cuenta, háblale a quien quieras o reacciona a los demás)" : ""}. Escribe solo el mensaje de ${nombre} y arranca con lo que hace o contesta, no repitiendo palabras de lo último que se dijo.`,
    "Antes de escribir, repasa lo último que pasó: lo que hizo {{user}} lo hizo {{user}}, aunque no diga quién; fíjate en quién tiene ahora cada objeto (si alguien se lo pasó o se lo quitó a otro, ya no lo tiene el de antes) y dónde está cada uno. No lo contradigas.",
    sinSujeto.length ? `En su último mensaje {{user}} escribió ${sinSujeto.map((f) => `«*${f}*»`).join(" y ")}: si la frase no dice que lo hace otro, eso lo hace o le pasa a {{user}} mismo, no a otro personaje.` : "",
    gestos.length ? `Ya usaste esto en tus últimos mensajes, así que NO lo repitas: ${gestos.map((g) => `«${g}»`).join(", ")}.` : "",
    gastados.length ? `Se te colaron gestos gastados (${gastados.join(", ")}): no los vuelvas a usar.` : "",
    espana,
    `FORMATO OBLIGATORIO, siempre en este orden:`,
    `1) Primero ${nombre} piensa en secreto: escribe exactamente [[MENTE]] y, en una sola línea, este JSON:`,
    '{"ahora":"una frase con dónde está cada uno y quién tiene ahora cada objeto importante, según lo último que pasó","diario":"1 a 3 frases en primera persona, como en un diario íntimo: lo que acaba de pasar, lo que sientes de verdad aunque no lo digas y lo que vas a hacer","animo":"2 a 4 palabras","quiere":"lo que quieres lograr ahora, en una frase corta","opina":{"Nombre":"lo que piensas ahora de esa persona, en una frase"}}',
    'En "opina" pon solo a quienes cambió tu opinión (usa {{user}} para el usuario).',
    `2) Después escribe exactamente [[DICE]] y debajo el mensaje de ${nombre}. Nada más después del mensaje.`
  ].filter(Boolean).join("\n");
}
function turnosPersonajeGrupo(miembro, contexto) {
  const turnos = [];
  for (const m of contexto) {
    if (m.rol === "user") turnos.push({ rol: "user", texto: `{{user}}: ${contenidoVariante(m)}` });
    else if (m.rol === "assistant") {
      const c = contenidoVariante(m), a = autorMensajeGrupo(c);
      if (a.miembro && a.miembro.id === miembro.id) turnos.push({ rol: "assistant", texto: a.texto });
      else turnos.push({ rol: "user", texto: a.miembro ? c : `(Narración) ${c}` });
    }
  }
  return turnos;
}
function propiosDeMiembro(miembro, contexto) {
  return contexto.filter((m) => m.rol === "assistant").map((m) => autorMensajeGrupo(contenidoVariante(m))).filter((a) => a.miembro && a.miembro.id === miembro.id).map((a) => ({ rol: "assistant", contenido: a.texto }));
}
function lineaMensajeGrupo(m) {
  const c = contenidoVariante(m);
  if (m.rol === "user") return `{{user}}: ${c}`;
  return autorMensajeGrupo(c).miembro ? c : `Narración: ${c}`;
}
async function generarMensajePersonajeGrupo(origen, miembro, contexto, bubble, textoUsuario) {
  const resumen = contexto.filter((m) => m.rol === "summary").map((s) => s.contenido).join("\n\n");
  const conversacion = contexto.filter((m) => m.rol === "user" || m.rol === "assistant");
  const sistema = promptSistemaPersonajeGrupo(miembro, resumen);
  const turnos = turnosPersonajeGrupo(miembro, conversacion);
  const plano = conversacion.map((m) => ({ rol: m.rol, contenido: contenidoVariante(m) }));
  const contextoDinamico = anexarLorebookAlPrompt(plano, textoUsuario || "", "").trim();
  const propios = propiosDeMiembro(miembro, conversacion);
  const gestos = gestosRepetidosIA(propios);
  const extras = { sinSujeto: textoUsuario ? accionesSinSujetoUsuario(textoUsuario, conversacion) : [], gastados: gestosGastadosIA(propios), espana: avisoCastellanismos(propios, miembro.pj?.system_prompt) };
  const cierre = `${contextoDinamico ? `[CONTEXTO PARA ESTA RESPUESTA · no lo menciones ni lo cites, solo úsalo]\n${contextoDinamico}\n[FIN DEL CONTEXTO]\n\n` : ""}${instruccionTurnoGrupo(miembro, !textoUsuario, gestos, extras)}`;
  turnos.push({ rol: "user", texto: cierre });
  const giro = bloqueGiro(origen.giro);
  if (giro) turnos.push({ rol: "user", texto: giro });
  const lista = mensajesParaCR(sistema, turnos);
  const nombre = nombreMiembro(miembro);
  let texto = "", ultimoPintado = 0;
  marcarBurbujaGrupo(bubble, miembro);
  const pintar = (final) => {
    const visible = limpiarVisibleGrupo(separarMenteGrupo(texto).visible, nombre);
    app.streamTextoActual = visible;
    if (!final && /^\s*\[\[?[a-z]{0,6}$/i.test(visible)) return;
    bubble.innerHTML = htmlAutorGrupo(miembro) + (visible ? renderMarkdown(visible) : '<div class="typing-indicator"><span></span><span></span><span></span></div>') + (final ? "" : '<span class="streaming-cursor"></span>');
    if (bubble.isConnected) scrollChatToBottom();
  };
  pintar(false);
  for await (const t of streamCR({ accion: "grupo_personaje", mensajes: lista, conAbort: true, chatId: origen.chatId })) {
    texto += t;
    const ahora = performance.now();
    if (ahora - ultimoPintado > 70) {
      ultimoPintado = ahora;
      pintar(false);
    }
  }
  const { visible, crudo } = separarMenteGrupo(texto);
  const limpio = limpiarVisibleGrupo(visible, nombre);
  return { texto: limpio, mente: leerMenteGrupo(crudo) };
}
function mencionadosEnTexto(texto, miembros) {
  const t = ` ${normalizarParaBuscar(texto || "")} `;
  if (!t.trim()) return [];
  return miembros.map((m) => {
    const n = normalizarParaBuscar(nombreMiembro(m));
    const primero = n.split(" ")[0];
    if (!n) return null;
    const completo = t.search(new RegExp(`(^|[^a-z0-9ñ])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9ñ]|$)`));
    const corto = primero.length >= 3 ? t.search(new RegExp(`(^|[^a-z0-9ñ])${primero.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9ñ]|$)`)) : -1;
    const pos = completo >= 0 ? completo : corto;
    return pos >= 0 ? { m, pos } : null;
  }).filter(Boolean).sort((a, b) => a.pos - b.pos).map((x) => x.m);
}
function elegirHablantesLocal(miembros, ultimoAutor, maximo, forzados) {
  const pesos = { mucho: 4, normal: 2, poco: 1, callado: 0 };
  const candidatos = miembros.filter((m) => !forzados.includes(m) && m.id !== ultimoAutor && (pesos[m.protagonismo] ?? 2) > 0);
  const elegidos = [...forzados];
  while (elegidos.length < Math.max(1, Math.min(maximo, forzados.length || 1)) && candidatos.length) {
    const total = candidatos.reduce((s, m) => s + (pesos[m.protagonismo] ?? 2), 0);
    let r = Math.random() * total, i = 0;
    for (; i < candidatos.length; i++) {
      r -= pesos[candidatos[i].protagonismo] ?? 2;
      if (r <= 0) break;
    }
    elegidos.push(candidatos.splice(Math.min(i, candidatos.length - 1), 1)[0]);
  }
  if (!elegidos.length) elegidos.push(miembros.find((m) => m.id !== ultimoAutor) || miembros[0]);
  return elegidos;
}
function miembroPorNombre(nombre, miembros) {
  const n = normalizarParaBuscar(nombre);
  if (!n) return null;
  return miembros.find((m) => normalizarParaBuscar(nombreMiembro(m)) === n) || miembros.find((m) => normalizarParaBuscar(nombreMiembro(m)).split(" ")[0] === n.split(" ")[0]) || null;
}
async function elegirHablantesGrupo(origen, contexto, textoUsuario) {
  const miembros = miembrosGrupo();
  const maximo = Math.min(Math.max(Number(app.currentGrupo.por_turno) || 2, 1), 3);
  const conversacion = contexto.filter((m) => m.rol === "user" || m.rol === "assistant");
  const ultimo = conversacion[conversacion.length - 1];
  const ultimoAutor = ultimo && ultimo.rol === "assistant" ? autorMensajeGrupo(contenidoVariante(ultimo)).miembro?.id || null : null;
  const forzados = mencionadosEnTexto(textoUsuario, miembros).slice(0, maximo);
  if (forzados.length >= maximo) return forzados;
  const fichas = miembros.map((m) => {
    const d = app.mentesGrupo.datos[m.id] || {};
    return `- ${nombreMiembro(m)}: ${recortarTexto(m.pj.descripcion_corta, 200) || "personaje del grupo"}. Cuánto habla: ${GRUPO_PROTAGONISMOS[m.protagonismo] || "Normal"}.${m.papel ? ` Papel: ${m.papel}.` : ""}${d.quiere ? ` Quiere ahora: ${d.quiere}.` : ""}${d.animo ? ` Ánimo: ${d.animo}.` : ""}`;
  });
  const relaciones = (app.currentGrupo.relaciones || []).map((r) => {
    const a = miembros.find((m) => m.id === r.a), b = miembros.find((m) => m.id === r.b);
    if (!a || !b || r.tipo === "normal" && !r.nota) return "";
    return `- ${nombreMiembro(a)} y ${nombreMiembro(b)}: ${[GRUPO_RELACIONES[r.tipo], r.nota].filter(Boolean).join(" · ")}`;
  }).filter(Boolean);
  const sistema = [
    `[GRUPO «${app.currentGrupo.nombre}»]`,
    String(app.currentGrupo.escenario || "").trim() || "Sin escena escrita.",
    "",
    "[PERSONAJES · sus presentaciones son de sus chats a solas; la escena real es la de arriba]",
    ...fichas,
    ...relaciones.length ? ["", "[RELACIONES]", ...relaciones] : [],
    "",
    "[CÓMO ELEGIR]",
    `- Elige entre 1 y ${maximo} personajes que reaccionarían ahora de forma natural, en el orden en que hablarían.`,
    "- Si {{user}} le habla a alguien por su nombre o le pregunta algo, ese personaje va primero.",
    "- «Solo si le hablan»: solo entra si alguien le habla o lo nombra directamente.",
    "- «Habla poco»: entra rara vez, cuando de verdad tiene algo que decir. «Habla mucho»: entra seguido.",
    "- Reparte el protagonismo según lo que cada uno quiere y siente: no elijas siempre a los mismos.",
    "- Si solo uno tiene motivo para hablar, elige solo a ese.",
    'Responde solo con este JSON: {"hablan":["Nombre","Nombre"]}'
  ].join("\n");
  const transcripcion = conversacion.slice(-14).map(lineaMensajeGrupo).join("\n\n");
  const resumen = contexto.filter((m) => m.rol === "summary").map((s) => s.contenido).join("\n\n").slice(-3e3);
  const contenido = `${resumen ? `[MEMORIA]\n${resumen}\n\n` : ""}[CONVERSACIÓN RECIENTE]\n${transcripcion || "(Todavía no ha pasado nada: la escena está por empezar.)"}\n\n${textoUsuario ? "Lo último lo escribió {{user}}." : "{{user}} no escribió nada esta vez: la escena sigue entre los personajes."}\n\nResponde solo con el JSON, con 1 a ${maximo} nombres exactos de la lista de personajes.`;
  let nombres = [];
  try {
    const { texto } = await peticionCRTexto({ systemPrompt: sistema, contenido, accion: "grupo_director", chatId: origen.chatId });
    const j = extraerJSONDeTexto(texto);
    nombres = Array.isArray(j?.hablan) ? j.hablan : [];
  } catch (err) {
    if (app.generacionCancelada || turnoGrupoCancelado || err?.codigo === "SALDO_INSUFICIENTE") throw err;
    console.warn("⚠️ Director del grupo:", err?.message || err);
    nombres = [];
  }
  const elegidos = [...forzados];
  for (const n of nombres) {
    const m = miembroPorNombre(String(n || ""), miembros);
    if (m && !elegidos.includes(m)) elegidos.push(m);
  }
  const lista = elegidos.length ? elegidos : elegirHablantesLocal(miembros, ultimoAutor, maximo, forzados);
  return lista.slice(0, maximo);
}
function burbujaPensandoGrupo() {
  document.getElementById("chat-empty")?.remove();
  document.querySelector("#chat-messages .grupo-inicio")?.remove();
  const b = agregarBubble("", "assistant", false);
  b.classList.add("grupo-pensando");
  b.innerHTML = `<span class="grupo-pensando-avs" aria-hidden="true">${miembrosGrupo().map((m, i) => htmlAvatarPersonajeGrupo(m.pj, "grupo-av grupo-av-mini").replace('style="', `style="--i:${i};`)).join("")}</span><span class="grupo-pensando-texto">Decidiendo quién habla</span>`;
  return b;
}
function cerrarTurnoGrupoUI() {
  app.historialTotalMensajes = Math.max(app.historialTotalMensajes, contarMensajesVisibles());
  app.chatOffset = contarMensajesVisibles();
  renderizarChatPaginado();
  refrescarMedidorContexto();
}
function anotarMensajeGrupo(origen, msg) {
  if (app.currentChatId === origen.chatId && !app.historialCompleto.some((m) => m.id === msg.id)) app.historialCompleto.push(msg);
}
async function cerrarTurnoGrupo(origen, aviso) {
  await conOrigen(origen, () => guardarMentesGrupo());
  origen.bubble = null;
  if (origenEnVista(origen)) cerrarTurnoGrupoUI();
  else await cerrarFueraDeVista(origen, aviso);
}
export async function ejecutarTurnoGrupo({ textoUsuario = null, origen = null } = {}) {
  if (!origen && (!app.currentGrupo || !app.currentChatId)) return;
  if (!origen) origen = empezarGeneracion();
  turnoGrupoCancelado = false;
  actualizarEstadoBotonEnviar();
  const chatId = origen.chatId;
  let bubble = origenEnVista(origen) ? burbujaPensandoGrupo() : nuevaBurbujaRespuesta(origen), escribioAlguien = false, miembroActual = null;
  origen.bubble = bubble;
  try {
    await fijarVariantesElegidas(origen.contexto.historial);
    const { mensajes } = await cargarHistorialCompleto(chatId);
    const { historialProcesado, historialGuardar, necesitaActualizacion } = await procesarHistorialSiEsNecesario(mensajes, { origen });
    if (necesitaActualizacion) await actualizarHistorialChat(chatId, historialGuardar || historialProcesado);
    const contexto = historialProcesado.slice();
    const hablantes = await conOrigen(origen, () => elegirHablantesGrupo(origen, contexto, textoUsuario));
    for (const miembro of hablantes) {
      if (turnoGrupoCancelado || app.generacionCancelada) break;
      miembroActual = miembro;
      bubble.className = "message-bubble assistant";
      bubble.removeAttribute("data-mensaje-id");
      const { texto, mente } = await conOrigen(origen, () => generarMensajePersonajeGrupo(origen, miembro, contexto, bubble, textoUsuario));
      if (!texto.trim()) throw new Error(`${nombreMiembro(miembro)} no alcanzó a responder. Intenta de nuevo.`);
      const msg = await guardarMensaje(chatId, "assistant", `${nombreMiembro(miembro)}: ${texto}`);
      escribioAlguien = true;
      bubble.dataset.mensajeId = msg.id;
      bubble.dataset.originalText = msg.contenido;
      conOrigen(origen, () => {
        bubble.innerHTML = htmlBurbujaGrupo(bubble, msg.contenido);
        agregarBotones(bubble, "assistant");
        aplicarMenteGrupo(miembro, mente, msg.id);
      });
      anotarMensajeGrupo(origen, msg);
      contexto.push(msg);
      if (razonAvisoNormas(texto) !== null) break;
      miembroActual = null;
      if (hablantes.indexOf(miembro) < hablantes.length - 1 && !turnoGrupoCancelado) bubble = nuevaBurbujaRespuesta(origen);
    }
    if (!escribioAlguien) bubble.remove();
    else if (bubble && !bubble.dataset.mensajeId) bubble.remove();
    await cerrarTurnoGrupo(origen, `💬 «${nombreOrigen(origen)}» te respondió en el otro chat`);
  } catch (err) {
    const cancelado = app.generacionCancelada || turnoGrupoCancelado;
    app.generacionCancelada = false;
    if (cancelado) {
      const parcial = String(app.streamTextoActual || "").trim();
      if (miembroActual && parcial && bubble && !bubble.dataset.mensajeId) {
        try {
          const msg = await guardarMensaje(chatId, "assistant", `${nombreMiembro(miembroActual)}: ${parcial}`);
          anotarMensajeGrupo(origen, msg);
        } catch {
        }
      }
      await cerrarTurnoGrupo(origen, "⏹️ Turno detenido");
      if (app.currentChatId === chatId) showToast("⏹️ Turno detenido");
      return;
    }
    if (escribioAlguien) await conOrigen(origen, () => guardarMentesGrupo());
    if (!bubble || bubble.dataset.mensajeId) bubble = nuevaBurbujaRespuesta(origen);
    bubble.classList.remove("grupo-pensando", "grupo-msg");
    mostrarErrorEnBurbuja(origen, bubble, err, textoUsuario || "");
  } finally {
    turnoGrupoCancelado = false;
    finalizarGeneracionUI(origen);
  }
}
export async function regenerarMensajeGrupo(mensajeId, bubbleElement, { giro = "", cortes = 0 } = {}) {
  if (app.isStreaming) {
    showToast("Espera a que termine la respuesta actual", "error");
    return;
  }
  if (!exigirCRGrupo()) return;
  let historialOriginal = null, origen = empezarGeneracion();
  turnoGrupoCancelado = false;
  const chatId = origen.chatId;
  try {
    const { mensajes } = await cargarHistorialCompleto(chatId);
    const idx = mensajes.findIndex((m) => m.id === mensajeId);
    if (idx < 0 || mensajes[idx].rol !== "assistant") throw new Error("Mensaje no encontrado");
    const objetivo = mensajes[idx];
    const autor = autorMensajeGrupo(contenidoVariante(objetivo)).miembro;
    if (!autor) throw new Error("No se sabe qué personaje escribió este mensaje, así que no se puede regenerar");
    const esUltimo = idx === mensajes.length - 1;
    if (esUltimo && variantesDe(objetivo).length >= MAX_VARIANTES) throw new Error(`Este mensaje ya tiene ${MAX_VARIANTES} versiones. Elige una`);
    if (!esUltimo) {
      if (cortes !== mensajes.length - idx - 1) {
        const sigue = await confirmarCorteChat(origen, "¿Regenerar este mensaje?", mensajes.length - idx - 1, "Regenerar");
        if (!sigue) return;
        origen = sigue;
      }
      historialOriginal = copiarHistorial(mensajes);
      const cortados = mensajes.slice(idx + 1).map((m) => String(m.id));
      const conservar = mensajes.slice(0, idx + 1);
      if (app.currentChatId === chatId) establecerHistorialChat(conservar);
      await actualizarHistorialChat(chatId, conservar);
      ajustarFijadosTrasCorte(cortados, {}, chatId);
      conOrigen(origen, () => podarMentesGrupo(cortados));
    }
    if (giro) origen.giro = { texto: giro, descartada: autorMensajeGrupo(contenidoVariante(objetivo)).texto };
    const base = mensajes.slice(0, idx);
    const { historialProcesado, historialGuardar, necesitaActualizacion } = await procesarHistorialSiEsNecesario(base, { origen });
    if (necesitaActualizacion) {
      const conResumen = [...historialGuardar || historialProcesado, objetivo];
      await actualizarHistorialChat(chatId, conResumen);
      if (app.currentChatId === chatId) establecerHistorialChat(conResumen);
    }
    const bubble = document.querySelector(`.message-bubble[data-mensaje-id="${mensajeId}"]`) || bubbleElement;
    if (!bubble) throw new Error("No se encontró el mensaje en pantalla");
    origen.bubble = bubble;
    excluirFijadosDe(origen, [String(mensajeId)]);
    const ultimoUser = [...base].reverse().find((m) => m.rol === "user");
    const { texto, mente } = await conOrigen(origen, () => generarMensajePersonajeGrupo(origen, autor, historialProcesado, bubble, ultimoUser ? contenidoVariante(ultimoUser) : null));
    if (!texto.trim()) throw new Error("La IA no generó ninguna respuesta");
    const enMemoria = origenEnVista(origen) && app.historialCompleto.find((m) => String(m.id) === String(mensajeId)) || objetivo;
    const lista = variantesDe(enMemoria).slice();
    lista.push(`${nombreMiembro(autor)}: ${texto}`);
    enMemoria.variantes = lista.slice(-MAX_VARIANTES);
    enMemoria.variante_activa = enMemoria.variantes.length - 1;
    enMemoria.contenido = enMemoria.variantes[enMemoria.variante_activa];
    await persistirVariantes(enMemoria);
    conOrigen(origen, () => aplicarMenteGrupo(autor, mente, mensajeId));
    await conOrigen(origen, () => guardarMentesGrupo());
    if (!origenEnVista(origen)) {
      await cerrarFueraDeVista(origen, `✅ Versión ${enMemoria.variantes.length} generada en el otro chat`);
      return;
    }
    origen.bubble = null;
    actualizarBubbleVariante(bubble, enMemoria);
    showToast(`✅ Versión ${enMemoria.variantes.length} generada · usa ‹ › para comparar`);
  } catch (err) {
    const restaurado = await restaurarTrasFallo(origen, err, historialOriginal, "regenerar");
    if (!historialOriginal && app.currentChatId === chatId) {
      const { mensajes } = await cargarHistorialCompleto(chatId).catch(() => ({ mensajes: null }));
      if (mensajes && app.currentChatId === chatId) establecerHistorialChat(mensajes, { scrollToBottom: false });
    }
    if (!restaurado) showToast(`❌ ${err.message}`, "error");
  } finally {
    finalizarGeneracionUI(origen);
  }
}
export async function guardarEdicionGrupo(bubble) {
  if (app.isStreaming) return;
  const nuevoTexto = bubble.querySelector(".edit-textarea")?.value.trim();
  const mensajeId = bubble.dataset.mensajeId;
  if (!nuevoTexto) {
    showToast("El mensaje no puede estar vacío", "error");
    return;
  }
  if (!exigirCRGrupo()) return;
  let origen = empezarGeneracion();
  const chatId = origen.chatId;
  try {
    const { mensajes } = await cargarHistorialCompleto(chatId);
    const idx = mensajes.findIndex((m) => m.id === mensajeId);
    if (idx < 0 || mensajes[idx].rol !== "user") throw new Error("Mensaje no encontrado");
    const cortados = mensajes.slice(idx).map((m) => String(m.id));
    if (cortados.length > 1) {
      const sigue = await confirmarCorteChat(origen, "¿Editar y seguir desde aquí?", cortados.length - 1, "Editar");
      if (!sigue) return;
      origen = sigue;
    }
    const nuevoMsg = { id: nuevoIdMensaje(), rol: "user", contenido: nuevoTexto };
    const base = [...mensajes.slice(0, idx), nuevoMsg];
    if (app.currentChatId === chatId) establecerHistorialChat(base);
    await actualizarHistorialChat(chatId, base);
    ajustarFijadosTrasCorte(cortados, { [String(mensajeId)]: { id: nuevoMsg.id, texto: nuevoTexto } }, chatId);
    conOrigen(origen, () => podarMentesGrupo(cortados));
    app.ultimoMensajeEnviado = nuevoTexto;
    await ejecutarTurnoGrupo({ textoUsuario: nuevoTexto, origen });
  } catch (err) {
    showToast(`❌ ${err.message}`, "error");
  } finally {
    finalizarGeneracionUI(origen);
  }
}
function fechaDiarioGrupo(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
export function abrirMentesGrupo(miembroId = null) {
  if (!app.currentGrupo) return;
  const miembros = miembrosGrupo();
  const activo = miembros.find((m) => m.id === miembroId) || miembros[0];
  const cont = document.getElementById("diario-content");
  if (!activo) {
    cont.innerHTML = htmlVacioHistoria("Este grupo no tiene personajes", "Edita el grupo y agrega alguno para ver su diario.");
    pieHistoria("diario", "");
    mostrarSeccionHistoria("diario");
    return;
  }
  document.getElementById("hi-diario-ayuda").textContent = "Lo que cada uno piensa y no dice en voz alta. Solo tú lo puedes leer.";
  const pestañas = `<div class="mentes-pestanas" role="tablist" aria-label="Personajes del grupo">${miembros.map((m) => `<button type="button" role="tab" class="mentes-pestana" data-id="${escapeHtml(m.id)}" aria-selected="${m === activo}" style="--c:${colorMiembro(m.pj)}">${htmlAvatarPersonajeGrupo(m.pj)}<span>${escapeHtml(nombreMiembro(m))}</span></button>`).join("")}</div>`;
  const d = app.mentesGrupo.datos[activo.id] || {};
  const nombreActivo = escapeHtml(nombreMiembro(activo));
  const avatarSobre = (clave) => {
    if (clave !== "user") return htmlAvatarPersonajeGrupo(miembros.find((x) => x.id === clave)?.pj, "grupo-av grupo-av-mini");
    const img = sanitizeImageUrl(app.userAvatarUrl);
    return `<span class="grupo-av grupo-av-mini mentes-av-tu" aria-hidden="true">${img ? `<img src="${img.replace(/"/g, "&quot;")}" alt="" loading="lazy">` : escapeHtml(String(app.userRoleName || app.userUsername || "T").charAt(0).toUpperCase())}</span>`;
  };
  const opiniones = Object.entries(d.opina || {}).map(([k, v]) => [k, nombreParaOpinion(k), v]).filter(([, n]) => n).map(([k, n, v]) => `<li>${avatarSobre(k)}<div><span class="mentes-sobre">Sobre ${escapeHtml(k === "user" ? app.userRoleName || "ti" : n)}</span><p>${escapeHtml(reemplazarUserEnTexto(v))}</p></div></li>`).join("");
  const entradas = (d.diario || []).slice().reverse().map((e) => `<li class="mentes-entrada"><time>${escapeHtml(fechaDiarioGrupo(e.t))}</time><p>${escapeHtml(reemplazarUserEnTexto(e.texto))}</p></li>`).join("");
  const vacio = !entradas && !d.animo && !d.quiere && !opiniones;
  const estado = d.animo || d.quiere ? `<dl class="mentes-estado">${d.animo ? `<div><dt>Se siente</dt><dd>${escapeHtml(reemplazarUserEnTexto(d.animo))}</dd></div>` : ""}${d.quiere ? `<div><dt>Quiere</dt><dd>${escapeHtml(reemplazarUserEnTexto(d.quiere))}</dd></div>` : ""}</dl>` : "";
  cont.innerHTML = `${pestañas}<div class="mentes-panel" role="tabpanel" style="--c:${colorMiembro(activo.pj)}">${vacio ? `<div class="mentes-vacio"><p>${nombreActivo} todavía no ha escrito nada.</p><span>Su diario se llena solo cada vez que habla en la historia.</span></div>` : `${estado}${entradas ? `<h3 class="mentes-sub">Su diario</h3><ol class="mentes-diario">${entradas}</ol>` : ""}${opiniones ? `<h3 class="mentes-sub">Lo que piensa de los demás</h3><ul class="mentes-opiniones">${opiniones}</ul>` : ""}`}</div>`;
  cont.querySelectorAll(".mentes-pestana").forEach((b) => b.addEventListener("click", () => abrirMentesGrupo(b.dataset.id)));
  pieHistoria("diario", "Se escribe solo cada vez que alguien habla.");
  mostrarSeccionHistoria("diario");
}
export { gruposCache };
export function iniciar() {
document.getElementById("characters-container")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-grupo-accion]");
  if (!btn || app.currentView !== "grupos") return;
  const id = btn.dataset.id, accion = btn.dataset.grupoAccion;
  cerrarMenusTarjetas();
  if (accion === "crear") abrirEditorGrupo();
  else if (accion === "chatear") abrirChatGrupo(id);
  else if (accion === "editar") abrirEditorGrupo(gruposCache.lista.find((g) => g.id === id) || null);
  else if (accion === "borrar") borrarGrupo(id);
});
document.getElementById("ge-volver")?.addEventListener("click", () => mostrarBuscadorGrupo(false));
document.getElementById("grupo-modal")?.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !editorGrupo?.buscando) return;
  e.preventDefault();
  e.stopPropagation();
  mostrarBuscadorGrupo(false);
});
window.visualViewport?.addEventListener("resize", () => document.getElementById("grupo-buscador").style.setProperty("--visible", `${Math.round(window.visualViewport.height * window.visualViewport.scale)}px`));
document.getElementById("grupo-buscar-listo")?.addEventListener("click", () => mostrarBuscadorGrupo(false));
document.getElementById("grupo-buscar")?.addEventListener("input", (e) => {
  if (!editorGrupo) return;
  editorGrupo.q = e.target.value.trim().slice(0, 60);
  pintarResultadosGrupo();
});
document.getElementById("grupo-buscar")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") e.target.blur();
});
document.getElementById("grupo-resultados")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".ge-resultado");
  if (!btn || btn.disabled || !editorGrupo) return;
  const id = btn.dataset.id;
  if (editorGrupo.miembros.some((m) => m.id === id)) quitarMiembroGrupo(id);
  else if (editorGrupo.miembros.length < GRUPO_MAX_MIEMBROS) editorGrupo.miembros.push({ id, papel: "", protagonismo: "normal" });
  marcarElegidosGrupo();
});
document.getElementById("grupo-miembros")?.addEventListener("click", (e) => {
  if (!editorGrupo) return;
  if (e.target.closest("[data-agregar]")) {
    mostrarBuscadorGrupo(true);
    return;
  }
  const btn = e.target.closest(".ge-pj");
  if (!btn) return;
  editorGrupo.elegido = editorGrupo.elegido === btn.dataset.id ? null : btn.dataset.id;
  pintarEditorGrupo();
});
document.getElementById("grupo-detalle")?.addEventListener("click", (e) => {
  const m = editorGrupo?.miembros.find((x) => x.id === editorGrupo.elegido);
  if (!m) return;
  const prota = e.target.closest("[data-prota]");
  if (prota) {
    m.protagonismo = prota.dataset.prota;
    document.querySelectorAll("#grupo-detalle [data-prota]").forEach((b) => b.setAttribute("aria-pressed", String(b === prota)));
    pintarRepartoEditor();
  } else if (e.target.closest("#grupo-quitar")) {
    quitarMiembroGrupo(m.id);
    pintarEditorGrupo();
  } else if (e.target.closest("#grupo-detalle-listo")) {
    editorGrupo.elegido = null;
    pintarEditorGrupo();
    document.querySelector(`#grupo-miembros .ge-pj[data-id="${CSS.escape(m.id)}"]`)?.focus({ preventScroll: true });
  }
});
["input", "change"].forEach((tipo) => document.getElementById("grupo-detalle")?.addEventListener(tipo, (e) => {
  if (!editorGrupo) return;
  const rel = e.target.closest(".ge-rel"), m = editorGrupo.miembros.find((x) => x.id === editorGrupo.elegido);
  if (rel) editorGrupo.relaciones.set(rel.dataset.par, { tipo: rel.querySelector("select").value, nota: rel.querySelector("input").value });
  else if (e.target.id === "grupo-papel" && m) m.papel = e.target.value;
}));
document.getElementById("grupo-por-turno")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-n]");
  if (!btn || !editorGrupo) return;
  editorGrupo.porTurno = Number(btn.dataset.n) || 2;
  pintarTurnoEditor();
});
document.getElementById("grupo-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!editorGrupo) return;
  if (editorGrupo.miembros.length < GRUPO_MIN_MIEMBROS) {
    showToast("Agrega al menos 2 personajes", "error");
    return;
  }
  const nombres = editorGrupo.miembros.map((m) => normalizarParaBuscar(gruposCache.personajes.get(m.id)?.nombre || ""));
  if (new Set(nombres).size !== nombres.length) {
    showToast("Hay dos personajes con el mismo nombre. Cambia uno para que se sepa quién habla.", "error");
    return;
  }
  const nombre = document.getElementById("grupo-nombre").value.trim().slice(0, 60) || nombreAutomaticoGrupo(), nuevo = !editorGrupo.id;
  const ids = new Set(editorGrupo.miembros.map((m) => m.id));
  const relaciones = [...editorGrupo.relaciones.entries()].map(([clave, r]) => {
    const [a, b] = clave.split("|");
    return { a, b, tipo: GRUPO_RELACIONES[r.tipo] ? r.tipo : "normal", nota: String(r.nota || "").trim().slice(0, 120) };
  }).filter((r) => ids.has(r.a) && ids.has(r.b) && (r.tipo !== "normal" || r.nota));
  const payload = {
    nombre,
    escenario: document.getElementById("grupo-escenario").value.trim().slice(0, 2e3),
    miembros: editorGrupo.miembros.map((m) => ({ id: m.id, papel: String(m.papel || "").trim().slice(0, 160), protagonismo: m.protagonismo })),
    relaciones,
    por_turno: editorGrupo.porTurno
  };
  const btn = document.getElementById("grupo-guardar");
  btn.disabled = true;
  try {
    const consulta = editorGrupo.id ? app.sbClient.from("grupos").update(payload).eq("id", editorGrupo.id).eq("user_id", app.currentUser.id) : app.sbClient.from("grupos").insert({ ...payload, user_id: app.currentUser.id });
    const { data, error } = await consulta.select("id,nombre,escenario,miembros,relaciones,por_turno,actualizado_en").single();
    if (error) throw new Error(error.message);
    gruposCache.lista = [data, ...gruposCache.lista.filter((g) => g.id !== data.id)];
    if (app.currentGrupo && app.currentGrupo.id === data.id) Object.assign(app.currentGrupo, data);
    editorGrupo = null;
    closeModal("grupo-modal");
    if (app.currentView === "grupos") pintarGrupos();
    showToast(nuevo ? "Grupo creado" : "Cambios guardados");
  } catch (err) {
    showToast(traducirErrorGrupo(err), "error");
  } finally {
    btn.disabled = false;
  }
});
document.getElementById("chat-stop-btn")?.addEventListener("click", () => {
  if (generacionEnCurso?.contexto.grupo) turnoGrupoCancelado = true;
});
}
