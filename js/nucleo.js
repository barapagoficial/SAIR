import { actualizarVistaPersonaje, cargarComunidad, chatInput, limpiarHistoriasMenu, misChatsEstado, parsearSystemPrompt, renderAnuncios, seleccionarChat } from "./comunidad.js";
import { papeleraEstado } from "./papelera.js";
import { pintarBotonRol, prepararModalRol, showAuth } from "./arranque.js";
import { actualizarHistorialChat, cargarHistorialCompleto, renderCharacters } from "./personajes.js";
import { abrirPoliticas, confirmarCerrarNotasRol, htmlCargaHerramienta, iniciarCargaHerramienta, notasRolSinGuardar } from "./herramientas.js";
import { anotarUsoUnico } from "./extras.js";
import { CR_MODELOS, etiquetaMotorChat, modeloCR, peticionCRTexto, usaCR } from "./creditos.js";
import { confirmarCerrarGrupo, grupoSinGuardar, miembrosGrupo, nombreMiembro } from "./grupos.js";
import { conOrigen, esErrorRateLimit } from "./chat.js";
import { elegirDeBiblioteca, esImagenBiblioteca, rutasBiblioteca } from "./biblioteca.js";
import { app } from "./estado.js";
const CONFIG = { SUPABASE_URL: "https://tcnzimhqjyivlrvqzwpb.supabase.co", SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRjbnppbWhxanlpdmxydnF6d3BiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI1MTU3OTMsImV4cCI6MjA5ODA5MTc5M30.W9xY20IiIrkQHOsZYJNxrcE6tJ7WK-uE0cRiJNpMGqk", LS: { THEME: "sair1_theme", GEMINI_KEY: "sair1_gemini_key", GEMINI_MODEL: "sair1_gemini_model", GEMINI_SUMMARY_MODEL: "sair1_gemini_summary_model", DISPLAY_MODE: "sair1_display_mode" } };
const SAIR_RECUPERACION = (() => {
  const params = new URLSearchParams(location.hash.replace(/^#/, "") + "&" + location.search.replace(/^\?/, ""));
  return { activa: params.get("type") === "recovery", error: params.get("error_code") || params.get("error") || null, mostrada: false };
})();
const CHAT_LIMITE = 30;
const COLS_MENSAJE_BASE = "id,rol,contenido,creado_en,orden";
const COLS_MENSAJE_VARIANTES = COLS_MENSAJE_BASE + ",variantes,variante_activa";
const MAX_VARIANTES = 20;
const MAX_CONTINUACIONES_AUTO = 3;
const LIMITE_CARACTERES_AUTO = 4e4;
const PREFIJO_BUFFER_CONTINUACION = 400;
const INSTRUCCION_SEGUIR = "[SISTEMA · LA ESCENA SIGUE] {{user}} no escribió nada esta vez: deja que la historia avance sola. Escribe una respuesta NUEVA que continúe desde donde quedó tu último mensaje, con algo que mueva la escena (una reacción, una acción, otro personaje que interviene o algo que pasa alrededor). {{user}} se queda como estaba: no des por hecho que aceptó, respondió, se movió o hizo algo, y no lo lleves a otro lugar. Si la escena espera una decisión de {{user}}, haz que el personaje o el entorno insistan, sin decidir por {{user}}. No repitas ni resumas lo anterior y no le preguntes qué va a hacer.";
const INSTRUCCION_CONTINUACION = "[SISTEMA · CONTINUACIÓN OBLIGATORIA] Tu mensaje anterior quedó cortado a la mitad. Continúa EXACTAMENTE desde el punto donde se interrumpió: no repitas nada de lo ya escrito, no saludes, no resumas, no añadas preámbulos ni aclaraciones y no cierres la escena si todavía queda desarrollo. Mantén el mismo estilo, formato y narración.";
const respuestasIncompletas = /* @__PURE__ */ new Map();
const AURA_COLORS = ["#ff4d8f", "#4d79ff", "#a855f7", "#10b981", "#f97316", "#eab308"];
let scrollChatPending = false;
export function sanitizeThemeColor(color) {
  return AURA_COLORS.includes(color) ? color : "#ff4d8f";
}
export function colorHexValido(color) {
  return /^#[0-9a-f]{6}$/i.test(color || "") ? color.toLowerCase() : AURA_COLORS[0];
}
export function scrollChatToBottom(force = false) {
  const messages = document.getElementById("chat-messages");
  if (!messages) return;
  if (force) {
    messages.scrollTop = messages.scrollHeight;
    return;
  }
  if (scrollChatPending) return;
  scrollChatPending = true;
  requestAnimationFrame(() => {
    messages.scrollTop = messages.scrollHeight;
    scrollChatPending = false;
  });
}
function registrarServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const register = () => navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((reg) => {
    console.log("✅ Service Worker registrado:", reg.scope);
    reg.addEventListener("updatefound", () => {
      const nuevo = reg.installing;
      if (!nuevo) return;
      nuevo.addEventListener("statechange", () => {
        if (nuevo.state === "installed" && navigator.serviceWorker.controller) {
          navigator.serviceWorker.addEventListener("controllerchange", () => {
            aplicarActualizacionNueva();
          }, { once: true });
        }
      });
    });
  }).catch((err) => console.error("❌ Falló el registro del Service Worker:", err));
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
let actualizacionPendiente = false;
function aplicarActualizacionNueva() {
  const ocupado = app.isStreaming || app.currentChatId && chatInput?.value.trim() || !!document.querySelector(".modal-overlay.visible");
  if (ocupado) {
    actualizacionPendiente = true;
    showToast("🔄 Nueva versión disponible. Se actualizará al terminar.");
    return;
  }
  showToast("🔄 Actualizando a la nueva versión...");
  setTimeout(() => window.location.reload(), 900);
}
const CACHE = { personajes: null, personajesComunidad: null, anuncios: null, usernames: {}, cacheTime: { personajes: 0, personajesComunidad: 0, anuncios: 0 }, TTL: 3e4 }, LOADING = { personajes: false, personajesComunidad: false, anuncios: false };
const PREFIJOS_LOCALES_CHAT = ["sair1_notas_rol_", "sair1_diario_", "sair1_fijados_", "sair1_borrador_", "sair1_uso_chat_", "sair1_mentes_", "sair1_modo_chat_", "sair1_obras_"];
export function borrarDatosLocalesChat(chatId) {
  if (!chatId) return;
  for (const prefijo of PREFIJOS_LOCALES_CHAT) {
    try {
      localStorage.removeItem(prefijo + chatId);
    } catch {
    }
  }
}
export function limpiarCacheUsuario() {
  CACHE.personajes = null;
  CACHE.personajesComunidad = null;
  CACHE.anuncios = null;
  CACHE.cacheTime.personajes = 0;
  CACHE.cacheTime.personajesComunidad = 0;
  CACHE.cacheTime.anuncios = 0;
  if (typeof papeleraEstado !== "undefined") {
    papeleraEstado.peticion++;
    papeleraEstado.lista = [];
  }
  if (typeof misChatsEstado !== "undefined") {
    misChatsEstado.peticion++;
    misChatsEstado.usuario = null;
    misChatsEstado.lista = [];
    misChatsEstado.q = "";
    misChatsEstado.personajes.clear();
    misChatsEstado.grupos.clear();
    misChatsEstado.previas.clear();
    misChatsEstado.autores.clear();
    limpiarHistoriasMenu();
  }
}
export function isCacheValid(k) {
  return CACHE[k] && Date.now() - CACHE.cacheTime[k] < CACHE.TTL;
}
export async function ejecutarConRefresh(fn, maxRetries = 1) {
  for (let intent = 0; intent <= maxRetries; intent++) {
    try {
      return await fn();
    } catch (err) {
      if (err.message && (err.message.includes("JWT expired") || err.message.includes("jwt expired") || err.message.includes("invalid token") || err.message.includes("token expired"))) {
        if (intent < maxRetries) {
          try {
            const { data, error } = await app.sbClient.auth.refreshSession();
            if (error) {
              console.error("❌ Error al refrescar sesión:", error);
              await app.sbClient.auth.signOut();
              app.currentUser = null;
              app.userRole = null;
              app.userUsername = null;
              showAuth();
              throw new Error("Sesión expirada. Inicia sesión de nuevo.");
            }
            if (data.session) {
              app.currentUser = data.session.user;
              await cargarPerfilYRol();
              console.log("✅ Sesión refrescada correctamente");
              continue;
            }
          } catch (refreshErr) {
            console.error("❌ Falló el refresco de sesión:", refreshErr);
            await app.sbClient.auth.signOut();
            app.currentUser = null;
            app.userRole = null;
            app.userUsername = null;
            showAuth();
            throw new Error("Sesión expirada. Inicia sesión de nuevo.");
          }
        }
      }
      throw err;
    }
  }
}
export function anunciarEstado(texto) {
  const region = document.getElementById("aria-live-chat");
  if (region) region.textContent = String(texto || "");
}
const ICONOS = (() => {
  const svg = (d, extra = "") => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${extra}>${d}</svg>`;
  return {
    chat: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
    enlace: svg('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
    editar: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    borrar: svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>'),
    bandera: svg('<path d="M4 22V4"/><path d="M4 4h12l-2 4 2 4H4"/>'),
    corazon: svg('<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>'),
    usuario: svg('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>')
  };
})();
let toastTimer = null, toastRestante = 0, toastInicio = 0, toastDuracion = 0, toastArrastre = null;
const TOAST_ICONOS = { success: '<path d="M20 6 9 17l-5-5"/>', error: '<path d="M12 8v5"/><path d="M12 16.5h.01"/><circle cx="12" cy="12" r="9"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5h.01"/>' };
function barraToast() {
  return document.querySelector("#toast .toast-progreso");
}
function arrancarTemporizadorToast(ms) {
  clearTimeout(toastTimer);
  toastRestante = ms;
  toastInicio = Date.now();
  toastTimer = setTimeout(ocultarToast, ms);
  const bar = barraToast();
  if (!bar || !toastDuracion) return;
  bar.style.transition = "none";
  bar.style.transform = `scaleX(${ms / toastDuracion})`;
  void bar.offsetWidth;
  bar.style.transition = `transform ${ms}ms linear`;
  bar.style.transform = "scaleX(0)";
}
function pausarToast() {
  if (!toastTimer) return;
  clearTimeout(toastTimer);
  toastTimer = null;
  toastRestante = Math.max(600, toastRestante - (Date.now() - toastInicio));
  const bar = barraToast();
  if (bar) {
    const m = getComputedStyle(bar).transform;
    let x = 1;
    try {
      x = new DOMMatrixReadOnly(m).a;
    } catch {
    }
    bar.style.transition = "none";
    bar.style.transform = `scaleX(${x})`;
  }
}
function reanudarToast() {
  const t = document.getElementById("toast");
  if (t?.classList.contains("visible") && !toastTimer && !toastArrastre) arrancarTemporizadorToast(toastRestante);
}
function ocultarToast(salida) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  clearTimeout(toastTimer);
  toastTimer = null;
  toastArrastre = null;
  toast.classList.remove("swiping");
  if (typeof salida === "number") {
    toast.style.transition = "transform .22s ease,opacity .22s ease";
    toast.style.transform = `translateX(${salida > 0 ? "" : "-"}120%)`;
    toast.style.opacity = "0";
  }
  toast.classList.remove("visible");
  setTimeout(() => {
    if (!toast.classList.contains("visible")) {
      toast.style.transition = "none";
      toast.style.transform = "";
      toast.style.opacity = "";
      requestAnimationFrame(() => {
        if (!toast.classList.contains("visible")) toast.style.transition = "";
      });
    }
  }, 260);
}
function soltarCaptura(el, id) {
  try {
    if (el.hasPointerCapture?.(id)) el.releasePointerCapture(id);
  } catch {
  }
}
function gestoDeslizar(el, { puedeEmpezar, alEmpezar, mover, alSoltar }) {
  let a = null, cuadro = 0;
  const pintar = () => {
    cuadro = 0;
    if (a) mover(a.dx, a.ancho);
  };
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || !puedeEmpezar(e)) return;
    a = { id: e.pointerId, x: e.clientX, dx: 0, t: Date.now(), ancho: el.offsetWidth || 300 };
    el.classList.add("swiping");
    try {
      el.setPointerCapture?.(e.pointerId);
    } catch {
    }
    alEmpezar?.();
  });
  el.addEventListener("pointermove", (e) => {
    if (!a || e.pointerId !== a.id) return;
    a.dx = e.clientX - a.x;
    if (!cuadro) cuadro = requestAnimationFrame(pintar);
  });
  const fin = (e) => {
    if (!a || e.pointerId !== a.id) return;
    const g = a;
    a = null;
    if (cuadro) cancelAnimationFrame(cuadro);
    cuadro = 0;
    soltarCaptura(el, e.pointerId);
    el.classList.remove("swiping");
    const v = Math.abs(g.dx) / Math.max(1, Date.now() - g.t);
    const cerrar = e.type === "pointerup" && (Math.abs(g.dx) > g.ancho * 0.3 || Math.abs(g.dx) > 30 && v > 0.5);
    alSoltar(cerrar, g.dx);
  };
  el.addEventListener("pointerup", fin);
  el.addEventListener("pointercancel", fin);
  el.addEventListener("lostpointercapture", fin);
  el.addEventListener("touchmove", (e) => {
    if (a && e.cancelable) e.preventDefault();
  }, { passive: false });
}
function prepararToastGestos() {
  const toast = document.getElementById("toast");
  if (!toast || toast.dataset.gestureReady) return;
  toast.dataset.gestureReady = "true";
  toast.addEventListener("mouseenter", pausarToast);
  toast.addEventListener("mouseleave", reanudarToast);
  gestoDeslizar(toast, {
    puedeEmpezar: (e) => toast.classList.contains("visible") && !e.target.closest(".toast-close"),
    alEmpezar: () => {
      toastArrastre = true;
      pausarToast();
    },
    mover: (dx, ancho) => {
      toast.style.transform = `translateX(${dx}px)`;
      toast.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / ancho));
    },
    alSoltar: (cerrar, dx) => {
      toastArrastre = null;
      if (cerrar) {
        ocultarToast(dx);
        return;
      }
      toast.style.transition = "transform .25s cubic-bezier(.16,1,.3,1),opacity .25s ease";
      toast.style.transform = "";
      toast.style.opacity = "";
      setTimeout(() => {
        toast.style.transition = "";
      }, 260);
      reanudarToast();
    }
  });
}
export function hacerDeslizable(el, alCerrar) {
  if (!el || el.dataset.deslizable) return;
  el.dataset.deslizable = "1";
  gestoDeslizar(el, {
    puedeEmpezar: (e) => !e.target.closest("button,a"),
    mover: (dx, ancho) => {
      el.style.translate = `${dx}px 0`;
      el.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / ancho));
    },
    alSoltar: (cerrar, dx) => {
      if (cerrar) {
        el.style.transition = "translate .2s ease,opacity .2s ease";
        el.style.translate = `${dx > 0 ? "" : "-"}120% 0`;
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
        setTimeout(() => {
          alCerrar();
          el.style.transition = "none";
          el.style.translate = "";
          el.style.opacity = "";
          el.style.pointerEvents = "";
          requestAnimationFrame(() => {
            el.style.transition = "";
          });
        }, 210);
        return;
      }
      el.style.transition = "translate .25s cubic-bezier(.16,1,.3,1),opacity .25s ease";
      el.style.translate = "";
      el.style.opacity = "";
      setTimeout(() => {
        el.style.transition = "";
      }, 260);
    }
  });
}
export function showToast(message, type = "success") {
  const toast = document.getElementById("toast");
  if (!toast) return;
  let safeMessage = String(message || "");
  if (/violates row-level security|permission denied for|(relation|column|table) ("[^"]*"|[\w.]+) (of relation "[^"]*" )?does not exist|schema cache/i.test(safeMessage)) safeMessage = "Error de permisos. Contacta al administrador.";
  else if (/PERSONAJE_RETIRADO/.test(safeMessage)) safeMessage = "Este personaje se retiró de la Comunidad por incumplir las normas y no se puede volver a publicar. Desactiva «Publicar» para guardarlo en privado.";
  else if (/LIMITE_CUENTA/.test(safeMessage)) safeMessage = "Llegaste al máximo que permite una cuenta. Borra algo que ya no uses e inténtalo de nuevo.";
  else if (/violates check constraint/i.test(safeMessage)) safeMessage = "Es demasiado largo para guardarlo. Acórtalo e inténtalo de nuevo.";
  const tipo = ["success", "error", "info"].includes(type) ? type : "success";
  clearTimeout(toastTimer);
  toastArrastre = null;
  toast.innerHTML = "";
  toast.style.transform = "";
  toast.style.opacity = "";
  toast.style.transition = "";
  const ico = document.createElement("span");
  ico.className = "toast-ico";
  ico.setAttribute("aria-hidden", "true");
  ico.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${TOAST_ICONOS[tipo]}</svg>`;
  const content = document.createElement("div");
  content.className = "toast-content";
  content.textContent = safeMessage.replace(/^\s*(✅|❌|⚠️|ℹ️)\s*/u, "");
  const close = document.createElement("button");
  close.className = "toast-close";
  close.type = "button";
  close.setAttribute("aria-label", "Cerrar notificación");
  close.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  close.addEventListener("click", (e) => {
    e.stopPropagation();
    ocultarToast();
  });
  const prog = document.createElement("span");
  prog.className = "toast-progreso";
  prog.setAttribute("aria-hidden", "true");
  toast.append(ico, content, close, prog);
  toast.className = `toast ${tipo}`;
  toast.setAttribute("role", tipo === "error" ? "alert" : "status");
  prepararToastGestos();
  toastDuracion = tipo === "error" ? 5200 : 3600;
  requestAnimationFrame(() => {
    toast.classList.add("visible");
    arrancarTemporizadorToast(toastDuracion);
  });
}
const ESCAPES_HTML = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function escapeHtml(str) {
  if (str === null || str === void 0 || str === "") return "";
  return String(str).replace(/[&<>"']/g, (c) => ESCAPES_HTML[c]);
}
export function hexToRgba(hex, alpha) {
  if (!hex) return "rgba(255,77,143,0.35)";
  hex = hex.replace("#", "");
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
export function lightenColor(hex, percent) {
  if (!hex) return "#ff6ba0";
  hex = hex.replace("#", "");
  let r = parseInt(hex.substring(0, 2), 16);
  let g = parseInt(hex.substring(2, 4), 16);
  let b = parseInt(hex.substring(4, 6), 16);
  r = Math.min(255, Math.floor(r + (255 - r) * (percent / 100)));
  g = Math.min(255, Math.floor(g + (255 - g) * (percent / 100)));
  b = Math.min(255, Math.floor(b + (255 - b) * (percent / 100)));
  const rHex = r.toString(16).padStart(2, "0");
  const gHex = g.toString(16).padStart(2, "0");
  const bHex = b.toString(16).padStart(2, "0");
  return `#${rHex}${gHex}${bHex}`;
}
export function sanitizeImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim(), cleanData = trimmed.replace(/[\r\n\s]+/g, "");
  if (/^biblioteca\/(fotos|perfiles|banners|personajes|owner)\/[a-z0-9-]+\.(webp|gif|png|jpg)$/.test(trimmed)) return trimmed.replace(/\.gif$/, ".webp");
  if (cleanData.startsWith("data:image/")) return /^data:image\/[a-z0-9\+\-\.]+;(?:base64|utf8),/i.test(cleanData) ? cleanData : "";
  try {
    const u = new URL(trimmed);
    if (u.protocol === "https:" || u.protocol === "http:") return trimmed;
  } catch {
  }
  return "";
}
const AVISO_NORMAS_RE = /^\s*\[\[\s*NORMAS([ _-]*PEDIDO)?\s*:?\s*([^\]\n]*)\]?\]?/i;
export function razonAvisoNormas(texto) {
  const m = AVISO_NORMAS_RE.exec(String(texto || ""));
  if (!m) return null;
  return m[2].trim().replace(/\s+/g, " ").slice(0, 160) || "contenido no permitido";
}
export function avisoNormasEsDelPedido(texto) {
  const m = AVISO_NORMAS_RE.exec(String(texto || ""));
  return !!(m && m[1]);
}
function htmlAvisoNormas(razon, delPedido) {
  const titulo = delPedido ? "<strong>No puedo seguir con eso.</strong> Lo que se pidió va contra las Normas de la comunidad; el personaje no tiene nada que ver." : "<strong>No puedo continuar.</strong> Este personaje infringe las Normas de la comunidad.";
  return `<div class="aviso-normas" role="note"><span class="aviso-normas-ico" aria-hidden="true">🚫</span><div class="aviso-normas-texto">${titulo}<span class="aviso-normas-razon">Razón: ${escapeHtml(razon)}</span></div></div>`;
}
export function registrarAvisoNormas(razon) {
  if (!app.sbClient || !app.currentUser || !app.currentCharacter?.id || app.currentCharacter.publico === false) return;
  app.sbClient.rpc("registrar_aviso_normas", { p_personaje_id: app.currentCharacter.id, p_razon: razon }).then(() => {
  }, () => {
  });
}
export function renderMarkdown(texto) {
  if (!texto) return "";
  const razonNormas = razonAvisoNormas(texto);
  if (razonNormas !== null) return htmlAvisoNormas(razonNormas, avisoNormasEsDelPedido(texto));
  let textoProcesado = reemplazarUserEnTexto(texto);
  const escaped = textoProcesado.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lineas = escaped.replace(/\*\*(?=\S)([^*\n]+?)\*\*/g, "<strong>$1</strong>").split("\n");
  let html = "";
  lineas.forEach((linea, i) => {
    const sola = linea.match(/^\s*\*([^*\n]+)\*\s*$/);
    if (sola) {
      html += `<span class="acotacion">${sola[1].trim()}</span>`;
      return;
    }
    html += linea.replace(/\*([^*\n]+)\*/g, (m, p1) => `<em class="accion">${p1}</em>`);
    if (i < lineas.length - 1) html += "<br>";
  });
  return html;
}
export function renderTextoUsuario(texto) {
  return escapeHtml(reemplazarUserEnTexto(String(texto || ""))).replace(/\*\*(?=\S)([^*\n]+?)\*\*/g, "<strong>$1</strong>").replace(/\*([^*\n]+)\*/g, (m, p1) => `<em class="accion">${p1}</em>`);
}
export function formatDate(dateStr) {
  const d = new Date(dateStr), now = /* @__PURE__ */ new Date(), diff = now - d;
  if (diff < 6e4) return "ahora";
  if (diff < 36e5) return `hace ${Math.floor(diff / 6e4)}m`;
  if (diff < 864e5) return `hace ${Math.floor(diff / 36e5)}h`;
  if (diff < 6048e5) return `hace ${Math.floor(diff / 864e5)}d`;
  return d.toLocaleDateString();
}
const GEMINI_KEY_STORAGE = window.localStorage;
const _obf_k = (str) => {
  if (!str) return "";
  return btoa(str.split("").map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ i % 10 + 3)).join(""));
}, _deobf_k = (str) => {
  if (!str) return "";
  try {
    const decoded = atob(str);
    return decoded.split("").map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ i % 10 + 3)).join("");
  } catch {
    return "";
  }
};
export function isGeminiApiKey(key) {
  if (!key || typeof key !== "string") return false;
  const k = key.trim().replace(/\s+/g, "");
  return /^AIza[0-9A-Za-z_-]{20,}$/.test(k) || /^AQ\.[0-9A-Za-z_.-]{20,}$/.test(k) || /^[0-9A-Za-z_-]{32,}$/.test(k);
}
export function getGeminiKey() {
  let stored = (GEMINI_KEY_STORAGE.getItem(CONFIG.LS.GEMINI_KEY) || "").trim();
  if (!stored) {
    const legacy = (window.sessionStorage.getItem(CONFIG.LS.GEMINI_KEY) || "").trim();
    if (legacy) {
      stored = legacy;
      try {
        GEMINI_KEY_STORAGE.setItem(CONFIG.LS.GEMINI_KEY, legacy);
      } catch {
      }
    }
  }
  try {
    window.sessionStorage.removeItem(CONFIG.LS.GEMINI_KEY);
  } catch {
  }
  if (!stored) return "";
  let candidate = stored, best = null;
  for (let i = 0; i < 5; i++) {
    const dec = (_deobf_k(candidate) || "").trim().replace(/\s+/g, "");
    if (!dec || dec === candidate) break;
    if (isGeminiApiKey(dec)) best = dec;
    candidate = dec;
  }
  const raw = stored.replace(/\s+/g, "");
  if (best) {
    try {
      GEMINI_KEY_STORAGE.setItem(CONFIG.LS.GEMINI_KEY, _obf_k(best));
    } catch {
    }
    return best;
  }
  if (isGeminiApiKey(raw)) {
    try {
      GEMINI_KEY_STORAGE.setItem(CONFIG.LS.GEMINI_KEY, _obf_k(raw));
    } catch {
    }
    return raw;
  }
  return "";
}
export function mensajeErrorGemini(msg) {
  const m = String(msg || "");
  if (/invalid authentication credentials|API key not valid|API_KEY_INVALID/.test(m)) return "Tu API Key de Gemini es inválida o fue revocada. Reconfigúrala en Ajustes de Rol (🎭)";
  return m;
}
export function saveGeminiKey(raw) {
  const key = (raw || "").trim().replace(/\s+/g, "");
  if (!isGeminiApiKey(key)) throw new Error("API Key inválida. Pega una clave válida de Google AI Studio.");
  GEMINI_KEY_STORAGE.setItem(CONFIG.LS.GEMINI_KEY, _obf_k(key));
  try {
    window.sessionStorage.removeItem(CONFIG.LS.GEMINI_KEY);
  } catch {
  }
  ;
  return key;
}
export function geminiHeaders(apiKey) {
  return { "Content-Type": "application/json", "x-goog-api-key": apiKey };
}
export function geminiUrl(model, stream = false) {
  const action = stream ? "streamGenerateContent" : "generateContent";
  const qs = stream ? "?alt=sse" : "";
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${action}${qs}`;
}
const GEMINI_MODELS = ["gemini-3.6-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite"];
const GEMINI_MODELOS_RENOMBRADOS = { "gemini-3.5-flash": "gemini-3.6-flash", "gemini-3.7-flash": "gemini-3.8-flash" };
function modeloGuardadoVigente(model) {
  return GEMINI_MODELOS_RENOMBRADOS[model] || model;
}
export function getGeminiModel() {
  const saved = modeloGuardadoVigente(localStorage.getItem(CONFIG.LS.GEMINI_MODEL));
  return GEMINI_MODELS.includes(saved) ? saved : "gemini-3.6-flash";
}
function setGeminiModel(model) {
  const safe = GEMINI_MODELS.includes(model) ? model : "gemini-3.6-flash";
  localStorage.setItem(CONFIG.LS.GEMINI_MODEL, safe);
  return safe;
}
export function etiquetaModelo(model) {
  const m = String(model || "gemini-3.6-flash").replace(/^gemini-/, "");
  return "Gemini " + m.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
const DEFAULT_SUMMARY_MODEL = "gemini-3.8-flash";
export function getSummaryModel() {
  let saved = modeloGuardadoVigente(localStorage.getItem(CONFIG.LS.GEMINI_SUMMARY_MODEL));
  if (!saved) {
    const viejo = modeloGuardadoVigente(localStorage.getItem("undefined"));
    if (GEMINI_MODELS.includes(viejo)) {
      saved = viejo;
      try {
        localStorage.setItem(CONFIG.LS.GEMINI_SUMMARY_MODEL, viejo);
        localStorage.removeItem("undefined");
      } catch {
      }
    }
  }
  return GEMINI_MODELS.includes(saved) ? saved : DEFAULT_SUMMARY_MODEL;
}
function setSummaryModel(model) {
  const safe = GEMINI_MODELS.includes(model) ? model : DEFAULT_SUMMARY_MODEL;
  localStorage.setItem(CONFIG.LS.GEMINI_SUMMARY_MODEL, safe);
  return safe;
}
export function normalizarIntensidad(value) {
  const clean = String(value || "").toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return ["suave", "mediana", "maxima"].includes(clean) ? clean : "suave";
}
function obtenerIntensidadPersonaje(personaje = app.currentCharacter) {
  if (!personaje) return "suave";
  const parsed = parsearSystemPrompt(personaje.system_prompt || "");
  return normalizarIntensidad(personaje.intensidad || parsed.intensidad || "suave");
}
function estimarTokens(texto) {
  return Math.ceil((texto || "").length / 3.5);
}
function contarTokensHistorial(historial) {
  return historial.reduce((t, m) => t + estimarTokens(m.contenido || ""), 0);
}
export function getSafetySettings(intensidad = "suave") {
  let threshold = "BLOCK_MEDIUM_AND_ABOVE";
  const clean = normalizarIntensidad(intensidad);
  if (clean === "mediana") threshold = "BLOCK_ONLY_HIGH";
  if (clean === "maxima") threshold = "BLOCK_NONE";
  return [
    { category: "HARM_CATEGORY_HARASSMENT", threshold },
    { category: "HARM_CATEGORY_HATE_SPEECH", threshold },
    { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold },
    { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold }
  ];
}
const GEMINI_MODELOS_RESPALDO = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"];
const CATEGORIAS_SEGURIDAD = ["HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_DANGEROUS_CONTENT"];
const SISTEMA_NEUTRO = "Eres un asistente que analiza y redacta textos con precisión, siguiendo exactamente las instrucciones del usuario.";
let diagnosticoGemini = [];
function registrarDiagnostico(entrada) {
  try {
    diagnosticoGemini.push(Object.assign({ hora: (/* @__PURE__ */ new Date()).toISOString() }, entrada));
    if (diagnosticoGemini.length > 80) diagnosticoGemini = diagnosticoGemini.slice(-80);
  } catch {
  }
}
function getSafetySettingsNivel(nivel) {
  let threshold = "BLOCK_MEDIUM_AND_ABOVE";
  if (nivel === "off") threshold = "OFF";
  else if (nivel === "bloqueo_minimo") threshold = "BLOCK_NONE";
  else threshold = getSafetySettings(nivel)[0].threshold;
  return CATEGORIAS_SEGURIDAD.map((category) => ({ category, threshold }));
}
function normalizarNivelSeguridad(valor) {
  const limpio = String(valor || "").toLowerCase().trim();
  if (limpio === "bloqueo_minimo" || limpio === "off") return limpio;
  return normalizarIntensidad(limpio);
}
export function crearErrorBloqueo(mensaje, textoParcial, extra) {
  const err = new Error(mensaje);
  err.esBloqueoDeSeguridad = true;
  if (textoParcial) err.textoParcial = textoParcial;
  if (extra) Object.assign(err, extra);
  return err;
}
export function esErrorDeBloqueo(err) {
  return !!(err && err.esBloqueoDeSeguridad);
}
export function mensajeBloqueoConAyuda(err, intentos) {
  const base = String(err && err.message || "");
  const razon = (base.match(/\(([^)]+)\)/) || [])[1] || "";
  const cabecera = razon ? `Gemini bloqueó esta conversación con su filtro no configurable (${razon}).` : "Gemini bloqueó esta conversación con un filtro no configurable.";
  const n = intentos || err && err.intentos || 0;
  return `${cabecera} La app ya probó ${n || "varias"} estrategias (umbrales permisivos, modelos de respaldo, texto discretizado y resumen por tramos) sin conseguirlo. Suele ocurrir en chats muy explícitos o muy largos: recorta la conversación, cambia el modelo de resumen en Ajustes de Rol (🎭) e inténtalo otra vez.`;
}
const MASCARA_INTIMA = "[escena íntima]";
const PATRONES_EXPLICITOS = [
  /\bdesnud\w*/gi,
  /\b(sexo|sexual\w*)\b/gi,
  /\borgasmo\w*/gi,
  /\beyacul\w*/gi,
  /\berecci[oó]n\w*/gi,
  /\bmasturb\w*/gi,
  /\b(pene|penes|polla|pollas|verga|vergas)\b/gi,
  /\b(vagina|vaginas|coño|conio)\b/gi,
  /\bcl[ií]toris\b/gi,
  /\b(tetas|pezones?|nalgas|culo)\b/gi,
  /\b(semen|corrida)\b/gi,
  /\bfoll\w*/gi,
  /\bcachond\w*/gi,
  /\bporn\w*/gi
];
function discretizar(texto) {
  let t = String(texto || "");
  if (!t) return t;
  for (const patron of PATRONES_EXPLICITOS) t = t.replace(patron, MASCARA_INTIMA);
  return t.replace(/(\[escena íntima\]\s*){2,}/g, MASCARA_INTIMA);
}
function construirContenidoGemini(mensajes, discreto) {
  const turns = [];
  for (const m of Array.isArray(mensajes) ? mensajes : []) {
    if (!m) continue;
    const rol = m.rol === "assistant" ? "model" : "user";
    let texto = String(m.contenido || "");
    if (!texto.trim()) continue;
    if (discreto) texto = discretizar(texto);
    const ultimo = turns[turns.length - 1];
    if (ultimo && ultimo.role === rol) ultimo.parts[0].text += "\n\n" + texto;
    else turns.push({ role: rol, parts: [{ text: texto }] });
  }
  return turns;
}
function agregarTurnoUsuario(contents, texto) {
  if (!texto || !String(texto).trim()) return contents;
  const limpio = String(texto).trim();
  const ultimo = contents[contents.length - 1];
  if (ultimo && ultimo.role === "user") ultimo.parts[0].text += "\n\n" + limpio;
  else contents.push({ role: "user", parts: [{ text: limpio }] });
  return contents;
}
export function limitarMensajesPorLongitud(mensajes, maximo, desdeElFinal = false) {
  if (!Array.isArray(mensajes) || !mensajes.length || !(maximo > 0)) return [];
  const lista = desdeElFinal ? mensajes.slice().reverse() : mensajes.slice();
  const resultado = [];
  let total = 0;
  for (const m of lista) {
    const texto = String(m.contenido || "");
    if (total >= maximo) break;
    if (total + texto.length > maximo) {
      const corte = texto.slice(0, Math.max(0, maximo - total));
      resultado.push({ ...m, contenido: (desdeElFinal ? "[...parte inicial del chat omitida por longitud...]\n\n" : "") + corte + (desdeElFinal ? "" : "... (truncado)") });
      total = maximo;
      break;
    }
    resultado.push(m);
    total += texto.length;
  }
  return desdeElFinal ? resultado.reverse() : resultado;
}
let ultimoFinishGemini = "";
async function peticionGeminiTexto({ systemPrompt, contenido, mensajes, instruccion, modelo, nivelSeguridad = "suave", maxOutputTokens = 4096, temperature = 0.3, discreto = false }) {
  const apiKey = getGeminiKey();
  if (!apiKey) {
    const err = new Error("No hay API Key configurada");
    err.tipo = "clave";
    throw err;
  }
  let contents;
  if (Array.isArray(mensajes) && mensajes.length) {
    contents = construirContenidoGemini(mensajes, discreto);
    agregarTurnoUsuario(contents, discreto ? discretizar(instruccion) : instruccion);
    if (!contents.length) throw new Error("No hay mensajes para enviar a Gemini");
  } else {
    const cuerpo = discreto ? discretizar(contenido) : contenido;
    if (!String(cuerpo || "").trim()) throw new Error("No hay texto para enviar a Gemini");
    contents = [{ role: "user", parts: [{ text: cuerpo }] }];
    agregarTurnoUsuario(contents, discreto ? discretizar(instruccion) : instruccion);
  }
  const body = {
    contents,
    safetySettings: getSafetySettingsNivel(nivelSeguridad),
    generationConfig: { temperature, topP: 0.9, topK: 40, maxOutputTokens }
  };
  if (systemPrompt) body.system_instruction = { parts: [{ text: systemPrompt }] };
  let response;
  try {
    response = await fetch(geminiUrl(modelo, false), { method: "POST", headers: geminiHeaders(apiKey), body: JSON.stringify(body) });
  } catch (err) {
    const e2 = new Error("No se pudo conectar con Gemini. Revisa tu conexión e intenta de nuevo.");
    e2.tipo = "red";
    throw e2;
  }
  if (!response.ok) {
    const errText = await response.text();
    let msg = "";
    try {
      const errJson = JSON.parse(errText);
      msg = errJson.error?.message || "";
    } catch {
    }
    if (/API key not valid|invalid authentication|API_KEY_INVALID/i.test(msg)) {
      const e3 = new Error("Tu API Key de Gemini es inválida o fue revocada. Reconfígurala en Ajustes de Rol (🎭)");
      e3.tipo = "clave";
      throw e3;
    }
    if (response.status === 429 || /quota|rate limit|too many requests|resource_exhausted/i.test(msg)) {
      const e3 = new Error("Límite de peticiones alcanzado. Espera unos segundos y reintenta.");
      e3.tipo = "cuota";
      throw e3;
    }
    if (response.status === 400 && /safety|block|threshold|harm|prohibited/i.test(msg)) throw crearErrorBloqueo("La petición fue rechazada por los filtros de seguridad de Gemini.", null, { tipo: "bloqueo", detalle: String(msg).slice(0, 300) });
    const e2 = new Error(msg || `Error de Gemini (${response.status})`);
    e2.tipo = response.status >= 500 ? "servidor" : "modelo";
    throw e2;
  }
  const data = await response.json();
  anotarUsoUnico(data.usageMetadata);
  const candidato = data.candidates?.[0];
  const finish = String(candidato?.finishReason || "").toUpperCase();
  const texto = (candidato?.content?.parts || []).map((p) => p.text || "").join("").trim();
  ultimoFinishGemini = finish;
  if (texto && (!finish || finish === "STOP" || finish === "MAX_TOKENS")) return texto;
  if (finish && finish !== "STOP" && finish !== "MAX_TOKENS") throw crearErrorBloqueo(`Gemini bloqueó la respuesta (${finish}).`, texto, { tipo: "bloqueo" });
  if (data.promptFeedback?.blockReason) {
    console.warn("🛡️ Gemini bloqueó la petición. promptFeedback:", JSON.stringify(data.promptFeedback));
    throw crearErrorBloqueo(`Gemini bloqueó la petición (${data.promptFeedback.blockReason}).`, texto, { tipo: "bloqueo", detalle: JSON.stringify(data.promptFeedback).slice(0, 400) });
  }
  if (texto) return texto;
  const e = new Error("Gemini no devolvió ninguna respuesta. Intenta de nuevo.");
  e.tipo = "generico";
  throw e;
}
function construirPlanesEscalada(nivelBase, modeloBase) {
  const modelos = [...new Set([modeloBase, getGeminiModel(), ...GEMINI_MODELOS_RESPALDO].filter(Boolean))].slice(0, 4);
  const base = modelos[0], alterno = modelos[1] || modelos[0];
  const planes = [
    { modelo: base, nivel: nivelBase, forma: "normal" },
    { modelo: base, nivel: "bloqueo_minimo", forma: "normal" },
    { modelo: alterno, nivel: "bloqueo_minimo", forma: "normal" },
    { modelo: base, nivel: "bloqueo_minimo", forma: "discreta" },
    { modelo: alterno, nivel: "bloqueo_minimo", forma: "discreta" },
    { modelo: base, nivel: "off", forma: "discreta" },
    { modelo: alterno, nivel: "off", forma: "discreta" },
    { modelo: base, nivel: "off", forma: "neutra" },
    { modelo: alterno, nivel: "off", forma: "neutra" }
  ];
  const vistos = /* @__PURE__ */ new Set(), finales = [];
  for (const plan of planes) {
    const clave = `${plan.modelo}|${plan.nivel}|${plan.forma}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    finales.push(plan);
  }
  return finales;
}
export async function generarConGeminiResiliente({ systemPrompt, sistemaNeutro = null, contenido, mensajes, instruccion, instruccionNeutra = null, maxOutputTokens = 4096, temperature = 0.3, nivelInicial = null, modelo = null, maxIntentos = null, accionCR = "resumen", chatId = app.currentChatId }) {
  if (usaCR()) {
    const r = await peticionCRTexto({ systemPrompt, contenido, mensajes, instruccion, accion: accionCR, chatId });
    return { texto: r.texto, modelo: `deepseek-${modeloCR()}`, nivel: "cr", forma: "normal", intentos: 1, parcial: false, cortado: r.cortado };
  }
  const parsed = parsearSystemPrompt(app.currentCharacter?.system_prompt);
  const nivelBase = normalizarNivelSeguridad(nivelInicial || app.currentCharacter?.intensidad || parsed.intensidad || "suave");
  const planes = construirPlanesEscalada(nivelBase, modelo || getSummaryModel());
  const limite = Math.max(1, Math.min(maxIntentos || planes.length, planes.length));
  let mejorParcial = "", ultimoError = null, intentos = 0, seguidos = 0, ultimoTipo = "";
  for (let i = 0; i < limite; i++) {
    const plan = planes[i];
    intentos++;
    const discreto = plan.forma !== "normal";
    const neutro = plan.forma === "neutra";
    try {
      const texto = await peticionGeminiTexto({
        systemPrompt: neutro ? sistemaNeutro || SISTEMA_NEUTRO : systemPrompt,
        contenido,
        mensajes,
        instruccion: neutro ? instruccionNeutra || instruccion : instruccion,
        modelo: plan.modelo,
        nivelSeguridad: plan.nivel,
        maxOutputTokens,
        temperature,
        discreto
      });
      registrarDiagnostico({ accion: "ok", modelo: plan.modelo, nivel: plan.nivel, forma: plan.forma, intento: intentos });
      if (intentos > 1) console.log(`🛡️ Gemini respondió tras ${intentos} intentos (${plan.modelo} · ${plan.nivel} · ${plan.forma})`);
      return { texto, modelo: plan.modelo, nivel: plan.nivel, forma: plan.forma, intentos, parcial: false, cortado: ultimoFinishGemini === "MAX_TOKENS" };
    } catch (err2) {
      if (err2.textoParcial && err2.textoParcial.length > mejorParcial.length) mejorParcial = err2.textoParcial;
      const tipo = err2.tipo || (esErrorDeBloqueo(err2) ? "bloqueo" : "generico");
      registrarDiagnostico({ accion: "fallo", modelo: plan.modelo, nivel: plan.nivel, forma: plan.forma, intento: intentos, tipo, mensaje: String(err2.message || "").slice(0, 220) });
      if (tipo === "clave") throw err2;
      if (tipo === ultimoTipo) seguidos++;
      else {
        seguidos = 1;
        ultimoTipo = tipo;
      }
      if (esErrorDeBloqueo(err2)) console.warn(`🛡️ Intento ${intentos} bloqueado (${plan.modelo} · ${plan.nivel} · ${plan.forma}). Probando otra estrategia…`);
      else console.warn(`⚠️ Intento ${intentos} con ${plan.modelo} falló (${tipo}): ${err2.message}`);
      if (esErrorDeBloqueo(err2)) ultimoError = err2;
      else if (!ultimoError) ultimoError = err2;
      if (seguidos >= 3 && tipo !== "bloqueo") throw err2;
    }
  }
  if (mejorParcial.trim().length >= 400) return { texto: mejorParcial.trim(), modelo: planes[0].modelo, nivel: "parcial", forma: "parcial", intentos, parcial: true };
  if (ultimoError) {
    ultimoError.intentos = intentos;
    throw ultimoError;
  }
  const err = new Error("No se pudo obtener respuesta de Gemini. Intenta de nuevo.");
  err.tipo = "generico";
  err.intentos = intentos;
  throw err;
}
function dividirTextoEnTramos(texto, maximo) {
  const parrafos = String(texto || "").split(/\n{2,}/);
  const tramos = [];
  let actual = "";
  for (const parrafo of parrafos) {
    if (parrafo.length > maximo) {
      let resto = parrafo;
      while (resto.length > maximo) {
        tramos.push(resto.slice(0, maximo));
        resto = resto.slice(maximo);
      }
      if (resto) actual = actual ? `${actual}

${resto}` : resto;
      continue;
    }
    if (actual && actual.length + parrafo.length + 2 > maximo) {
      tramos.push(actual);
      actual = parrafo;
    } else actual = actual ? `${actual}

${parrafo}` : parrafo;
  }
  if (actual.trim()) tramos.push(actual);
  return tramos.filter((t) => t.trim());
}
const RESUMEN_TRAMO_CARACTERES = 14e3;
const DIGESTO_TRAMO_CARACTERES = 9e3;
const MAX_TRAMOS = 40;
export function textoDeMensajes(mensajes) {
  const nombreUsuario = app.userRoleName || "el usuario";
  const nombrePersonaje = app.currentCharacter?.nombre || "el personaje principal";
  return (Array.isArray(mensajes) ? mensajes : []).filter((m) => m && (m.rol === "user" || m.rol === "assistant")).map((m) => app.currentGrupo && m.rol === "assistant" ? String(m.contenido || "") : `${m.rol === "assistant" ? nombrePersonaje : nombreUsuario}: ${String(m.contenido || "")}`).join("\n\n");
}
function contextoDigesto() {
  if (app.currentGrupo) return `Ficha: en los turnos "user" habla ${app.userRoleName || "el usuario"}; en los turnos "model" hablan los personajes del grupo «${app.currentGrupo.nombre}», y cada mensaje empieza con el nombre de quien habla.`;
  return `Ficha: en los turnos "user" habla ${app.userRoleName || "el usuario"}; en los turnos "model" habla ${app.currentCharacter?.nombre || "el personaje principal"}.`;
}
export function unirDigestoTramos(partes) {
  return partes.map((p, i) => `• Tramo ${i + 1}: ${p}`).join("\n\n");
}
const DIGESTO_PROMPT = `Vas a leer un fragmento de una conversación de ficción (turnos "user" y "model") y describir lo que ocurre.
Reglas:
- Escribe en tercera persona, de forma objetiva y neutral.
- Incluye hechos, decisiones, promesas, emociones y cómo cambia la relación entre los personajes.
- Menciona los nombres de los personajes que aparecen.
- No copies diálogos largos ni inventes nada que no aparezca en el fragmento.
- Responde solo con la descripción, en un máximo de 200 palabras.`;
export async function digestoTramos(mensajes, { nivelInicial = "bloqueo_minimo", onProgreso = null, maxIntentosPorTramo = 3, chatId = app.currentChatId } = {}) {
  const texto = textoDeMensajes(mensajes);
  const tramos = dividirTextoEnTramos(texto, DIGESTO_TRAMO_CARACTERES).slice(0, MAX_TRAMOS);
  if (!tramos.length) return { partes: [], omitidos: 0, total: 0, texto };
  const partes = [];
  let omitidos = 0;
  for (let i = 0; i < tramos.length; i++) {
    if (onProgreso) {
      try {
        onProgreso(i + 1, tramos.length);
      } catch {
      }
    }
    try {
      const { texto: parte } = await generarConGeminiResiliente({
        systemPrompt: DIGESTO_PROMPT,
        contenido: `${contextoDigesto()}

Fragmento ${i + 1} de ${tramos.length}:

${tramos[i]}`,
        maxOutputTokens: 1200,
        temperature: 0.25,
        nivelInicial,
        maxIntentos: maxIntentosPorTramo,
        chatId
      });
      if (String(parte || "").trim()) partes.push(parte.trim());
      else omitidos++;
    } catch (err) {
      if (!esErrorDeBloqueo(err)) throw err;
      omitidos++;
      console.warn(`🛡️ Tramo ${i + 1}/${tramos.length} bloqueado; se omite y se continúa con el resto.`);
    }
  }
  return { partes, omitidos, total: tramos.length, texto };
}
const RESUMEN_INTRO = `Eres la memoria de un chat de rol. Los turnos "user" (marcados «[Escribe {{user}}]») son de {{user}}: lo que se hace o se dice ahí, aunque no diga quién («*Se sienta*», «Gracias»), lo hizo o lo dijo {{user}}, salvo que nombre a otro personaje como el que actúa. Los turnos "model" o "assistant" son de los personajes y el narrador.`;
const RESUMEN_GUIA_PERSONAJES = `Una entrada corta (máximo unas 60 palabras) por cada personaje que haya aparecido, también los secundarios que llegaron después, y una para {{user}}. Empieza cada entrada con «- Nombre:». Cada entrada dice cómo está ese personaje AHORA, no lo que hizo en la última escena: los hechos van en la «Historia».
- Si el personaje ya está descrito en la FICHA (va más abajo, si la hay): NO describas su personalidad ni su forma de hablar, porque la ficha manda. Anota solo lo que la historia agregó o cambió: su relación actual con {{user}} y con los demás, qué sabe y qué no, apodos, promesas y cambios que de verdad pasaron (por ejemplo, «ya le dijo a {{user}} lo que siente»).
- Si no está en la ficha (o no hay ficha): edad o aspecto si se dijo, personalidad y cómo habla (tono, muletillas), tal como se mostró en los mensajes y, si existe, en el saludo inicial.
- Para {{user}}: solo lo que hizo, dijo o decidió. No le pongas género si no está claro.
- Di si los personajes ya conocen el nombre de {{user}} (si la ficha dice que ya se conocían, lo conocen).`;
const RESUMEN_GUIA_DATOS = `Datos concretos que no cambian y que alguien podría preguntar más adelante: números (páginas, horas, cantidades), nombres y apodos, sabores y gustos, qué había dentro de algo, de quién es cada cosa, lugares, fechas, acuerdos y promesas. Una línea corta por dato, que empiece con «- » y diga de quién o de qué es (por ejemplo, «- Tarea de matemáticas: página 40, la dijo Kai»). Solo lo que se dijo de verdad.`;
const RESUMEN_GUIA_AHORA = `Lista corta, una línea por punto: dónde están y qué momento del día es; quiénes están presentes y cómo está cada uno (sentado, de pie, junto a quién, escondido…); quién tiene cada objeto importante en la mano o consigo; y qué quedó pendiente.`;
const RESUMEN_REGLAS = `REGLAS:
- NO inventes nada que no esté en el texto: si algo no se dijo (una edad, un apellido), no lo pongas
- NO adivines sentimientos ni intenciones ocultas que no se mostraron claramente
- Describe a cada personaje por lo que hizo, no por el tono de sus últimas respuestas: si en los últimos mensajes alguien sonó distinto a su ficha, eso no cambia su personalidad
- NO copies diálogos ni frases de los personajes
- Responde ÚNICAMENTE con las cuatro secciones, sin introducciones ni explicaciones`;
const RESUMEN_PROMPT_SISTEMA = `${RESUMEN_INTRO} Escribe la memoria que leerá la IA del rol para seguir la historia sin olvidar ni contradecir nada. Usa EXACTAMENTE estas cuatro secciones, con estos títulos:

## Personajes
${RESUMEN_GUIA_PERSONAJES}

## Datos fijos
${RESUMEN_GUIA_DATOS}

## Historia
Lo que pasó, en orden y condensado: hechos, decisiones, promesas, acuerdos, secretos revelados y lugares. Di siempre QUIÉN hizo o dijo cada cosa importante (no confundas lo que hizo {{user}} con lo que hizo otro personaje). Lo más antiguo, más resumido; lo más reciente, con más detalle. Máximo unas 600 palabras.

## Ahora mismo
${RESUMEN_GUIA_AHORA}

${RESUMEN_REGLAS}`;
const RESUMEN_PROMPT_ACTUALIZAR = `${RESUMEN_INTRO} Este chat ya tiene una memoria (va más abajo, como contexto) y ahora recibes los mensajes que vinieron después. Tu tarea es ACTUALIZAR la memoria con esos mensajes nuevos. No reescribas la historia vieja: la app la conserva sola. Usa EXACTAMENTE estas cuatro secciones, con estos títulos:

## Personajes
La lista COMPLETA y actualizada: todos los personajes de la memoria anterior (cópialos aunque no salgan en los mensajes nuevos) más los que aparecieron ahora, y {{user}}. Para cada uno que ya estaba, parte de su entrada anterior: conserva todo lo que sigue siendo cierto y solo agrega o corrige lo que cambió. Nunca la reemplaces por un resumen de los mensajes nuevos.
${RESUMEN_GUIA_PERSONAJES}

## Datos nuevos
Solo los datos concretos NUEVOS que aparecen en los mensajes nuevos; no repitas los que ya están en la memoria. ${RESUMEN_GUIA_DATOS} Si no hay ninguno, escribe «- (ninguno)».

## Historia nueva
Solo lo que pasa en los mensajes nuevos, en orden y condensado, diciendo QUIÉN hizo o dijo cada cosa importante. Sigue desde donde termina la historia anterior, sin repetirla ni resumirla otra vez. Máximo unas 400 palabras.

## Ahora mismo
Cómo quedó todo al final de los mensajes nuevos. ${RESUMEN_GUIA_AHORA}

${RESUMEN_REGLAS}`;
const RESUMEN_PROMPT_CONDENSAR = "Eres la memoria de un chat de rol. Recibes la parte más antigua de la historia de un chat. Reescríbela como una lista corta de viñetas en orden cronológico: una viñeta por hecho importante, que empiece con «- », de 25 palabras o menos, diciendo quién hizo cada cosa. Junta en una sola viñeta lo que pasó seguido. Conserva nombres, objetos, promesas y secretos revelados; quita descripciones, gestos, tono, diálogos y lo que se repite. No pases del número de viñetas que se te pide. No inventes nada. Responde solo con el texto condensado, sin títulos.";
const RESUMEN_PROMPT_TRAMO = `${RESUMEN_PROMPT_SISTEMA}

IMPORTANTE: este texto es solo un tramo de una conversación más larga. Resume lo que ocurre en este tramo manteniendo nombres, decisiones y emociones, con lenguaje descriptivo y neutro.`;
const RESUMEN_PROMPT_UNIR = `Eres un asistente experto en resumir conversaciones de ficción. Recibirás resúmenes parciales, en orden cronológico, de una misma historia. Únelos en UNA ÚNICA memoria con cuatro secciones (## Personajes, ## Datos fijos, ## Historia, ## Ahora mismo): en «Personajes», una entrada por personaje con lo último que se sabe de él (relaciones, lo que sabe, cambios reales); en «Datos fijos», todos los datos concretos sin repetir; en «Historia», todo en orden cronológico, sin repeticiones y diciendo quién hizo cada cosa; en «Ahora mismo», el estado del último tramo, con quién tiene cada objeto importante. Conserva todos los hechos, nombres, decisiones, promesas, objetos y relaciones importantes, y no añadas nada que no aparezca en los parciales. Responde solo con la memoria final.`;
async function resumirPorTramos(texto, nivel, chatId = app.currentChatId) {
  const tramos = dividirTextoEnTramos(texto, RESUMEN_TRAMO_CARACTERES).slice(0, MAX_TRAMOS);
  if (tramos.length <= 1) throw crearErrorBloqueo("Los filtros de seguridad de Gemini bloquearon el resumen de esta conversación.", null, { tipo: "bloqueo" });
  console.warn(`🛡️ Resumiendo por tramos: ${tramos.length} partes.`);
  const partes = [];
  let omitidos = 0;
  for (let i = 0; i < tramos.length; i++) {
    try {
      const { texto: parte } = await generarConGeminiResiliente({
        systemPrompt: RESUMEN_PROMPT_TRAMO,
        contenido: `Tramo ${i + 1} de ${tramos.length} de una conversación de ficción:

${tramos[i]}`,
        maxOutputTokens: 2048,
        temperature: 0.25,
        nivelInicial: "bloqueo_minimo",
        maxIntentos: 3,
        chatId
      });
      if (String(parte || "").trim()) partes.push(parte.trim());
      else omitidos++;
    } catch (err) {
      if (!esErrorDeBloqueo(err)) throw err;
      omitidos++;
      console.warn(`🛡️ Tramo ${i + 1}/${tramos.length} bloqueado; se omite y se continúa con el resto.`);
    }
  }
  const utiles = partes.filter(Boolean);
  if (!utiles.length) throw crearErrorBloqueo("Los filtros de seguridad de Gemini bloquearon toda la conversación.", null, { tipo: "bloqueo" });
  let resumen = utiles.length === 1 ? utiles[0] : unirDigestoTramos(utiles);
  if (utiles.length > 1) {
    try {
      const { texto: unido } = await generarConGeminiResiliente({ systemPrompt: RESUMEN_PROMPT_UNIR, contenido: resumen, maxOutputTokens: 4096, temperature: 0.25, nivelInicial: "bloqueo_minimo", maxIntentos: 3, chatId });
      if (String(unido || "").trim()) resumen = unido.trim();
    } catch (err) {
      if (!esErrorDeBloqueo(err)) throw err;
      console.warn("🛡️ No se pudieron unir los tramos; se conservan por separado.");
    }
  }
  if (omitidos > 0) resumen += `

(Nota: ${omitidos} tramo${omitidos !== 1 ? "s" : ""} de la conversación no se pudo resumir por los filtros del modelo.)`;
  return resumen;
}
const RESUMEN_MAX_SISTEMA = 11800, MEMORIA_HISTORIA_MAX = 6000, MEMORIA_HISTORIA_RECIENTE = 2500, MEMORIA_DATOS_MAX = 3500, MEMORIA_ENTRADA_MAX = 600;
function seccionesMemoria(texto) {
  const out = { personajes: "", datos: "", historia: "", ahora: "", ok: false };
  const partes = String(texto || "").split(/^##[ \t]*/m);
  for (const p of partes.slice(1)) {
    const salto = p.indexOf("\n");
    const titulo = (salto < 0 ? p : p.slice(0, salto)).trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const cuerpo = (salto < 0 ? "" : p.slice(salto + 1)).trim();
    const clave = titulo.startsWith("personaje") ? "personajes" : titulo.startsWith("dato") ? "datos" : titulo.startsWith("historia") ? "historia" : titulo.startsWith("ahora") ? "ahora" : "";
    if (!clave || !cuerpo) continue;
    out[clave] = out[clave] ? out[clave] + "\n\n" + cuerpo : cuerpo;
    out.ok = true;
  }
  return out;
}
function entradasLista(texto) {
  const entradas = [];
  for (const linea of String(texto || "").split("\n")) {
    if (/^\s*[-*•]\s+/.test(linea) || !entradas.length) entradas.push(linea.trimEnd());
    else if (linea.trim()) entradas[entradas.length - 1] += "\n" + linea.trimEnd();
  }
  return entradas.filter((e) => e.trim());
}
function claveEntrada(e) {
  const t = String(e).replace(/^\s*[-*•]\s+/, "").replace(/\*\*/g, "");
  const nombre = (t.split(/[:—–]/)[0] || t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  if (/\{\{\s*user\s*\}\}/.test(nombre)) return "{{user}}";
  const limpio = nombre.replace(/\s*\(.*\)$/, "").trim();
  const rol = typeof app.userRoleName === "string" ? app.userRoleName.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim() : "";
  return rol && limpio === rol ? "{{user}}" : limpio;
}
function partesEntrada(e) {
  const t = String(e).replace(/^\s*[-*•]\s+/, "").trim();
  const m = t.match(/^(.{1,80}?)[:—–]\s*([\s\S]*)$/);
  return m ? { nombre: m[1].trim(), cuerpo: m[2].trim() } : { nombre: "", cuerpo: t };
}
function frasesEntrada(texto) {
  return String(texto || "").replace(/\s+/g, " ").split(/(?<=[.!?…])\s+/).map((f) => f.trim()).filter(Boolean);
}
function unirEntradaPersonaje(vieja, nueva) {
  const v = partesEntrada(vieja), n = partesEntrada(nueva);
  if (!v.cuerpo) return nueva;
  const norm = (f) => f.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ]+/g, " ").trim();
  const palabras = (t) => new Set(norm(t).split(" ").filter((p) => p.length > 3));
  const pv = palabras(v.cuerpo), pn = palabras(n.cuerpo);
  if (pv.size && [...pv].filter((p) => pn.has(p)).length >= pv.size * 0.5) return nueva;
  const nuevas = frasesEntrada(n.cuerpo), vistas = new Set(nuevas.map(norm));
  const viejas = frasesEntrada(v.cuerpo).filter((f) => !vistas.has(norm(f)));
  while (viejas.length && [...viejas, ...nuevas].join(" ").length > MEMORIA_ENTRADA_MAX) viejas.shift();
  const nombre = (/\{\{\s*user\s*\}\}/.test(v.nombre) ? v.nombre : n.nombre || v.nombre).replace(/\*\*/g, "");
  return `- ${nombre}: ${[...viejas, ...nuevas].map((f) => f.charAt(0).toUpperCase() + f.slice(1)).join(" ")}`;
}
function fusionarPersonajesMemoria(viejo, nuevo) {
  const nuevas = entradasLista(nuevo);
  if (!nuevas.length) return String(viejo || "").trim();
  const anteriores = new Map(entradasLista(viejo).map((e) => [claveEntrada(e), e]));
  const claves = new Set(nuevas.map(claveEntrada));
  const faltan = [...anteriores].filter(([k]) => !claves.has(k)).map(([, e]) => e);
  return [...nuevas.map((e) => anteriores.has(claveEntrada(e)) ? unirEntradaPersonaje(anteriores.get(claveEntrada(e)), e) : e), ...faltan].join("\n");
}
function fusionarDatosMemoria(viejo, nuevo) {
  const norm = (s) => String(s).replace(/^\s*[-*•]\s+/, "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ]+/g, " ").trim();
  const vistos = new Set(), lista = [];
  for (const e of [...entradasLista(viejo), ...entradasLista(nuevo)]) {
    const n = norm(e);
    if (!n || /^\(?ninguno\)?$/.test(n) || n === "ninguno" || vistos.has(n)) continue;
    vistos.add(n);
    lista.push(/^\s*[-*•]\s+/.test(e) ? e.trim() : "- " + e.trim());
  }
  while (lista.length > 1 && lista.join("\n").length > MEMORIA_DATOS_MAX) lista.shift();
  return lista.join("\n");
}
function componerMemoria({ personajes, datos, historia, ahora }) {
  return [["Personajes", personajes], ["Datos fijos", datos], ["Historia", historia], ["Ahora mismo", ahora]].filter(([, c]) => String(c || "").trim()).map(([t, c]) => `## ${t}\n${String(c).trim()}`).join("\n\n");
}
function fusionarMemoria(previo, salida) {
  const v = seccionesMemoria(previo), n = seccionesMemoria(salida);
  if (!v.ok) return String(salida || "").trim() || String(previo || "").trim();
  if (!n.ok) return componerMemoria({ ...v, historia: [v.historia, String(salida || "").trim()].filter(Boolean).join("\n\n") });
  return componerMemoria({
    personajes: fusionarPersonajesMemoria(v.personajes, n.personajes),
    datos: fusionarDatosMemoria(v.datos, n.datos),
    historia: [v.historia, n.historia].filter(Boolean).join("\n\n"),
    ahora: n.ahora || v.ahora
  });
}
async function compactarHistoriaMemoria(memoria, nivel, chatId = app.currentChatId) {
  const s = seccionesMemoria(memoria);
  if (!s.ok || s.historia.length <= MEMORIA_HISTORIA_MAX) return memoria;
  let corte = s.historia.length - MEMORIA_HISTORIA_RECIENTE;
  const parrafo = s.historia.lastIndexOf("\n\n", corte);
  if (parrafo > s.historia.length * 0.3) corte = parrafo;
  const antigua = s.historia.slice(0, corte).trim(), reciente = s.historia.slice(corte).trim();
  const palabras = antigua.split(/\s+/).length;
  try {
    const { texto } = await generarConGeminiResiliente({ systemPrompt: RESUMEN_PROMPT_CONDENSAR, sistemaNeutro: SISTEMA_NEUTRO, contenido: `Parte más antigua de la historia (escríbela en ${Math.max(6, Math.min(25, Math.round(palabras / 70)))} viñetas como máximo):\n\n${antigua}`, maxOutputTokens: 2048, temperature: 0.2, nivelInicial: nivel, chatId });
    const condensada = String(texto || "").replace(/^##[^\n]*\n/, "").trim();
    if (!condensada || condensada.length > antigua.length * 0.9) return memoria;
    return componerMemoria({ ...s, historia: `${condensada}\n\n${reciente}` });
  } catch (err) {
    console.warn("No se pudo condensar la historia de la memoria:", err?.message || err);
    return memoria;
  }
}
function fichaParaResumen() {
  if (app.currentGrupo && typeof miembrosGrupo === "function") {
    const lineas = miembrosGrupo().map((m) => `- ${nombreMiembro(m)}: ${String(m.pj.descripcion_corta || "").replace(/\s+/g, " ").trim().slice(0, 200) || "personaje del grupo"}`);
    const escena = String(app.currentGrupo.escenario || "").replace(/\s+/g, " ").trim().slice(0, 1200);
    return lineas.length ? { tipo: "ficha", texto: `FICHA · personajes del grupo «${app.currentGrupo.nombre}» (cada uno tiene su ficha propia, así que no describas su personalidad ni su forma de hablar). Sus presentaciones se escribieron para sus chats a solas: el lugar y la situación que cuentan NO son los de esta historia, no los metas en la memoria:\n${lineas.join("\n")}${escena ? `\n\nESCENA REAL DEL GRUPO (así empezó esta historia):\n${escena}` : ""}` } : { tipo: "", texto: "" };
  }
  if (!app.currentCharacter || app.currentCharacter.esGrupo) return { tipo: "", texto: "" };
  const p = parsearSystemPrompt(app.currentCharacter.system_prompt);
  const nombre = String(app.currentCharacter.nombre || "").trim() || "el personaje";
  if (p.personalidad.trim()) return { tipo: "ficha", texto: `FICHA de «${nombre}» (solo como referencia: no la resumas ni la copies)
${p.personalidad.trim()}` };
  const saludo = String(app.currentCharacter.saludo || "").trim();
  return saludo ? { tipo: "saludo", texto: `SALUDO INICIAL de «${nombre}» (este personaje no tiene ficha escrita: úsalo para describir a los personajes; no lo resumas como si fuera parte de la historia)
${saludo}` } : { tipo: "", texto: "" };
}
function sistemaParaResumen(resumenPrevio = "") {
  const previo = separarMarcaResumen(String(resumenPrevio || "")).texto.trim();
  const ref = fichaParaResumen();
  if (!previo) {
    const topeFicha = ref.texto ? Math.max(1200, Math.min(2500, RESUMEN_MAX_SISTEMA - RESUMEN_PROMPT_SISTEMA.length - 8)) : 0;
    return [RESUMEN_PROMPT_SISTEMA, ref.texto ? ref.texto.slice(0, topeFicha) : ""].filter(Boolean).join("\n\n");
  }
  const s = seccionesMemoria(previo);
  const cola = (t, n) => t.length > n ? "…" + t.slice(-n) : t;
  const contexto = s.ok ? [
    "MEMORIA ANTERIOR DE ESTE CHAT (solo como contexto; la app la conserva, no la repitas):",
    s.personajes ? `## Personajes\n${s.personajes.slice(0, 2500)}` : "",
    s.datos ? `## Datos fijos (ya guardados)\n${cola(s.datos, 2000)}` : "",
    s.historia ? `## Cómo termina la historia anterior\n${cola(s.historia, 1200)}` : "",
    s.ahora ? `## Cómo estaba todo justo antes de los mensajes nuevos\n${s.ahora.slice(0, 900)}` : ""
  ].filter(Boolean).join("\n\n") : `MEMORIA ANTERIOR DE ESTE CHAT (solo como contexto):\n${cola(previo, 4000)}`;
  const libre = RESUMEN_MAX_SISTEMA - RESUMEN_PROMPT_ACTUALIZAR.length - contexto.length - 8;
  const ficha = ref.texto && libre > 600 ? ref.texto.slice(0, Math.min(2500, libre)) : "";
  return [RESUMEN_PROMPT_ACTUALIZAR, ficha, contexto].filter(Boolean).join("\n\n").slice(0, RESUMEN_MAX_SISTEMA);
}
async function resumirHistorialConGemini({ mensajes, contenido, resumenPrevio = "", intensidad = null, chatId = app.currentChatId } = {}) {
  const lista = (Array.isArray(mensajes) ? mensajes.filter((m) => m && (m.rol === "user" || m.rol === "assistant")) : []).map((m) => m.rol === "user" ? { ...m, contenido: `[Escribe {{user}}] ${String(m.contenido || "")}` } : m);
  const limpio = String(contenido || "").trim() || lista.map((m) => String(m.contenido || "")).join("\n\n").trim();
  if (!limpio) throw new Error("No hay texto para resumir");
  const parsed = parsearSystemPrompt(app.currentCharacter?.system_prompt);
  const nivelBase = normalizarIntensidad(intensidad || app.currentCharacter?.intensidad || parsed.intensidad || "suave");
  const previo = separarMarcaResumen(String(resumenPrevio || "")).texto.trim();
  const terminar = async (salida) => {
    const texto = String(salida || "").trim();
    if (!previo) return texto;
    return await compactarHistoriaMemoria(fusionarMemoria(previo, texto), nivelBase, chatId);
  };
  if (usaCR() && limpio.length > 6e4) return await terminar(await resumirPorTramos(limpio, nivelBase, chatId));
  const sistemaResumen = sistemaParaResumen(previo);
  try {
    const { texto: resumen } = await generarConGeminiResiliente({
      systemPrompt: sistemaResumen,
      sistemaNeutro: SISTEMA_NEUTRO,
      mensajes: lista.length ? lista : void 0,
      contenido: lista.length ? void 0 : `Conversación de ficción a resumir:\n\n${limpio}`,
      instruccion: lista.length ? (previo ? "Actualiza la memoria con estos mensajes nuevos, con las cuatro secciones (## Personajes completa, ## Datos nuevos, ## Historia nueva, ## Ahora mismo), sin inventar nada." : "Escribe la memoria de toda la conversación con las cuatro secciones (## Personajes, ## Datos fijos, ## Historia, ## Ahora mismo), sin inventar nada.") : void 0,
      instruccionNeutra: lista.length ? "Resume de forma objetiva la conversación anterior: hechos, decisiones, promesas y relaciones." : void 0,
      maxOutputTokens: 4096,
      temperature: 0.3,
      nivelInicial: nivelBase,
      chatId
    });
    return await terminar(resumen);
  } catch (err) {
    if (!esErrorDeBloqueo(err)) throw err;
    return await terminar(await resumirPorTramos(limpio, nivelBase, chatId));
  }
}
const RECAP_PROMPT_SISTEMA = `Analiza una conversación de ficción (turnos "user" y "model") y entrega un informe estructurado en EXACTAMENTE DOS PARTES, separadas por el marcador "===ACTUALMENTE===" (escríbelo tal cual, en mayúsculas y con tres guiones a cada lado).

PARTE 1 - LA HISTORIA (antes del marcador): relata CRONOLÓGICAMENTE todo lo sucedido. Incluye los eventos importantes y puntos de giro, las decisiones clave, los conflictos o momentos emocionales destacados, la evolución de la relación entre los personajes y el contexto relevante. Resalta en **negrita** los momentos más importantes.

===ACTUALMENTE===

PARTE 2 - ACTUALMENTE (después del marcador): describe el estado presente: de qué están hablando en los últimos mensajes, qué están haciendo los personajes, su estado emocional, la situación inmediata y hacia dónde parece dirigirse la conversación.

REGLAS OBLIGATORIAS:
- NO uses introducciones ni despedidas (nada de "Aquí está el resumen")
- NO hables en primera persona ni te refieras a ti mismo
- Responde SOLO con las dos partes, separadas exactamente por el marcador
- Usa **negritas** para nombres, eventos clave y momentos importantes
- Usa *cursivas* para emociones, estados de ánimo o detalles sutiles
- Sé conciso pero completo. Si la conversación es larga, prioriza los puntos de giro`;
const RECAP_INSTRUCCION = "Entrega el informe completo: la historia y, tras el marcador ===ACTUALMENTE===, el estado actual.";
export async function recapitularPorTramos(mensajes, { nivelInicial = "bloqueo_minimo", onProgreso = null } = {}) {
  const { partes, omitidos, total } = await digestoTramos(mensajes, { nivelInicial, onProgreso, maxIntentosPorTramo: 3 });
  if (!partes.length) throw crearErrorBloqueo("Los filtros de seguridad de Gemini bloquearon toda la conversación.", null, { tipo: "bloqueo" });
  const digest = unirDigestoTramos(partes);
  let textoFinal = "";
  try {
    const { texto } = await generarConGeminiResiliente({
      systemPrompt: RECAP_PROMPT_SISTEMA,
      sistemaNeutro: SISTEMA_NEUTRO,
      contenido: `NOTAS CRONOLÓGICAS DE LA HISTORIA (resumen por tramos, en orden):

${digest}`,
      instruccion: RECAP_INSTRUCCION,
      instruccionNeutra: RECAP_INSTRUCCION,
      maxOutputTokens: 6048,
      temperature: 0.4,
      nivelInicial: "bloqueo_minimo"
    });
    textoFinal = String(texto || "").trim();
  } catch (err) {
    if (!esErrorDeBloqueo(err)) throw err;
    console.warn("🛡️ No se pudo redactar el informe final; se entregan las notas por tramos.");
    textoFinal = `${partes.join("\n\n")}

===ACTUALMENTE===

${partes[partes.length - 1]}`;
  }
  if (omitidos > 0) textoFinal += `

(Nota: ${omitidos} de ${total} fragmentos de la conversación no se pudieron leer por los filtros de Gemini.)`;
  return { texto: textoFinal, omitidos, total };
}
const RESUMEN_LIMITE_TOKENS = 15e3, RESUMEN_RESERVA_TOKENS = 5e3;
const RESUMEN_MARCA = /^<!--sair:hasta=([^>]*)-->\n?/;
export function separarMarcaResumen(texto) {
  const t = String(texto || "");
  const m = t.match(RESUMEN_MARCA);
  return m ? { texto: t.slice(m[0].length), hasta: m[1] || null } : { texto: t, hasta: null };
}
export function componerResumenGuardado(texto, hasta) {
  const limpio = separarMarcaResumen(texto).texto;
  return hasta ? `<!--sair:hasta=${hasta}-->
${limpio}` : limpio;
}
function contextoActivoHistorial(historial) {
  const lista = Array.isArray(historial) ? historial : [];
  const resumen = lista.find((m) => m && m.rol === "summary") || null;
  const todos = lista.filter((m) => m && (m.rol === "user" || m.rol === "assistant"));
  let desde = 0;
  if (resumen?.hasta) {
    const i = todos.findIndex((m) => String(m.id) === String(resumen.hasta));
    if (i >= 0) desde = i + 1;
  }
  return { resumen, activos: todos.slice(desde), todos };
}
function tokensContextoChat(historial) {
  const { resumen, activos } = contextoActivoHistorial(historial);
  return estimarTokens(resumen?.contenido || "") + contarTokensHistorial(activos);
}
function chatNecesitaResumen(historial) {
  return tokensContextoChat(historial) > RESUMEN_LIMITE_TOKENS;
}
let medidorPeticion = 0;
export function pintarMedidorContexto(tokens, { resumen = 0, mensajes = 0, porRespuesta = 350 } = {}) {
  const btn = document.getElementById("contexto-medidor");
  if (!btn) return;
  if (tokens == null) {
    btn.hidden = true;
    cerrarPopoverContexto();
    return;
  }
  const parte = (n) => Math.min(100, n / RESUMEN_LIMITE_TOKENS * 100), pct = Math.round(parte(tokens)), lleno = tokens > RESUMEN_LIMITE_TOKENS;
  const pop = document.getElementById("contexto-popover"), nivel = lleno ? "lleno" : pct >= 80 ? "alto" : "bajo";
  const numero = (n) => n.toLocaleString("es", { useGrouping: "always" });
  const faltan = Math.max(1, Math.round((RESUMEN_LIMITE_TOKENS - tokens) / porRespuesta));
  btn.hidden = false;
  btn.dataset.nivel = pop.dataset.nivel = nivel;
  document.getElementById("contexto-medidor-relleno").style.strokeDasharray = `${pct} 100`;
  cambiarTextoBarra(document.getElementById("contexto-medidor-texto"), `${pct}%`);
  btn.title = lleno ? "Memoria llena: el chat se resume con tu próximo mensaje" : `Memoria del chat: ${pct}%. ${faltan === 1 ? "Falta 1 respuesta" : `Faltan unas ${numero(faltan)} respuestas`} para el próximo resumen`;
  btn.setAttribute("aria-label", btn.title);
  document.getElementById("cz-memoria-titulo").textContent = lleno ? "Toca resumir" : faltan === 1 ? "Falta 1 respuesta" : `Faltan unas ${numero(faltan)} respuestas`;
  document.getElementById("contexto-popover-texto").textContent = lleno ? "Lo más antiguo se resume solo cuando envíes tu próximo mensaje, o puedes hacerlo ya. Tus mensajes no se borran." : "Después, lo más antiguo del chat se resume solo para que no se olvide. Tus mensajes no se borran.";
  document.getElementById("cz-tira-resumen").style.width = `${parte(resumen)}%`;
  document.getElementById("cz-tira-mensajes").style.width = `${Math.min(100 - parte(resumen), parte(tokens - resumen))}%`;
  document.getElementById("cz-dato-resumen").textContent = `${Math.round(parte(resumen))}%`;
  document.getElementById("cz-dato-resumen").parentElement.hidden = !resumen;
  document.getElementById("cz-dato-mensajes").textContent = numero(mensajes);
  document.getElementById("contexto-resumir").hidden = tokens < RESUMEN_RESERVA_TOKENS * 1.5;
  document.getElementById("cz-pie").textContent = `${numero(tokens)} de ${numero(RESUMEN_LIMITE_TOKENS)} tokens.${usaCR() ? " Resumir no gasta créditos." : ""}`;
}
export async function refrescarMedidorContexto(chatId = app.currentChatId, mensajesConocidos = null) {
  const id = ++medidorPeticion;
  if (!chatId) {
    pintarMedidorContexto(null);
    return null;
  }
  try {
    const mensajes = Array.isArray(mensajesConocidos) ? mensajesConocidos : (await cargarHistorialCompleto(chatId)).mensajes;
    if (id !== medidorPeticion || chatId !== app.currentChatId) return null;
    const { resumen, activos } = contextoActivoHistorial(mensajes), respuestas = activos.filter((m) => m.rol === "assistant").length;
    const tokensResumen = estimarTokens(resumen?.contenido || ""), tokensActivos = contarTokensHistorial(activos);
    pintarMedidorContexto(tokensResumen + tokensActivos, { resumen: tokensResumen, mensajes: activos.length, porRespuesta: respuestas >= 3 ? Math.max(60, tokensActivos / respuestas) : 350 });
    return mensajes;
  } catch (err) {
    console.warn("⚠️ Medidor de contexto:", err);
    return null;
  }
}
export function cerrarPopoverContexto() {
  const pop = document.getElementById("contexto-popover"), btn = document.getElementById("contexto-medidor");
  if (pop) pop.hidden = true;
  if (btn) btn.setAttribute("aria-expanded", "false");
}
export function quitarAvisoResumen() {
  document.getElementById("aviso-resumen")?.remove();
}
export async function avisarResumenPendiente(chatId, mensajesConocidos = null) {
  quitarAvisoResumen();
  const mensajes = await refrescarMedidorContexto(chatId, mensajesConocidos);
  if (!mensajes || chatId !== app.currentChatId || !chatNecesitaResumen(mensajes)) return;
  const main = document.querySelector("#chat-view .chat-main");
  if (!main) return;
  const nombre = escapeHtml(app.currentCharacter?.nombre || "el personaje");
  const aviso = document.createElement("div");
  aviso.className = "aviso-resumen";
  aviso.id = "aviso-resumen";
  aviso.setAttribute("role", "status");
  aviso.innerHTML = `<div class="aviso-resumen-icono" aria-hidden="true">📚</div><div class="aviso-resumen-texto"><strong>Este chat ya es largo</strong><span>Para que ${nombre} no olvide cosas ni se contradiga, conviene resumir la parte antigua antes de seguir. Tus mensajes no se borran.</span></div><div class="aviso-resumen-acciones"><button type="button" class="btn btn-primary btn-small" data-accion="resumir">Resumir y continuar</button><button type="button" class="btn btn-ghost btn-small" data-accion="luego">Luego</button></div>`;
  const zonaInput = main.querySelector(".chat-input-area");
  if (zonaInput) zonaInput.insertBefore(aviso, zonaInput.querySelector(".chat-input-wrapper"));
  else main.appendChild(aviso);
  aviso.querySelector('[data-accion="luego"]').addEventListener("click", () => {
    quitarAvisoResumen();
    showToast("Se resumirá solo al enviar tu próximo mensaje");
  });
  aviso.querySelector('[data-accion="resumir"]').addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = "Resumiendo…";
    try {
      const { mensajes: actuales } = await cargarHistorialCompleto(chatId);
      const r = await procesarHistorialSiEsNecesario(actuales);
      if (r.necesitaActualizacion) await actualizarHistorialChat(chatId, r.historialGuardar || r.historialProcesado);
      quitarAvisoResumen();
      showToast("✅ Chat resumido: ya puedes seguir con el rol");
      if (chatId === app.currentChatId) await seleccionarChat(chatId);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Resumir y continuar";
      showToast(`❌ ${err.message}`, "error");
    }
  });
}
export async function procesarHistorialSiEsNecesario(historial, { forzar = false, origen = null } = {}) {
  const chatId = origen ? origen.chatId : app.currentChatId;
  const { resumen: resumenActual, activos, todos } = contextoActivoHistorial(historial);
  const paraGemini = [...resumenActual ? [resumenActual] : [], ...activos];
  if (!forzar && !chatNecesitaResumen(historial)) return { historialProcesado: paraGemini, necesitaActualizacion: false };
  const modal = document.getElementById("summary-modal");
  const content = document.getElementById("summary-content");
  function setSummaryUI(estado, mensaje, mostrarReintentar = false) {
    if (estado === "loading") {
      content.innerHTML = htmlCargaHerramienta({ tema: "resumen", titulo: "Guardando la memoria del chat…", sub: "Tu chat ya es largo: resumo lo más antiguo para que el personaje no lo olvide. Tus mensajes no se borran.", pasos: ["Leyendo los mensajes más antiguos", "Guardando lo importante en la memoria", "Dejando el chat listo para seguir"] });
      iniciarCargaHerramienta(content, 5e3);
    } else if (estado === "error") {
      content.innerHTML = `
        <div class="recap-confirm" style="padding:2rem 1.5rem;">
          <div class="recap-icon-wrapper" style="background:linear-gradient(135deg,rgba(239,68,68,.2),rgba(239,68,68,.1));margin-bottom:1rem;">
            <svg viewBox="0 0 24 24" style="stroke:#fca5a5;width:42px;height:42px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          </div>
          <div class="recap-title" style="background:linear-gradient(135deg,#ef4444,#f59e0b);-webkit-background-clip:text;background-clip:text;font-size:1.3rem;">Error al resumir</div>
          <div class="recap-subtitle" style="color:#fca5a5;font-size:.9rem;">${escapeHtml(mensaje)}</div>
          ${mostrarReintentar ? `<button type="button" class="btn btn-primary" id="btn-retry-summary" style="margin-top:1.5rem;width:100%;">🔄 Reintentar</button>` : ""}
        </div>
      `;
    }
  }
  modal.classList.add("visible");
  setSummaryUI("loading");
  const ejecutarResumen = async () => {
    try {
      let tokensAcumulados = 0, indiceCorte = 0;
      for (let i = activos.length - 1; i >= 0; i--) {
        tokensAcumulados += estimarTokens(activos[i].contenido || "");
        if (tokensAcumulados >= RESUMEN_RESERVA_TOKENS) {
          indiceCorte = i;
          break;
        }
      }
      const mensajesRecientes = activos.slice(indiceCorte);
      const mensajesAntiguos = activos.slice(0, indiceCorte);
      const resumenPrevio = resumenActual?.contenido || "";
      if (mensajesAntiguos.length === 0) {
        modal.classList.remove("visible");
        return { historialProcesado: paraGemini, necesitaActualizacion: false };
      }
      const nuevoResumen = await conOrigen(origen, () => resumirHistorialConGemini({ mensajes: mensajesAntiguos, resumenPrevio, chatId }));
      const ultimo = mensajesAntiguos[mensajesAntiguos.length - 1];
      const hasta = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(ultimo?.id || "")) ? String(ultimo.id) : null;
      const mensajeResumen = {
        id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
        rol: "summary",
        contenido: nuevoResumen,
        hasta,
        summary_version: (Number(resumenActual?.summary_version) || 0) + 1
      };
      const historialProcesado = [mensajeResumen, ...mensajesRecientes];
      const historialGuardar = hasta ? [mensajeResumen, ...todos] : historialProcesado;
      modal.classList.remove("visible");
      quitarAvisoResumen();
      return { historialProcesado, historialGuardar, necesitaActualizacion: true };
    } catch (err) {
      const errorMsg = esErrorRateLimit(err) ? "Límite de peticiones excedido. Espera unos segundos y reintenta." : err.message;
      setSummaryUI("error", errorMsg, true);
      return new Promise((resolve, reject) => {
        const btn = document.getElementById("btn-retry-summary");
        if (btn) {
          btn.addEventListener("click", async () => {
            setSummaryUI("loading");
            try {
              const resultado = await ejecutarResumen();
              resolve(resultado);
            } catch (e) {
              reject(e);
            }
          }, { once: true });
        } else {
          reject(new Error("No se pudo reintentar"));
        }
      });
    }
  };
  try {
    const resultado = await ejecutarResumen();
    return resultado;
  } catch (err) {
    modal.classList.remove("visible");
    throw new Error("No se pudo completar el resumen: " + err.message);
  }
}
export function cargarInfoUsuarioLocal() {
  try {
    const cached = localStorage.getItem("sair_cached_user_info");
    if (cached) {
      const data = JSON.parse(cached);
      if (!app.currentUser || data.userId !== app.currentUser.id) return false;
      app.userRole = data.role || "user";
      app.userUsername = data.username || null;
      app.userDescription = data.description || "";
      app.userAvatarUrl = sanitizeImageUrl(data.avatarUrl || "");
      app.userBackgroundUrl = sanitizeImageUrl(data.backgroundUrl || "");
      app.userAvatarPos = { x: posImagen(data.avatarPosX), y: posImagen(data.avatarPosY) };
      app.userBackgroundPos = { x: posImagen(data.backgroundPosX), y: posImagen(data.backgroundPosY) };
      app.userRoleName = data.roleName || null;
      return true;
    }
  } catch (e) {
    console.warn("⚠️ Error leyendo info de usuario cacheada:", e);
  }
  return false;
}
export function guardarInfoUsuarioLocal() {
  try {
    localStorage.setItem("sair_cached_user_info", JSON.stringify({
      userId: app.currentUser?.id || null,
      role: app.userRole,
      username: app.userUsername,
      description: app.userDescription || "",
      avatarUrl: app.userAvatarUrl || null,
      backgroundUrl: app.userBackgroundUrl || null,
      avatarPosX: app.userAvatarPos.x,
      avatarPosY: app.userAvatarPos.y,
      backgroundPosX: app.userBackgroundPos.x,
      backgroundPosY: app.userBackgroundPos.y,
      roleName: app.userRoleName
    }));
  } catch (e) {
    console.warn("⚠️ Error guardando info de usuario cacheada:", e);
  }
}
export async function cargarPerfilYRol() {
  if (!app.currentUser) {
    app.userRole = null;
    app.userUsername = null;
    return;
  }
  try {
    const [rolResult, perfilResultInicial] = await Promise.all([
      app.sbClient.from("roles").select("rol").eq("user_id", app.currentUser.id).single(),
      app.sbClient.rpc("obtener_mi_perfil")
    ]);
    let perfilResult = perfilResultInicial;
    if (Array.isArray(perfilResult.data)) perfilResult = { ...perfilResult, data: perfilResult.data[0] || null };
    app.userRole = rolResult.data?.rol || "user";
    app.userUsername = perfilResult.data?.username || null;
    app.userDescription = perfilResult.data?.descripcion || "";
    app.userAvatarUrl = sanitizeImageUrl(perfilResult.data?.avatar_url || "");
    app.userBackgroundUrl = sanitizeImageUrl(perfilResult.data?.fondo_url || "");
    app.userAvatarPos = { x: posImagen(perfilResult.data?.avatar_pos_x), y: posImagen(perfilResult.data?.avatar_pos_y) };
    app.userBackgroundPos = { x: posImagen(perfilResult.data?.fondo_pos_x), y: posImagen(perfilResult.data?.fondo_pos_y) };
    console.log("👤 Perfil:", app.userUsername, "| Rol:", app.userRole);
    guardarInfoUsuarioLocal();
  } catch (err) {
    console.error("Error cargando perfil:", err);
    app.userRole = "user";
    app.userUsername = app.currentUser.email?.split("@")[0] || "usuario";
  }
  actualizarUIPerfil();
}
export async function cargarNombreRol() {
  if (!app.currentUser) {
    app.userRoleName = null;
    return;
  }
  try {
    const { data, error } = await app.sbClient.from("roles_usuario").select("nombre_rol").eq("user_id", app.currentUser.id).single();
    if (error && error.code === "PGRST116") {
      app.userRoleName = null;
      return;
    }
    if (error) throw new Error(error.message);
    app.userRoleName = data?.nombre_rol || null;
    console.log("🎭 Nombre de rol:", app.userRoleName);
    guardarInfoUsuarioLocal();
  } catch (err) {
    console.error("Error cargando nombre de rol:", err);
    app.userRoleName = null;
  }
}
export async function guardarNombreRol(nombre) {
  if (!app.currentUser) throw new Error("No hay sesión");
  const regex = /^[a-zA-Z0-9_]{3,30}$/;
  if (!regex.test(nombre)) throw new Error("Nombre de rol inválido. Usa 3-30 caracteres: letras, números o _");
  try {
    const { data, error } = await app.sbClient.from("roles_usuario").upsert({ user_id: app.currentUser.id, nombre_rol: nombre }, { onConflict: "user_id" }).select().single();
    if (error) throw new Error(error.message);
    app.userRoleName = nombre;
    aplicarAvataresMensajes();
    return data;
  } catch (err) {
    console.error("Error guardando nombre de rol:", err);
    throw err;
  }
}
function textoParaCss(t) {
  return `"${String(t || "").replace(/[\\"]/g, "\\$&").replace(/[\r\n]+/g, " ").slice(0, 60)}"`;
}
function urlParaCss(u) {
  const s = sanitizeImageUrl(u);
  if (!s) return "none";
  let abs = s;
  try {
    abs = new URL(s, document.baseURI).href;
  } catch {
  }
  return `url("${abs.replace(/["\\\r\n]/g, "")}")`;
}
export function aplicarAvataresMensajes() {
  const v = document.getElementById("chat-view");
  if (!v) return;
  const nombreTu = String(app.userRoleName || app.userUsername || "Tú").trim() || "Tú";
  const fotoTu = sanitizeImageUrl(app.userAvatarUrl);
  v.style.setProperty("--nombre-tu", textoParaCss(nombreTu));
  v.style.setProperty("--avatar-tu", urlParaCss(fotoTu));
  v.style.setProperty("--inicial-tu", textoParaCss(fotoTu ? "" : nombreTu.charAt(0).toUpperCase()));
  v.style.setProperty("--avatar-tu-pos", `${posImagen(app.userAvatarPos?.x)}% ${posImagen(app.userAvatarPos?.y)}%`);
  if (app.currentCharacter && !app.currentCharacter.esGrupo) {
    const nombre = String(app.currentCharacter.nombre || "").trim();
    const foto = sanitizeImageUrl(app.currentCharacter.avatar_url);
    v.style.setProperty("--nombre-pj", textoParaCss(nombre));
    v.style.setProperty("--avatar-pj", urlParaCss(foto));
    v.style.setProperty("--inicial-pj", textoParaCss(foto ? "" : nombre.charAt(0).toUpperCase()));
  } else {
    for (const p of ["--nombre-pj", "--avatar-pj", "--inicial-pj"]) v.style.removeProperty(p);
  }
}
export function reemplazarUserEnTexto(texto) {
  if (!app.userRoleName) return texto;
  return texto.replace(/\{\{user\}\}/gi, app.userRoleName);
}
export async function verificarYMostrarModalRol() {
  if (!app.userRoleName) {
    if (typeof prepararModalRol === "function") prepararModalRol();
    openModal("role-modal");
    showToast("🎭 Configura tu nombre de rol para continuar", "success");
  }
}
export function pintarLuz(id, img) {
  const lienzo = document.getElementById(id), x = lienzo.getContext("2d");
  if (img) {
    x.imageSmoothingQuality = "high";
    x.drawImage(img, 0, 0, 6, 4);
  } else {
    const g = x.createLinearGradient(0, 0, 6, 4);
    ["#ff4d8f", "#a855f7", "#4d79ff"].forEach((c, i) => g.addColorStop(i / 2, c));
    x.fillStyle = g;
    x.fillRect(0, 0, 6, 4);
  }
  if (animacionesCompletas()) lienzo.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 500, easing: "ease-out" });
}
function pintarPerfilMenu(nombre, avatar, fondo) {
  const foto = document.getElementById("mp-foto"), portada = document.getElementById("mp-portada");
  if (!foto || !portada) return;
  document.getElementById("mp-nombre").textContent = nombre;
  const imagen = (caja, url, pos, respaldo) => {
    const img = caja.querySelector("img");
    if (!url) caja.textContent = respaldo;
    else if (img?.getAttribute("src") !== url) caja.innerHTML = `<img src="${url.replace(/"/g, "&quot;")}" alt="">`;
    const puesta = caja.querySelector("img");
    if (puesta) puesta.style.objectPosition = `${pos.x}% ${pos.y}%`;
  };
  imagen(foto, avatar, app.userAvatarPos, nombre.charAt(0).toUpperCase());
  const antes = portada.querySelector("img");
  imagen(portada, fondo, app.userBackgroundPos, "");
  const puesta = portada.querySelector("img");
  if (!puesta) pintarLuz("mp-luz");
  else if (puesta !== antes) {
    puesta.addEventListener("load", () => pintarLuz("mp-luz", puesta), { once: true });
    puesta.addEventListener("error", () => {
      puesta.remove();
      pintarLuz("mp-luz");
    }, { once: true });
  }
}
export function posImagen(v) {
  return v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? 50 : Number(v);
}
export function actualizarUIPerfil() {
  const displayName = app.userUsername || app.currentUser?.email?.split("@")[0] || "Usuario", initial = displayName.charAt(0).toUpperCase(), safeAvatar = sanitizeImageUrl(app.userAvatarUrl), safeBackground = sanitizeImageUrl(app.userBackgroundUrl);
  const badgeAvatar = document.getElementById("user-badge-avatar");
  aplicarAvataresMensajes();
  if (badgeAvatar) badgeAvatar.innerHTML = safeAvatar ? `<img src="${safeAvatar.replace(/"/g, "&quot;")}" alt="">` : initial;
  if (badgeAvatar?.firstElementChild) badgeAvatar.firstElementChild.style.objectPosition = `${app.userAvatarPos.x}% ${app.userAvatarPos.y}%`;
  pintarPerfilMenu(displayName, safeAvatar, safeBackground);
  document.querySelectorAll("#user-badge-avatar img,#mp-foto img").forEach((img) => img.addEventListener("error", () => {
    if (img.parentElement) img.parentElement.textContent = initial;
  }, { once: true }));
}
export function playErrorSound() {
  try {
    document.getElementById("error-sound").play().catch(() => {
    });
  } catch (e) {
  }
}
export function shakeElement(el) {
  if (!el) return;
  el.classList.remove("shake");
  void el.offsetWidth;
  el.classList.add("shake");
  setTimeout(() => el.classList.remove("shake"), 500);
}
export function isOwner() {
  return app.userRole === "owner";
}
export async function obtenerUsernamesBatch(userIds) {
  if (!userIds || userIds.length === 0) return {};
  const map = {}, idsSinCaché = userIds.filter((id) => !CACHE.usernames[id]);
  if (idsSinCaché.length === 0) {
    userIds.forEach((id) => {
      map[id] = CACHE.usernames[id];
    });
    return map;
  }
  try {
    const { data, error } = await app.sbClient.rpc("obtener_usernames", { p_user_ids: idsSinCaché });
    if (data && !error) {
      data.forEach((p) => {
        CACHE.usernames[p.user_id] = p.username;
        map[p.user_id] = p.username;
      });
    }
  } catch (err) {
    console.error("Error obteniendo usernames batch:", err);
  }
  userIds.forEach((id) => {
    if (!map[id]) map[id] = CACHE.usernames[id] || id.substring(0, 8) + "...";
  });
  return map;
}
function applyTheme(theme) {
  document.documentElement.classList.add("no-transitions");
  document.body.setAttribute("data-theme", theme);
  localStorage.setItem(CONFIG.LS.THEME, theme);
  document.querySelectorAll(".theme-option").forEach((opt) => {
    opt.setAttribute("aria-pressed", String(opt.dataset.themeValue === theme));
  });
  const x = document.body.offsetHeight;
  requestAnimationFrame(() => {
    document.documentElement.classList.remove("no-transitions");
  });
}
function aplicarModoVisual(mode) {
  const valid = ["auto", "light", "full"].includes(mode) ? mode : "auto";
  const light = valid === "light" || valid === "auto" && window.matchMedia && window.matchMedia("(max-width: 700px)").matches;
  document.body.classList.toggle("performance-light", light);
  document.documentElement.dataset.displayMode = valid;
  localStorage.setItem(CONFIG.LS.DISPLAY_MODE, valid);
  document.querySelectorAll(".display-mode-option").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.displayMode === valid));
  });
  const nota = document.getElementById("aj-efectos-nota");
  if (nota) nota.textContent = { auto: "Menos efectos en el celular y todos en PC.", light: "Sin animaciones, para equipos lentos o ahorrar batería.", full: "Todas las animaciones, también en el celular." }[valid];
}
export function cambiarTextoBarra(el, texto) {
  const antes = el.textContent, ancho = el.offsetWidth;
  el.textContent = texto;
  if (antes === texto || !ancho || !/^[^…]/.test(antes.trim()) || !animacionesCompletas()) return false;
  const baja = parseInt(texto.replace(/\D/g, ""), 10) < parseInt(antes.replace(/\D/g, ""), 10);
  el.animate([{ width: `${ancho}px` }, { width: `${el.offsetWidth}px` }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
  el.animate([{ opacity: 0, transform: `translateY(${baja ? "-" : ""}9px)` }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
  return true;
}
export function animacionesCompletas() {
  return !document.body.classList.contains("performance-light") && !document.hidden && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
export async function animarSalida(el) {
  if (!el || !animacionesCompletas()) return;
  el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.9)" }], { duration: 220, easing: "ease-in", fill: "forwards" });
  await new Promise((r) => setTimeout(r, 220));
}
export function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el._focoPrevio = document.activeElement;
  el.classList.add("visible");
  const dialogo = el.querySelector(".modal");
  if (dialogo) setTimeout(() => {
    try {
      dialogo.focus({ preventScroll: true });
    } catch {
    }
  }, 40);
}
const SAIR_DIALOGO_ICONOS = {
  pregunta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.5"/><path d="M12 17.5h.01"/></svg>',
  peligro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
  enlace: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>'
};
const sairDialogo = { resolver: null, focoPrevio: null };
function cerrarDialogoSAIR(valor) {
  const el = document.getElementById("sair-dialogo");
  if (!el || !sairDialogo.resolver) return;
  const resolver = sairDialogo.resolver;
  sairDialogo.resolver = null;
  el.classList.remove("visible");
  const previo = sairDialogo.focoPrevio;
  sairDialogo.focoPrevio = null;
  if (previo && typeof previo.focus === "function") {
    try {
      previo.focus({ preventScroll: true });
    } catch {
    }
  }
  resolver(valor);
}
export function dialogoSAIR({ titulo = "¿Seguro?", texto = "", aceptar = "Aceptar", cancelar = "Cancelar", peligro = false, campo = null, tipoCampo = "text", placeholder = "" } = {}) {
  const el = document.getElementById("sair-dialogo");
  if (!el) return Promise.resolve(campo === null ? window.confirm(texto || titulo) : true);
  if (sairDialogo.resolver) cerrarDialogoSAIR(false);
  const caja = el.querySelector(".sair-dialogo");
  caja.classList.toggle("peligro", !!peligro);
  document.getElementById("sair-dialogo-ico").innerHTML = SAIR_DIALOGO_ICONOS[campo !== null ? "enlace" : peligro ? "peligro" : "pregunta"];
  document.getElementById("sair-dialogo-titulo").textContent = titulo;
  const p = document.getElementById("sair-dialogo-texto");
  p.textContent = texto;
  p.hidden = !texto;
  const input = document.getElementById("sair-dialogo-campo");
  input.hidden = campo === null;
  input.type = tipoCampo === "password" ? "password" : "text";
  input.placeholder = placeholder;
  input.autocomplete = tipoCampo === "password" ? "current-password" : "off";
  input.value = campo === null ? "" : String(campo);
  const btnSi = document.getElementById("sair-dialogo-aceptar");
  const btnNo = document.getElementById("sair-dialogo-cancelar");
  btnSi.textContent = aceptar;
  btnSi.className = `btn ${peligro ? "btn-danger" : "btn-primary"}`;
  btnNo.textContent = cancelar;
  sairDialogo.focoPrevio = document.activeElement;
  el.classList.add("visible");
  setTimeout(() => {
    try {
      if (campo !== null) {
        input.focus();
        input.select();
      } else (peligro ? btnNo : btnSi).focus({ preventScroll: true });
    } catch {
    }
  }, 40);
  return new Promise((resolve) => {
    sairDialogo.resolver = resolve;
  });
}
export function confirmarSAIR(titulo, texto = "", opciones = {}) {
  return dialogoSAIR({ ...opciones, titulo, texto });
}
export async function mostrarEnlaceSAIR(url) {
  const copiar = await dialogoSAIR({ titulo: "Copia este enlace", texto: "No pudimos copiarlo solo. Cópialo desde aquí:", campo: url, aceptar: "Copiar", cancelar: "Cerrar" });
  if (!copiar) return;
  try {
    await navigator.clipboard.writeText(url);
    showToast("🔗 Enlace copiado");
  } catch {
    const input = document.getElementById("sair-dialogo-campo");
    try {
      input.hidden = false;
      input.value = url;
      input.select();
      document.execCommand("copy");
      showToast("🔗 Enlace copiado");
    } catch {
      showToast("Selecciona el enlace y cópialo a mano", "error");
    } finally {
      input.hidden = true;
    }
  }
}
export function closeModal(id) {
  if (id === "politicas-modal") {
    const modal = document.getElementById("politicas-modal");
    if (modal && modal._preventClose) return;
  }
  if (id === "historia-modal" && notasRolSinGuardar()) {
    confirmarCerrarNotasRol();
    return;
  }
  if (id === "grupo-modal" && grupoSinGuardar()) {
    confirmarCerrarGrupo();
    return;
  }
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("visible");
  const previo = el._focoPrevio;
  el._focoPrevio = null;
  if (previo && typeof previo.focus === "function") {
    try {
      previo.focus({ preventScroll: true });
    } catch {
    }
  }
}
const fondosAj = {
  vista: "menu",
  propios: {},
  menu: { archivo: "dash-bg-file", leer: () => leerFondoGuardado(DASH_BG_KEY), guardar: guardarFondoMenu },
  chat: { archivo: "chat-bg-file", leer: () => leerFondoGuardado(BG_STORAGE_KEY), guardar: guardarFondoChat }
};
function leerFondoGuardado(clave) {
  try {
    return sanitizeImageUrl(localStorage.getItem(clave)) || null;
  } catch {
    return null;
  }
}
function pintarFraseRol() {
  const quien = usaCR() ? CR_MODELOS[modeloCR()] : getGeminiKey() ? "Gemini" : "", nombre = app.userRoleName ? `En tus historias eres <b>${escapeHtml(app.userRoleName)}</b>` : "Aún no tienes nombre de rol";
  document.getElementById("as-rol-frase").innerHTML = quien ? `${nombre} y responde <b>${quien}</b>.` : `${nombre}. Falta elegir quién responde.`;
}
function pintarEscenaAjustes() {
  const ui = document.getElementById("as-ui");
  if (fondosAj.vista === "chat") {
    ui.innerHTML = '<div class="as-bur" style="--i:0"><i>Levanta la vista y sonríe.</i> Llegaste tarde.</div><div class="as-bur tu" style="--i:1">Había tráfico, lo juro.</div><div class="as-bur" style="--i:2"><i>Cierra el libro despacio.</i> Siempre hay tráfico.</div><div class="as-caja">Escribe un mensaje…</div>';
    return;
  }
  const pjs = (CACHE.personajes || []).map((p) => ({ foto: sanitizeImageUrl(p?.avatar_url), nombre: p?.nombre || "" })).filter((p) => p.foto).slice(0, 4);
  for (const f of ["gothic-bat-girl", "purple-anime", "bel", "yoru-red-pfp"]) if (pjs.length < 4) pjs.push({ foto: `biblioteca/fotos/${f}.webp`, nombre: "" });
  ui.innerHTML = `<strong>Personajes</strong><div class="as-pjs">${pjs.map((p, i) => `<span style="--i:${i}"><img src="${escapeHtml(p.foto)}" alt="">${p.nombre ? `<b>${escapeHtml(p.nombre)}</b>` : ""}</span>`).join("")}</div>`;
}
function pintarFondoAjustes() {
  const img = document.getElementById("as-fondo"), bg = fondosAj[fondosAj.vista].leer(), antes = img.getAttribute("src");
  document.getElementById("btn-bg-preview").hidden = fondosAj.vista !== "chat" || !bg;
  if (bg !== antes || !bg) {
    if (antes && animacionesCompletas()) {
      const copia = img.cloneNode();
      copia.removeAttribute("id");
      img.after(copia);
      copia.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: "ease-out", fill: "forwards" }).finished.catch(() => {
      }).then(() => copia.remove());
    }
    img.hidden = !bg;
    if (bg) img.src = bg;
    else {
      img.removeAttribute("src");
      pintarLuz("as-luz");
    }
  }
  const tira = document.getElementById("as-tira"), actual = !bg ? "" : bg === fondosAj.propios[fondosAj.vista] ? "propio" : bg;
  if (![...tira.querySelectorAll("[data-fondo-url]")].some((b) => b.dataset.fondoUrl === actual)) return pintarTiraFondos();
  tira.querySelectorAll("[data-fondo-url]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.fondoUrl === actual)));
}
function pintarTiraFondos() {
  const vista = fondosAj.vista, bg = fondosAj[vista].leer(), rutas = [...rutasBiblioteca("banners"), ...isOwner() ? rutasBiblioteca("owner", "banner-") : []];
  if (bg && !rutas.includes(bg)) fondosAj.propios[vista] = bg;
  const propio = fondosAj.propios[vista], primero = bg || propio;
  const opcion = (u, i) => {
    const suyo = u === propio;
    return `<button type="button" class="as-op" style="--i:${Math.min(i, 8)}" data-fondo-url="${suyo ? "propio" : escapeHtml(u)}" aria-pressed="${u === bg}" aria-label="${suyo ? "Tu imagen" : `Fondo ${rutas.indexOf(u) + 1} de la biblioteca`}"><img src="${escapeHtml(u)}" alt="" decoding="async"></button>`;
  };
  const lista = [...new Set([primero, propio, ...rutas].filter(Boolean))].map(opcion);
  lista.splice(primero ? 1 : 0, 0, '<button type="button" class="as-op borde" data-fondo-subir><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>Subir</button>', `<button type="button" class="as-op borde" data-fondo-url="" aria-pressed="${!bg}">Sin fondo</button>`);
  const tira = document.getElementById("as-tira");
  tira.innerHTML = lista.join("");
  tira.scrollLeft = 0;
}
function moverRayaAjustes() {
  const b = document.querySelector(`#as-tab [data-fondo-de="${fondosAj.vista}"]`), raya = document.getElementById("as-raya");
  raya.style.width = `${b.offsetWidth}px`;
  raya.style.transform = `translateX(${b.offsetLeft}px)`;
}
function verFondoAjustes(vista) {
  fondosAj.vista = vista;
  document.querySelectorAll("#as-tab [data-fondo-de]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.fondoDe === vista)));
  moverRayaAjustes();
  pintarEscenaAjustes();
  pintarTiraFondos();
  pintarFondoAjustes();
}
export function abrirAjustes() {
  pintarFraseRol();
  openModal("settings-modal");
  verFondoAjustes("menu");
  document.querySelectorAll("#settings-modal :is(.as-cuerpo,.as-izq,.as-der)").forEach((c) => {
    c.scrollTop = 0;
  });
}
const BG_STORAGE_KEY = "sair1_chat_bg";
export function actualizarIndicadoresChat() {
  const sub = document.getElementById("chat-char-sub");
  if (!sub || !app.currentCharacter) return;
  const intensidad = obtenerIntensidadPersonaje(app.currentCharacter);
  const primero = app.currentCharacter.esGrupo ? `<span class="lat-dato">${miembrosGrupo().length} personajes</span>` : `<span class="lat-dato intensidad-${intensidad}" title="Intensidad"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2s6 5 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 1-5 1-8z"/></svg>${{ suave: "Suave", mediana: "Mediana", maxima: "Máxima" }[intensidad]}</span>`;
  sub.innerHTML = `${primero}<span class="lat-dato motor" title="Modelo de IA"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 3 14h9l-1 8 10-12h-9z"/></svg>${escapeHtml(etiquetaMotorChat())}</span>`;
}
const modelSelector = document.getElementById("gemini-model");
const summaryModelSelector = document.getElementById("gemini-summary-model");
export function updateApiKeyUI() {
  const key = getGeminiKey();
  if (modelSelector) modelSelector.value = getGeminiModel();
  if (summaryModelSelector) summaryModelSelector.value = getSummaryModel();
  document.getElementById("gemini-api-key").value = key || "";
  document.getElementById("api-key-guardada").hidden = !key;
  const tutorial = document.getElementById("api-tutorial");
  if (tutorial) tutorial.open = !key;
  const mayor = document.getElementById("rol-mayor-18");
  if (mayor) mayor.checked = esMayorDe18();
}
export function esMayorDe18() {
  return app.currentUser?.user_metadata?.mayor_18 === true;
}
export function aplicarFondoChat() {
  const raw = localStorage.getItem(BG_STORAGE_KEY), bg = sanitizeImageUrl(raw), chatMain = document.querySelector(".chat-main"), bgImg = document.getElementById("chat-bg-img");
  if (bg && chatMain) {
    chatMain.classList.add("has-background");
    if (bgImg) {
      bgImg.src = bg;
      bgImg.alt = "Fondo del chat";
    }
  } else {
    if (chatMain) chatMain.classList.remove("has-background");
    if (bgImg) {
      bgImg.removeAttribute("src");
      bgImg.alt = "";
    }
  }
  if (document.getElementById("settings-modal").classList.contains("visible")) pintarFondoAjustes();
}
const observer = new MutationObserver(() => {
  if (document.getElementById("chat-view").classList.contains("visible")) aplicarFondoChat();
});
function guardarFondo(clave, valor, aplicar, aviso) {
  try {
    if (valor) localStorage.setItem(clave, valor);
    else localStorage.removeItem(clave);
  } catch {
    showToast(ERROR_FONDO_LLENO, "error");
    return;
  }
  aplicar();
  if (aviso) showToast(aviso);
}
function guardarFondoChat(valor, aviso) {
  guardarFondo(BG_STORAGE_KEY, valor, aplicarFondoChat, aviso);
}
function comprimirFondo(file, maxDim = 1280) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) return reject(new Error("❌ Solo se permiten imágenes"));
    if (file.size > 5 * 1024 * 1024) return reject(new Error("❌ Imagen muy grande (máx 5MB)"));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("❌ Imagen inválida"));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error("❌ Imagen inválida"));
      img.onload = () => {
        const ratio = Math.min(1, maxDim / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * ratio)), h = Math.max(1, Math.round(img.height * ratio)), canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#0c0c12";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
        if (new Blob([dataUrl]).size > 2 * 1024 * 1024) return reject(new Error("❌ La imagen sigue pesando más de 2MB tras comprimir. Prueba con otra."));
        resolve(dataUrl);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}
const ERROR_FONDO_LLENO = "❌ No se pudo guardar: almacenamiento local lleno. Elimina el fondo actual o usa una imagen más pequeña.";
const DASH_BG_KEY = "sair1_dash_bg";
function aplicarFondoMenu() {
  const dash = document.getElementById("dashboard"), img = document.getElementById("dash-fondo-img");
  if (!dash || !img) return;
  let bg = null;
  try {
    bg = sanitizeImageUrl(localStorage.getItem(DASH_BG_KEY));
  } catch {
  }
  dash.classList.toggle("con-fondo", !!bg);
  if (bg) img.src = bg;
  else img.removeAttribute("src");
  if (document.getElementById("settings-modal").classList.contains("visible")) pintarFondoAjustes();
}
function guardarFondoMenu(valor, aviso) {
  guardarFondo(DASH_BG_KEY, valor, aplicarFondoMenu, aviso);
}
function cerrarVistaFondo() {
  const el = document.getElementById("fondo-vista");
  if (!el) return;
  el.classList.remove("visible");
  document.removeEventListener("keydown", teclaVistaFondo);
  setTimeout(() => el.remove(), 200);
  el._foco?.focus?.({ preventScroll: true });
}
function teclaVistaFondo(e) {
  if (e.key === "Escape") cerrarVistaFondo();
}
function abrirVistaFondo() {
  let bg = null;
  try {
    bg = sanitizeImageUrl(localStorage.getItem(BG_STORAGE_KEY));
  } catch {
  }
  if (!bg) {
    showToast("Todavía no tienes fondo del chat. Toca «Subir» para poner uno");
    return;
  }
  document.getElementById("fondo-vista")?.remove();
  const el = document.createElement("div");
  el.id = "fondo-vista";
  el.className = "fondo-vista";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", "Tu fondo del chat");
  el.innerHTML = `<div class="fondo-vista-caja"><div class="fondo-vista-marco"><img alt="Tu fondo del chat"><div class="fondo-vista-burbujas" aria-hidden="true"><span class="fondo-vista-burbuja ia"><em>Te mira y sonríe.</em> Así se ve tu chat.</span><span class="fondo-vista-burbuja tu">¡Me gusta!</span></div></div><div class="fondo-vista-acciones"><button type="button" class="btn btn-ghost btn-small" data-fondo="cambiar">Cambiar imagen</button><button type="button" class="btn btn-primary btn-small" data-fondo="cerrar">Cerrar</button></div></div>`;
  el.querySelector("img").src = bg;
  el._foco = document.activeElement;
  el.addEventListener("click", (e) => {
    const accion = e.target.closest("[data-fondo]")?.dataset.fondo;
    if (accion === "cambiar") {
      cerrarVistaFondo();
      document.getElementById("chat-bg-file").click();
    } else if (accion === "cerrar" || e.target === el) cerrarVistaFondo();
  });
  document.body.appendChild(el);
  document.addEventListener("keydown", teclaVistaFondo);
  requestAnimationFrame(() => {
    el.classList.add("visible");
    el.querySelector('[data-fondo="cerrar"]').focus({ preventScroll: true });
  });
}
const bgImgEl = document.getElementById("chat-bg-img");
let avatarData = { original: null };
let avatarModificado = false;
const avatarContainer = document.getElementById("avatar-preview-container"), avatarPreview = document.getElementById("avatar-preview");
function mostrarAvatarPersonaje(url) {
  const safe = sanitizeImageUrl(url);
  avatarData.original = safe || null;
  if (safe) avatarPreview.src = safe;
  else avatarPreview.removeAttribute("src");
  avatarContainer.classList.toggle("has-image", !!safe);
  actualizarVistaPersonaje();
}
async function elegirAvatarPersonaje() {
  const ruta = await elegirDeBiblioteca("personaje", avatarData.original);
  if (!ruta) return;
  avatarModificado = true;
  avatarContainer.classList.remove("asienta");
  mostrarAvatarPersonaje(ruta);
  void avatarContainer.offsetWidth;
  avatarContainer.classList.add("asienta");
}
export function procesarAvatar() {
  if (!avatarModificado) return Promise.resolve(void 0);
  return Promise.resolve(esImagenBiblioteca(avatarData.original) ? avatarData.original : null);
}
export function setAvatarForEdit(avatarUrl) {
  mostrarAvatarPersonaje(avatarUrl);
  avatarModificado = false;
}
export function actualizarAvatarEnUI(personaje) {
  if (!personaje) return;
  const safeAvatar = sanitizeImageUrl(personaje.avatar_url);
  if (app.currentCharacter && app.currentCharacter.id === personaje.id) {
    app.currentCharacter = { ...app.currentCharacter, ...personaje };
    const avatarEl = document.getElementById("chat-char-avatar");
    if (avatarEl) {
      if (safeAvatar) avatarEl.innerHTML = `<img src="${safeAvatar.replace(/"/g, "&quot;")}" alt="">`;
      else avatarEl.textContent = personaje.nombre.charAt(0).toUpperCase();
    }
    const mAv = document.getElementById("chat-mobile-avatar");
    if (mAv && avatarEl) mAv.innerHTML = avatarEl.innerHTML;
  }
}
export function construirSystemPrompt({ nombre, personalidad, escenario, ejemplos, themeColor, intensidad }) {
  const LIMITS = { nombre: 60, personalidad: 3e3, escenario: 2e3, ejemplos: 4e3 };
  if (nombre && nombre.length > LIMITS.nombre) throw new Error(`Nombre demasiado largo (máx. ${LIMITS.nombre})`);
  if (personalidad && personalidad.length > LIMITS.personalidad) throw new Error(`Personalidad demasiado larga (máx. ${LIMITS.personalidad})`);
  if (escenario && escenario.length > LIMITS.escenario) throw new Error(`Escenario demasiado largo (máx. ${LIMITS.escenario})`);
  if (ejemplos && ejemplos.length > LIMITS.ejemplos) throw new Error(`Ejemplos demasiado largos (máx. ${LIMITS.ejemplos})`);
  const partes = [];
  partes.push(`[Sistema de Roleplay]`);
  partes.push(`Interpretarás al personaje "${nombre}" de forma inmersiva y consistente.`);
  partes.push(``);
  partes.push(`REGLAS ESTRICTAS DE FORMATO:`);
  partes.push(`- Usa *asteriscos* para acciones, pensamientos, expresiones y entorno.`);
  partes.push(`- Escribe el diálogo normal sin comillas.`);
  partes.push(`- NUNCA rompas el personaje. NUNCA hables como IA.`);
  partes.push(`- Habla como ${nombre}: sus diálogos van en primera persona. Narra las acciones entre asteriscos en la misma persona gramatical que usa el saludo inicial y no la cambies a mitad del chat. Si aparecen otros personajes en la escena, dales voz también.`);
  partes.push(`- Describe acciones y gestos con el detalle justo, sin alargar la respuesta.`);
  partes.push(``);
  if (personalidad?.trim()) {
    partes.push(`[Personalidad de ${nombre}]`);
    partes.push(personalidad.trim());
    partes.push(``);
  }
  if (escenario?.trim()) {
    partes.push(`[Escenario]`);
    partes.push(escenario.trim());
    partes.push(``);
  }
  if (ejemplos?.trim()) {
    partes.push(`[Ejemplos de diálogo - imita este estilo]`);
    partes.push(ejemplos.trim());
    partes.push(``);
  }
  if (themeColor) {
    partes.push(`[ConfiguracionTema]`);
    partes.push(colorHexValido(themeColor));
    partes.push(``);
  }
  if (intensidad) {
    partes.push(`[ConfiguracionIntensidad]`);
    partes.push(intensidad);
    partes.push(``);
  }
  partes.push(`[Final] Mantén siempre el rol de ${nombre}.`);
  return partes.join("\n");
}
export { CONFIG, SAIR_RECUPERACION, CHAT_LIMITE, COLS_MENSAJE_VARIANTES, MAX_VARIANTES, MAX_CONTINUACIONES_AUTO, LIMITE_CARACTERES_AUTO, PREFIJO_BUFFER_CONTINUACION, INSTRUCCION_SEGUIR, INSTRUCCION_CONTINUACION, respuestasIncompletas, AURA_COLORS, CACHE, LOADING, ICONOS, SISTEMA_NEUTRO, RECAP_PROMPT_SISTEMA, RECAP_INSTRUCCION, avatarData, avatarContainer };
export function iniciar() {
if (window.supabase?.createClient) {
  app.sbClient = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: window.localStorage
    }
  });
  console.log("✅ Supabase client creado al inicio");
}
document.addEventListener("visibilitychange", () => {
  if (actualizacionPendiente && document.visibilityState === "visible") {
    actualizacionPendiente = false;
    aplicarActualizacionNueva();
  }
});
registrarServiceWorker();
document.addEventListener("click", (e) => {
  const b = e.target?.closest?.("[data-sair-accion]");
  if (!b) return;
  const accion = b.dataset.sairAccion;
  if (accion === "reintentar-comunidad") cargarComunidad(true);
  else if (accion === "reintentar-anuncios") renderAnuncios();
  else if (accion === "reintentar-personajes") renderCharacters();
  else if (accion === "nuevo-personaje") document.getElementById("btn-nuevo-personaje")?.click();
  else if (accion === "abrir-politicas") abrirPoliticas(b.dataset.politica === "terminos" ? "terminos" : "privacidad");
});
window.sairDiagnostico = function() {
  console.log("🛡️ Diagnóstico de bloqueos de Gemini:", diagnosticoGemini);
  return diagnosticoGemini.slice();
};
document.getElementById("contexto-medidor")?.addEventListener("click", (e) => {
  e.stopPropagation();
  const pop = document.getElementById("contexto-popover");
  const abrir = pop.hidden;
  pop.hidden = !abrir;
  e.currentTarget.setAttribute("aria-expanded", String(abrir));
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || document.getElementById("contexto-popover")?.hidden !== false) return;
  cerrarPopoverContexto();
  document.getElementById("contexto-medidor").focus({ preventScroll: true });
});
document.addEventListener("click", (e) => {
  if (!e.target.closest?.(".contexto-zona")) cerrarPopoverContexto();
});
document.getElementById("contexto-resumir")?.addEventListener("click", async (e) => {
  const chatId = app.currentChatId;
  if (!chatId) return;
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = "Resumiendo…";
  try {
    const { mensajes } = await cargarHistorialCompleto(chatId);
    const r = await procesarHistorialSiEsNecesario(mensajes, { forzar: true });
    if (r.necesitaActualizacion) {
      await actualizarHistorialChat(chatId, r.historialGuardar || r.historialProcesado);
      showToast("✅ Chat resumido");
      if (chatId === app.currentChatId) await seleccionarChat(chatId);
    } else showToast("Aún no hay suficiente historia antigua para resumir");
    cerrarPopoverContexto();
  } catch (err) {
    showToast(`❌ ${err.message}`, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Resumir ahora";
  }
});
applyTheme(localStorage.getItem(CONFIG.LS.THEME) || "dark");
aplicarModoVisual(localStorage.getItem(CONFIG.LS.DISPLAY_MODE) || "auto");
document.querySelectorAll(".display-mode-option").forEach((btn) => btn.addEventListener("click", () => {
  aplicarModoVisual(btn.dataset.displayMode);
  showToast(`Modo ${btn.dataset.displayMode === "auto" ? "automático" : btn.dataset.displayMode === "light" ? "ligero" : "completo"} activado`);
}));
if (window.matchMedia) {
  window.matchMedia("(max-width: 700px)").addEventListener?.("change", () => {
    if ((localStorage.getItem(CONFIG.LS.DISPLAY_MODE) || "auto") === "auto") aplicarModoVisual("auto");
  });
}
document.getElementById("sair-dialogo-aceptar")?.addEventListener("click", () => cerrarDialogoSAIR(true));
document.getElementById("sair-dialogo-cancelar")?.addEventListener("click", () => cerrarDialogoSAIR(false));
document.getElementById("sair-dialogo")?.addEventListener("click", (e) => {
  if (e.target.id === "sair-dialogo") cerrarDialogoSAIR(false);
});
window.addEventListener("keydown", (e) => {
  if (!sairDialogo.resolver) return;
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    cerrarDialogoSAIR(false);
  } else if (e.key === "Tab") {
    const focos = [document.getElementById("sair-dialogo-campo"), document.getElementById("sair-dialogo-cancelar"), document.getElementById("sair-dialogo-aceptar")].filter((b) => b && !b.hidden);
    const i = focos.indexOf(document.activeElement);
    e.preventDefault();
    e.stopPropagation();
    focos[(i + (e.shiftKey ? -1 : 1) + focos.length) % focos.length].focus();
  }
}, true);
document.getElementById("as-fondo").addEventListener("load", (e) => pintarLuz("as-luz", e.target));
document.getElementById("as-tab").addEventListener("click", (e) => {
  const vista = e.target.closest("[data-fondo-de]")?.dataset.fondoDe;
  if (vista && vista !== fondosAj.vista) verFondoAjustes(vista);
});
document.getElementById("as-tira").addEventListener("click", (e) => {
  const b = e.target.closest("button"), cfg = fondosAj[fondosAj.vista];
  if (!b) return;
  if (b.hasAttribute("data-fondo-subir")) document.getElementById(cfg.archivo).click();
  else if (b.getAttribute("aria-pressed") !== "true") cfg.guardar(b.dataset.fondoUrl === "propio" ? fondosAj.propios[fondosAj.vista] : b.dataset.fondoUrl || null);
});
document.getElementById("as-tira").addEventListener("wheel", (e) => {
  const t = e.currentTarget, antes = t.scrollLeft;
  if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
  t.scrollLeft += e.deltaY;
  if (t.scrollLeft !== antes) e.preventDefault();
}, { passive: false });
window.addEventListener("resize", () => {
  if (document.getElementById("settings-modal").classList.contains("visible")) moverRayaAjustes();
});
document.getElementById("settings-btn").addEventListener("click", abrirAjustes);
document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
});
document.querySelectorAll(".modal-overlay").forEach((overlay) => {
  overlay.addEventListener("click", function(e) {
    if (this.id === "politicas-modal" && this._preventClose) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.target === this && this.id !== "summary-modal") {
      closeModal(this.id);
    }
  });
});
document.addEventListener("keydown", function(e) {
  if (e.key === "Tab") {
    const abierto = document.querySelector(".modal-overlay.visible .modal");
    if (abierto) {
      const focos = Array.from(abierto.querySelectorAll('button:not([hidden]):not([disabled]),[href],input:not([type="hidden"]):not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])')).filter((el) => el.offsetParent !== null);
      if (focos.length) {
        const primero = focos[0], ultimo = focos[focos.length - 1];
        if (e.shiftKey && (document.activeElement === primero || document.activeElement === abierto)) {
          e.preventDefault();
          ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault();
          primero.focus();
        }
      }
    }
  }
  if (e.key === "Escape") {
    const politicas = document.getElementById("politicas-modal");
    if (politicas.classList.contains("visible") && politicas._preventClose) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    document.querySelectorAll(".modal-overlay.visible").forEach((m) => {
      if (m.id !== "summary-modal" && m.id !== "politicas-modal") {
        closeModal(m.id);
      }
    });
  }
});
document.querySelectorAll(".theme-option").forEach((opt) => {
  opt.addEventListener("click", () => {
    applyTheme(opt.dataset.themeValue);
    showToast(`Tema ${opt.dataset.themeValue === "dark" ? "oscuro" : "claro"} activado`);
  });
});
document.getElementById("toggle-api-key").addEventListener("click", (e) => {
  const input = document.getElementById("gemini-api-key");
  input.type = input.type === "password" ? "text" : "password";
  e.currentTarget.setAttribute("aria-pressed", String(input.type !== "password"));
});
document.getElementById("clear-api-key").addEventListener("click", async () => {
  if (getGeminiKey() && await confirmarSAIR("¿Eliminar tu API Key?", "Se borran tu API Key y los modelos elegidos de este dispositivo. Podrás volver a ponerla cuando quieras.", { aceptar: "Eliminar", peligro: true })) {
    GEMINI_KEY_STORAGE.removeItem(CONFIG.LS.GEMINI_KEY);
    try {
      window.sessionStorage.removeItem(CONFIG.LS.GEMINI_KEY);
    } catch {
    }
    ;
    localStorage.removeItem(CONFIG.LS.GEMINI_MODEL);
    localStorage.removeItem(CONFIG.LS.GEMINI_SUMMARY_MODEL);
    updateApiKeyUI();
    pintarBotonRol();
    showToast("API Key y modelos eliminados");
  }
});
if (modelSelector) {
  modelSelector.value = getGeminiModel();
  modelSelector.addEventListener("change", () => {
    setGeminiModel(modelSelector.value);
    actualizarIndicadoresChat();
    showToast(`✅ Modelo seleccionado: ${modelSelector.options[modelSelector.selectedIndex].text}`);
  });
}
if (summaryModelSelector) {
  summaryModelSelector.value = getSummaryModel();
  summaryModelSelector.addEventListener("change", () => {
    const safe = setSummaryModel(summaryModelSelector.value);
    showToast(`✅ Modelo de resúmenes: ${etiquetaModelo(safe)}`);
  });
}
document.getElementById("rol-mayor-18")?.addEventListener("change", async (e) => {
  const caja = e.target, valor = caja.checked;
  if (!app.currentUser || !app.sbClient) {
    caja.checked = !valor;
    return;
  }
  if (valor && !await confirmarSAIR("¿Tienes 18 años o más?", "Al confirmarlo, en tus chats privados con tu API Key de Gemini se permitirá contenido para adultos entre personajes adultos. Las Normas de la comunidad se siguen aplicando siempre.", { aceptar: "Sí, tengo 18 o más" })) {
    caja.checked = false;
    return;
  }
  caja.disabled = true;
  try {
    const { data, error } = await app.sbClient.auth.updateUser({ data: { mayor_18: valor } });
    if (error) throw error;
    if (data?.user) app.currentUser = data.user;
    showToast(valor ? "✅ Confirmaste que tienes 18 años o más" : "Contenido para adultos desactivado");
  } catch {
    caja.checked = !valor;
    showToast("No se pudo guardar. Inténtalo de nuevo.", "error");
  } finally {
    caja.disabled = false;
  }
});
observer.observe(document.getElementById("chat-view"), { attributes: true, attributeFilter: ["class"] });
for (const [id, vista, lado, aviso] of [["dash-bg-file", "menu", 1600, "✅ Fondo del menú aplicado"], ["chat-bg-file", "chat", 1280, "✅ Fondo del chat aplicado"]]) {
  document.getElementById(id).addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      fondosAj[vista].guardar(await comprimirFondo(file, lado), aviso);
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}
document.getElementById("dash-fondo-img")?.addEventListener("error", () => {
  let guardado = null;
  try {
    guardado = localStorage.getItem(DASH_BG_KEY);
  } catch {
  }
  if (!guardado) return;
  guardarFondoMenu(null);
  showToast("❌ El fondo del menú no se pudo cargar y fue eliminado", "error");
});
aplicarFondoMenu();
document.getElementById("btn-bg-preview")?.addEventListener("click", abrirVistaFondo);
aplicarFondoChat();
if (bgImgEl) bgImgEl.addEventListener("error", () => {
  if (localStorage.getItem(BG_STORAGE_KEY)) {
    localStorage.removeItem(BG_STORAGE_KEY);
    aplicarFondoChat();
    showToast("❌ El fondo guardado no se pudo cargar y fue eliminado", "error");
  }
});
avatarContainer.addEventListener("click", elegirAvatarPersonaje);
avatarContainer.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  e.preventDefault();
  elegirAvatarPersonaje();
});
document.getElementById("avatar-remove").addEventListener("click", () => {
  avatarModificado = true;
  mostrarAvatarPersonaje(null);
});
(function protegerConsolaSAIR() {
  const host = location.hostname;
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host) || host.endsWith(".localhost")) return;
  try {
    console.log("%c¡Alto!", "color:#ff4d8f;font-size:44px;font-weight:800;");
    console.log("%cEsta consola es solo para desarrolladores. Si alguien te pidió pegar algo aquí para «desbloquear» funciones o «ganar créditos», es una estafa: podría robarte la cuenta.", "font-size:15px;line-height:1.5;");
  } catch {
  }
  const TECLAS = ["KeyI", "KeyJ", "KeyC"];
  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    const bloquear = e.key === "F12" || mod && (e.shiftKey || e.altKey) && TECLAS.includes(e.code) || mod && !e.shiftKey && !e.altKey && e.code === "KeyU";
    if (!bloquear) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
})();
for (const tipo of ["error", "load"]) document.addEventListener(tipo, (e) => {
  if (e.target instanceof HTMLImageElement) e.target.classList.toggle("img-rota", tipo === "error");
}, true);
}
