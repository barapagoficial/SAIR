import { app } from "./estado.js";
import { animarSalida, borrarDatosLocalesChat, closeModal, confirmarSAIR, ejecutarConRefresh, escapeHtml, openModal, sanitizeImageUrl, showToast } from "./nucleo.js";
import { colorAuraDe } from "./personajes.js";
import { cargarMisChats } from "./comunidad.js";
const PAPELERA_KEY = "sair1_papelera", PAPELERA_DIAS = 30;
const papeleraEstado = { lista: [], peticion: 0 };
function leerPapeleraLocal() {
  try {
    const v = JSON.parse(localStorage.getItem(PAPELERA_KEY) || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
function anotarPapeleraLocal(chatId, cuando) {
  const v = leerPapeleraLocal();
  if (cuando) v[chatId] = cuando;
  else delete v[chatId];
  try {
    localStorage.setItem(PAPELERA_KEY, JSON.stringify(v));
  } catch {
  }
}
function limpiarPapeleraLocal() {
  const tope = Date.now() - PAPELERA_DIAS * 864e5;
  for (const [id, cuando] of Object.entries(leerPapeleraLocal())) {
    if (Number(cuando) > tope) continue;
    borrarDatosLocalesChat(id);
    anotarPapeleraLocal(id, 0);
  }
}
async function moverChatPapelera(chatId, accion) {
  return ejecutarConRefresh(async () => {
    const { error } = await app.sbClient.rpc("papelera_chat", { p_chat_id: chatId, p_accion: accion });
    if (error) throw new Error(error.message);
    return true;
  });
}
export async function eliminarChat(chatId) {
  await moverChatPapelera(chatId, "eliminar");
  anotarPapeleraLocal(chatId, Date.now());
  return true;
}
function diasEnPapelera(iso) {
  const quedan = Math.ceil((new Date(iso).getTime() + PAPELERA_DIAS * 864e5 - Date.now()) / 864e5);
  return quedan <= 1 ? "Se borra hoy" : `Se borra en ${quedan} días`;
}
export async function cargarPapelera() {
  if (!app.currentUser || !app.sbClient) return;
  const peticion = ++papeleraEstado.peticion, usuario = app.currentUser.id;
  limpiarPapeleraLocal();
  const { data, error } = await app.sbClient.rpc("chats_papelera");
  if (peticion !== papeleraEstado.peticion || app.currentUser?.id !== usuario) return;
  if (error) console.warn("⚠️ Eliminados:", error.message);
  else papeleraEstado.lista = data || [];
  pintarEntradaPapelera();
  pintarPapelera();
}
export function pintarEntradaPapelera() {
  const btn = document.getElementById("pa-entrada"), n = papeleraEstado.lista.length;
  if (!btn) return;
  btn.hidden = !n;
  btn.querySelector("span").textContent = `Eliminados (${n})`;
}
function crearModalPapelera() {
  if (document.getElementById("papelera-modal")) return;
  const el = document.createElement("div");
  el.className = "modal-overlay";
  el.id = "papelera-modal";
  el.innerHTML = `<div class="modal pa" role="dialog" aria-modal="true" aria-labelledby="pa-titulo" tabindex="-1"><button type="button" class="pa-x" data-pa="cerrar" aria-label="Cerrar">${ICONO_PAPELERA_X}</button><h2 id="pa-titulo">Eliminados</h2><p class="pa-ayuda">Un chat recuperado vuelve completo, con su memoria y su diario.</p><div class="pa-lista" id="pa-lista"></div></div>`;
  document.body.appendChild(el);
  el.addEventListener("click", (e) => {
    const accion = e.target.closest("[data-pa]");
    if (e.target === el || accion?.dataset.pa === "cerrar") closeModal("papelera-modal");
    else if (accion) accionPapelera(accion);
  });
}
const ICONO_PAPELERA_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const ICONO_PAPELERA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/></svg>';
function pintarPapelera() {
  const out = document.getElementById("pa-lista");
  if (!out) return;
  if (!papeleraEstado.lista.length) {
    out.innerHTML = '<p class="pa-vacio">No hay chats eliminados.</p>';
    return;
  }
  out.innerHTML = papeleraEstado.lista.map((c) => {
    const nombre = c.nombre || "Personaje no disponible", img = sanitizeImageUrl(c.avatar_url), n = Number(c.mensajes) || 0, titulo = c.titulo || "Chat sin título";
    return `<article class="pa-chat" data-id="${escapeHtml(c.id)}" style="--c:${colorAuraDe(c)}"><span class="pa-cara" aria-hidden="true">${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy">` : escapeHtml(nombre.charAt(0).toUpperCase())}</span><div class="pa-texto"><strong>${escapeHtml(nombre)}</strong><p>${escapeHtml(titulo)}</p><small>${n} ${n === 1 ? "mensaje" : "mensajes"}. ${diasEnPapelera(c.eliminado_en)}</small></div><div class="pa-botones"><button type="button" class="pa-volver" data-pa="restaurar">Recuperar</button><button type="button" class="pa-borrar" data-pa="borrar" aria-label="Borrar para siempre el chat con ${escapeHtml(nombre)}">${ICONO_PAPELERA}</button></div></article>`;
  }).join("");
}
async function accionPapelera(btn) {
  const fila = btn.closest(".pa-chat"), id = fila?.dataset.id, accion = btn.dataset.pa, chat = papeleraEstado.lista.find((c) => c.id === id);
  if (!chat || fila.dataset.ocupado) return;
  if (accion === "borrar" && !await confirmarSAIR("¿Borrar para siempre?", "Se borran sus mensajes, su memoria, sus notas y su diario. Ya no podrás recuperarlo.", { aceptar: "Borrar para siempre", peligro: true })) return;
  fila.dataset.ocupado = "1";
  fila.querySelectorAll("button").forEach((b) => b.disabled = true);
  try {
    await moverChatPapelera(id, accion);
    if (accion === "borrar") borrarDatosLocalesChat(id);
    anotarPapeleraLocal(id, 0);
    await animarSalida(fila);
    papeleraEstado.lista = papeleraEstado.lista.filter((c) => c.id !== id);
    pintarPapelera();
    pintarEntradaPapelera();
    document.querySelector("#papelera-modal .modal")?.focus({ preventScroll: true });
    if (accion === "restaurar" && app.currentView === "mis-chats") cargarMisChats();
    showToast(accion === "restaurar" ? "Chat recuperado" : "Chat borrado para siempre");
  } catch (err) {
    showToast(err.message, "error");
    cargarPapelera();
  }
}
export function abrirPapelera() {
  crearModalPapelera();
  pintarPapelera();
  openModal("papelera-modal");
}
export { papeleraEstado, ICONO_PAPELERA };
