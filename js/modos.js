import { app } from "./estado.js";
import { INSTRUCCION_SEGUIR, cambiarTextoBarra, cerrarPopoverContexto, showToast } from "./nucleo.js";
const MODOS_CHAT = { rapido: "Rápido", clasico: "Clásico", adaptativo: "Adaptativo" };
const MODO_CHAT_PREFIX = "sair1_modo_chat_";
const CIERRE_INSTRUCCION_MODO = "Lo que hace el último mensaje de {{user}}, aunque no diga quién, lo hizo {{user}}: no se lo pases a otro personaje. Arranca con lo que el personaje hace o contesta, no repitiendo palabras de ese mensaje.";
export function leerModoChat(chatId = app.currentChatId) {
  if (!chatId || app.currentCharacter?.esGrupo) return "clasico";
  try {
    const modo = localStorage.getItem(MODO_CHAT_PREFIX + chatId);
    return Object.hasOwn(MODOS_CHAT, modo || "") ? modo : "clasico";
  } catch {
    return "clasico";
  }
}
export function guardarModoChat(chatId, modo) {
  if (!chatId || !Object.hasOwn(MODOS_CHAT, modo)) return false;
  try {
    if (modo === "clasico") localStorage.removeItem(MODO_CHAT_PREFIX + chatId);
    else localStorage.setItem(MODO_CHAT_PREFIX + chatId, modo);
    return true;
  } catch {
    return false;
  }
}
export function contarPalabrasTurno(texto) {
  return (String(texto || "").match(/[\p{L}\p{N}]+/gu) || []).length;
}
function mensajesUsuarioRecientes(conversacion, nuevoMensaje = "", max = 5) {
  const textos = conversacion.filter((m) => m.rol === "user").map((m) => String(m.contenido || ""));
  if (nuevoMensaje && nuevoMensaje !== INSTRUCCION_SEGUIR && textos.at(-1) !== nuevoMensaje) textos.push(nuevoMensaje);
  return textos.filter((t) => contarPalabrasTurno(t) > 0).slice(-max);
}
function ritmoUsuario(conversacion, nuevoMensaje = "") {
  const textos = mensajesUsuarioRecientes(conversacion, nuevoMensaje);
  if (!textos.length) return null;
  const previos = textos.length - 1;
  let palabras = 0, narradas = 0;
  textos.forEach((t, i) => {
    const peso = !previos ? 1 : i === previos ? 0.6 : 0.4 / previos;
    palabras += peso * contarPalabrasTurno(t);
    narradas += peso * contarPalabrasTurno((t.match(/[*][^*]+[*]/g) || []).join(" "));
  });
  return { palabras, narracion: palabras ? narradas / palabras : 0 };
}
function accionPermitidaRapido(conversacion, nuevoMensaje = "") {
  const previas = conversacion.filter((m) => m.rol === "assistant").slice(-3).map((m) => /\*[^*\n]+\*/.test(m.contenido || ""));
  if (!previas.includes(true)) return true;
  const ultimo = mensajesUsuarioRecientes(conversacion, nuevoMensaje, 1)[0] || "";
  return /\*[^*\n]+\*/.test(ultimo) && !previas.at(-1);
}
export function instruccionModoRapido(conversacion, nuevoMensaje) {
  const accion = accionPermitidaRapido(conversacion, nuevoMensaje) ? "Si de verdad hace falta, puedes meter UNA acción entre *asteriscos* de 6 palabras o menos; si no, solo diálogo." : "Esta vez sin acciones ni narración: solo lo que dice el personaje.";
  return `[Para esta respuesta] Rol rápido: una o dos frases cortas, 25 palabras como máximo y en un solo párrafo, como se habla en persona (hasta 45 solo si {{user}} pide que le cuenten o expliquen algo). ${accion} Aunque el saludo o tus respuestas anteriores sean más largos, ahora va así de corto, sin perder la forma de hablar del personaje. ${CIERRE_INSTRUCCION_MODO}`;
}
function rangoAdaptativo(ritmo) {
  const meta = Math.min(200, Math.max(16, 12 + ritmo.palabras * 1.4));
  return { desde: Math.round(meta * 0.7), hasta: Math.round(meta * 1.25) };
}
function pintarRitmoAdaptativo() {
  const ritmo = ritmoUsuario(app.historialCompleto), r = ritmo && rangoAdaptativo(ritmo);
  document.getElementById("cz-ritmo").textContent = r ? `Como escribes ahora, te respondería entre ${r.desde} y ${r.hasta} palabras.` : "Escribe tu primer mensaje y toma tu ritmo.";
}
export function instruccionModoAdaptativo(conversacion, nuevoMensaje) {
  const ritmo = ritmoUsuario(conversacion, nuevoMensaje);
  if (!ritmo) return "";
  const { desde, hasta } = rangoAdaptativo(ritmo);
  const parrafos = hasta <= 70 ? "un solo párrafo" : hasta <= 160 ? "máximo 2 párrafos" : "máximo 3 párrafos";
  const forma = ritmo.narracion < 0.12 ? "{{user}} casi solo habla: responde con diálogo y, si hace falta, una acción muy breve." : ritmo.narracion < 0.6 ? "{{user}} mezcla diálogo y acciones: haz lo mismo, en una proporción parecida." : "{{user}} narra más de lo que habla: narra tú también, con acciones y detalles de la escena, y deja el diálogo en lo justo.";
  return `[Para esta respuesta] Sigue el ritmo de {{user}}: entre ${desde} y ${hasta} palabras, ${parrafos}, aunque tus respuestas anteriores tengan otro largo. ${forma} Acompaña también su tono (si bromea, si va en serio, si va con calma), pero a la manera del personaje: su personalidad y su forma de hablar no cambian. ${CIERRE_INSTRUCCION_MODO}`;
}
export function pintarModoChat() {
  const btn = document.getElementById("modo-chat-btn");
  if (!btn) return;
  const visible = !!app.currentChatId && !!app.currentCharacter && !app.currentCharacter.esGrupo;
  const modo = leerModoChat();
  btn.hidden = !visible;
  btn.dataset.modo = modo;
  btn.title = `Modo de chat: ${MODOS_CHAT[modo]}. Pulsa para cambiarlo.`;
  btn.setAttribute("aria-label", btn.title);
  cambiarTextoBarra(document.getElementById("modo-chat-texto"), MODOS_CHAT[modo]);
  document.querySelectorAll("#modo-chat-popover [data-modo]").forEach((op) => op.setAttribute("aria-pressed", String(op.dataset.modo === modo)));
  cerrarPopoverModo();
}
function cerrarPopoverModo() {
  const pop = document.getElementById("modo-chat-popover");
  if (pop) pop.hidden = true;
  document.getElementById("modo-chat-btn")?.setAttribute("aria-expanded", "false");
}
export function iniciar() {
document.getElementById("modo-chat-btn")?.addEventListener("click", (e) => {
  const pop = document.getElementById("modo-chat-popover");
  const abrir = pop.hidden;
  cerrarPopoverContexto();
  if (abrir) pintarRitmoAdaptativo();
  pop.hidden = !abrir;
  e.currentTarget.setAttribute("aria-expanded", String(abrir));
  if (abrir) pop.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
});
document.getElementById("modo-chat-popover")?.addEventListener("click", (e) => {
  const modo = e.target.closest("[data-modo]")?.dataset.modo;
  if (!modo) return;
  const cambia = modo !== leerModoChat();
  const guardado = !cambia || guardarModoChat(app.currentChatId, modo);
  pintarModoChat();
  document.getElementById("modo-chat-btn").focus({ preventScroll: true });
  if (!guardado) showToast("No se pudo guardar el modo en este dispositivo", "error");
  else if (cambia) showToast(`Modo ${MODOS_CHAT[modo]}: se nota desde la próxima respuesta`);
});
document.addEventListener("click", (e) => {
  if (!e.target.closest?.("#modo-chat-btn, #modo-chat-popover")) cerrarPopoverModo();
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || document.getElementById("modo-chat-popover")?.hidden !== false) return;
  cerrarPopoverModo();
  document.getElementById("modo-chat-btn").focus({ preventScroll: true });
});
document.getElementById("contexto-medidor")?.addEventListener("click", cerrarPopoverModo);
}
