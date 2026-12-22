import { ESCENAS_PORTADA, showAuth } from "./arranque.js";
import { abrirChatConPersonaje, abrirEditorPersonaje, abrirPerfilBuscado, abrirReporte, cerrarMenusTarjetas, comunidad, crearChatDesdePortada, esErrorTablaInexistente, listarPersonajesComunidad, parsearSystemPrompt, pintarListaChats, renderComunidad, renderMisChats, renderPersonas } from "./comunidad.js";
import { CR_AVISO_SIN_IA, enviarCRStream, renderTiendaCR, usaCR } from "./creditos.js";
import { miembrosGrupo, nombreMiembro, renderGrupos, traducirErrorGrupo } from "./grupos.js";
import { bloqueFijadosParaIA, conOrigen } from "./chat.js";
import { app } from "./estado.js";
import { CACHE, CHAT_LIMITE, COLS_MENSAJE_VARIANTES, ICONOS, LOADING, animarSalida, borrarDatosLocalesChat, cargarPerfilYRol, colorHexValido, componerResumenGuardado, confirmarSAIR, construirSystemPrompt, ejecutarConRefresh, esMayorDe18, escapeHtml, geminiHeaders, geminiUrl, getGeminiKey, getGeminiModel, getSafetySettings, isCacheValid, isOwner, mensajeErrorGemini, mostrarEnlaceSAIR, obtenerUsernamesBatch, procesarAvatar, reemplazarUserEnTexto, sanitizeImageUrl, sanitizeThemeColor, separarMarcaResumen, showToast } from "./nucleo.js";
import { anexarNotasRolAlPrompt, bloqueNotasRolTrasfondo, obtenerNotasRolActual } from "./herramientas.js";
import { mensajeErrorImagen } from "./biblioteca.js";
import { contarPalabrasTurno, instruccionModoAdaptativo, instruccionModoRapido, leerModoChat } from "./modos.js";
import { anexarLorebookAlPrompt, anotarUso, iniciarPeticionUso, normalizarParaBuscar } from "./extras.js";
const COLS_PERSONAJE_BASE = "id,nombre,descripcion_corta,avatar_url,publico,user_id,creado_en";
const COLS_PERSONAJE_EXTRA = "color_aura,tags,likes_count,oculto";
let extrasPersonajeEnNube = true;
const ETIQUETAS_PERSONAJE = { fantasia: "🐉 Fantasía", romance: "💕 Romance", aventura: "🗺️ Aventura", accion: "⚔️ Acción", terror: "👻 Terror", misterio: "🔍 Misterio", scifi: "🚀 Ciencia ficción", comedia: "😂 Comedia", drama: "🎭 Drama", anime: "🌸 Anime", historico: "🏛️ Histórico", cotidiano: "☕ Vida cotidiana" };
const MAX_ETIQUETAS = 5;
export function normalizarEtiquetas(lista) {
  return [...new Set((Array.isArray(lista) ? lista : []).filter((t) => Object.prototype.hasOwnProperty.call(ETIQUETAS_PERSONAJE, t)))].slice(0, MAX_ETIQUETAS);
}
export function esErrorColumnaInexistente(error) {
  const t = `${error?.code || ""} ${error?.message || ""}`;
  return /42703|PGRST204|column .* does not exist|Could not find the '.*' column/i.test(t);
}
export async function consultarConExtras(construir, colsRepliegue = COLS_PERSONAJE_BASE) {
  if (extrasPersonajeEnNube) {
    const r = await construir(`${COLS_PERSONAJE_BASE},${COLS_PERSONAJE_EXTRA}`);
    if (!r.error || !esErrorColumnaInexistente(r.error)) return r;
    extrasPersonajeEnNube = false;
    console.warn("ℹ️ Modo compatible de personajes.");
    actualizarDisponibilidadEtiquetas();
  }
  return construir(colsRepliegue);
}
async function guardarPersonajeConRepliegue(ejecutar, payload) {
  let r = await ejecutar(payload);
  if (r.error && esErrorColumnaInexistente(r.error)) {
    const sinExtras = { ...payload };
    delete sinExtras.color_aura;
    delete sinExtras.tags;
    r = await ejecutar(sinExtras);
    if (r.error && esErrorColumnaInexistente(r.error)) {
      delete sinExtras.intensidad;
      r = await ejecutar(sinExtras);
    }
  }
  if (r.error) throw new Error(mensajeErrorImagen(r.error.message));
  return r.data;
}
export function colorAuraDe(p) {
  if (/^#[0-9a-f]{6}$/i.test(p?.color_aura || "")) return p.color_aura.toLowerCase();
  return sanitizeThemeColor(parsearSystemPrompt(p?.system_prompt).themeColor);
}
export async function crearPersonaje(datos) {
  if (!app.currentUser) throw new Error("No hay sesión");
  if (!datos.nombre?.trim()) throw new Error("El nombre es obligatorio");
  const system_prompt = construirSystemPrompt(datos);
  let avatar_url = await procesarAvatar();
  if (avatar_url === void 0) avatar_url = null;
  const payload = { user_id: app.currentUser.id, nombre: datos.nombre.trim(), descripcion_corta: (datos.descripcion_corta || "").slice(0, 200), system_prompt, avatar_url, publico: !!datos.publico, saludo: datos.saludo || null, intensidad: datos.intensidad || "suave", color_aura: colorHexValido(datos.themeColor), tags: normalizarEtiquetas(datos.tags) };
  return ejecutarConRefresh(() => guardarPersonajeConRepliegue((p) => app.sbClient.from("personajes").insert(p).select().single(), payload));
}
export async function actualizarPersonaje(id, datos) {
  if (!app.currentUser) throw new Error("No hay sesión");
  const system_prompt = construirSystemPrompt(datos);
  const avatar_url = await procesarAvatar();
  const updates = { nombre: datos.nombre.trim(), descripcion_corta: (datos.descripcion_corta || "").slice(0, 200), system_prompt, publico: !!datos.publico, saludo: datos.saludo || null, intensidad: datos.intensidad || "suave", color_aura: colorHexValido(datos.themeColor), tags: normalizarEtiquetas(datos.tags) };
  if (avatar_url !== void 0) updates.avatar_url = avatar_url;
  return ejecutarConRefresh(() => guardarPersonajeConRepliegue((u) => app.sbClient.from("personajes").update(u).eq("id", id).eq("user_id", app.currentUser.id).select().single(), updates));
}
export async function listarPersonajes() {
  if (!app.currentUser) return [];
  return ejecutarConRefresh(async () => {
    const { data, error } = await consultarConExtras((cols) => app.sbClient.from("personajes").select(cols).eq("user_id", app.currentUser.id).order("creado_en", { ascending: false }), `${COLS_PERSONAJE_BASE},system_prompt`);
    if (error) throw new Error(error.message);
    return data || [];
  });
}
export function etiquetasSeleccionadas() {
  return [...document.querySelectorAll('#char-etiquetas .etiqueta-chip[aria-pressed="true"]')].map((b) => b.dataset.tag);
}
export function marcarEtiquetasEditor(lista) {
  const sel = new Set(normalizarEtiquetas(lista));
  document.querySelectorAll("#char-etiquetas .etiqueta-chip").forEach((b) => b.setAttribute("aria-pressed", sel.has(b.dataset.tag) ? "true" : "false"));
}
export function actualizarDisponibilidadEtiquetas() {
  const grupo = document.getElementById("char-etiquetas-grupo");
  if (grupo) grupo.hidden = !extrasPersonajeEnNube;
}
function htmlTarjetaPersonaje(p, esComunidad, entrada = -1) {
  const id = escapeHtml(p.id), nombre = escapeHtml(p.nombre), propio = p.user_id === app.currentUser?.id, img = sanitizeImageUrl(p.avatar_url);
  const foto = img ? `<img src="${img.replace(/"/g, "&quot;")}" alt="" loading="lazy">` : escapeHtml(p.nombre.charAt(0).toUpperCase());
  const estado = esComunidad || !p.publico ? "" : p.oculto ? '<span class="pj-estado revision" title="Recibió varios reportes y no se ve en la Comunidad hasta que el equipo de SAIR lo revise">En revisión</span>' : '<span class="pj-estado">Público</span>';
  const autor = esComunidad ? `<button type="button" class="pj-autor" data-user-id="${escapeHtml(p.user_id)}" disabled>Cargando…</button>` : "";
  const etiquetas = normalizarEtiquetas(p.tags).slice(0, 3).map((t) => {
    const [emoji, ...texto] = ETIQUETAS_PERSONAJE[t].split(" ");
    return `<span><i aria-hidden="true">${emoji}</i><b>${texto.join(" ")}</b></span>`;
  }).join("");
  const dado = misLikes.has(String(p.id));
  const like = esComunidad && likesEnNube && extrasPersonajeEnNube ? `<button type="button" class="pj-like btn-like${dado ? " activo" : ""}" data-id="${id}" aria-pressed="${dado}" title="${dado ? "Quitar me gusta" : "Me gusta"}" aria-label="Me gusta ${nombre}">${ICONOS.corazon}<span class="like-count">${Number(p.likes_count) || 0}</span></button>` : "";
  const opciones = [
    esComunidad ? "" : `<button type="button" class="btn-edit" data-id="${id}">${ICONOS.editar}Editar</button>`,
    p.publico ? `<button type="button" class="btn-share" data-id="${id}" data-nombre="${nombre}">${ICONOS.enlace}Compartir</button>` : "",
    esComunidad && !propio ? `<button type="button" class="btn-report" data-id="${id}">${ICONOS.bandera}Reportar</button>` : "",
    esComunidad ? "" : `<button type="button" class="btn-delete peligro" data-id="${id}">${ICONOS.borrar}Eliminar</button>`
  ].join("");
  return `<article class="pj${entrada >= 0 ? " entra" : ""}" data-id="${id}" style="--c:${colorAuraDe(p)};--i:${Math.min(Math.max(entrada, 0), 14)}"><div class="pj-foto" aria-hidden="true">${foto}</div><div class="pj-txt"><button type="button" class="pj-nom btn-chat" data-id="${id}" aria-label="Chatear con ${nombre}"><span>${nombre}</span></button>${autor}<p class="pj-des${p.descripcion_corta ? "" : " nada"}">${escapeHtml(p.descripcion_corta || "Sin descripción todavía")}</p>${etiquetas ? `<p class="pj-tags">${etiquetas}</p>` : ""}</div>${estado}<div class="pj-pie"><button type="button" class="pj-chat btn-chat" data-id="${id}" tabindex="-1" aria-hidden="true">${ICONOS.chat}Chatear</button>${like}</div><details class="pj-sup"><summary aria-label="Opciones de ${nombre}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg></summary><div class="pj-menu">${opciones}</div></details></article>`;
}
let likesEnNube = true;
let misLikes = /* @__PURE__ */ new Set();
let misLikesCargados = false;
export async function cargarMisLikes() {
  if (misLikesCargados || !likesEnNube || !app.currentUser) return;
  const { data, error } = await app.sbClient.from("personajes_likes").select("personaje_id").eq("user_id", app.currentUser.id).order("creado_en", { ascending: false }).limit(1e3);
  if (error) {
    if (esErrorTablaInexistente(error) || esErrorColumnaInexistente(error)) {
      likesEnNube = false;
      return;
    }
    console.warn("⚠️ No se pudieron cargar tus me gusta:", error.message);
    return;
  }
  misLikes = new Set((data || []).map((r) => String(r.personaje_id)));
  misLikesCargados = true;
}
export async function alternarLike(btn) {
  const id = btn.dataset.id, dado = misLikes.has(id);
  const contador = btn.querySelector(".like-count");
  const pintar = (activo, delta) => {
    btn.classList.toggle("activo", activo);
    btn.classList.toggle("late", activo);
    btn.setAttribute("aria-pressed", String(activo));
    btn.title = activo ? "Quitar me gusta" : "Me gusta";
    const n = Math.max(0, (parseInt(contador.textContent, 10) || 0) + delta);
    contador.textContent = n;
    const p = comunidad.lista.find((x) => String(x.id) === id);
    if (p) p.likes_count = n;
  };
  btn.disabled = true;
  if (dado) {
    misLikes.delete(id);
    pintar(false, -1);
  } else {
    misLikes.add(id);
    pintar(true, 1);
  }
  try {
    const { error } = dado ? await app.sbClient.from("personajes_likes").delete().eq("personaje_id", id).eq("user_id", app.currentUser.id) : await app.sbClient.from("personajes_likes").insert({ personaje_id: id, user_id: app.currentUser.id });
    if (error && error.code !== "23505") throw new Error(error.message);
  } catch (err) {
    if (dado) {
      misLikes.add(id);
      pintar(true, 1);
    } else {
      misLikes.delete(id);
      pintar(false, -1);
    }
    showToast(`❌ ${err.message}`, "error");
  } finally {
    btn.disabled = false;
  }
}
function enlacePersonaje(id) {
  return `${location.origin}${location.pathname}?personaje=${encodeURIComponent(id)}`;
}
export async function compartirPersonaje(id, nombre) {
  const url = enlacePersonaje(id);
  const datos = { title: `${nombre} · SAIR`, text: `Chatea con ${nombre} en SAIR`, url };
  if (navigator.share) {
    try {
      await navigator.share(datos);
      return;
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast("🔗 Enlace copiado. Pégalo donde quieras compartirlo");
  } catch {
    mostrarEnlaceSAIR(url);
  }
}
const PERSONAJE_COMPARTIDO_KEY = "sair1_personaje_compartido", PERSONAJE_COMPARTIDO_DURA = 7 * 864e5;
const RESPUESTA_PORTADA_KEY = "sair1_portada_respuesta";
function respuestaPortadaPendiente(id) {
  try {
    const d = JSON.parse(localStorage.getItem(RESPUESTA_PORTADA_KEY) || "null");
    if (d && d.id === id && typeof d.texto === "string" && d.texto.trim() && Date.now() - d.t < PERSONAJE_COMPARTIDO_DURA) return { texto: d.texto.trim() };
    if (d) localStorage.removeItem(RESPUESTA_PORTADA_KEY);
  } catch {
  }
  return null;
}
export function personajeCompartidoPendiente() {
  try {
    const d = JSON.parse(localStorage.getItem(PERSONAJE_COMPARTIDO_KEY) || "null");
    if (d && /^[0-9a-f-]{36}$/i.test(d.id) && Date.now() - d.t < PERSONAJE_COMPARTIDO_DURA) return d.id;
    if (d) localStorage.removeItem(PERSONAJE_COMPARTIDO_KEY);
  } catch {
  }
  return null;
}
export async function mostrarInvitacionCompartida(datos) {
  const id = personajeCompartidoPendiente(), zona = document.getElementById("auth-invitacion");
  if (!id || !zona || typeof app.sbClient === "undefined") return;
  try {
    const { data, error } = datos?.id === id ? { data: datos } : await app.sbClient.rpc("personaje_compartido", { p_id: id });
    if (error || !data?.nombre) return;
    if (typeof app.currentUser !== "undefined" && app.currentUser) return;
    const nombre = escapeHtml(data.nombre), img = sanitizeImageUrl(data.avatar_url || "");
    const color = /^#[0-9a-f]{3,8}$/i.test(data.theme_color || "") ? data.theme_color : "#ff4d8f";
    const avatar = img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy" decoding="async">` : `<span>${escapeHtml(data.nombre.trim().charAt(0).toUpperCase() || "?")}</span>`;
    zona.style.setProperty("--inv-color", color);
    zona.innerHTML = `<div class="auth-inv-avatar">${avatar}</div><div class="auth-inv-cuerpo"><span class="auth-inv-etiqueta">Te invitaron a rolear con</span><strong class="auth-inv-nombre">${nombre}</strong>${data.descripcion_corta ? `<p class="auth-inv-desc">${escapeHtml(data.descripcion_corta)}</p>` : ""}</div>`;
    zona.hidden = false;
    const btn = document.getElementById("auth-start-btn");
    if (btn && !ESCENAS_PORTADA[id]) btn.textContent = `Chatear con ${data.nombre.length > 22 ? data.nombre.slice(0, 21) + "…" : data.nombre}`;
    zona.dataset.nombre = data.nombre;
    const sub = document.querySelector("#auth-screen .auth-subtitle");
    if (sub) sub.textContent = `Crea tu cuenta gratis o inicia sesión para chatear con ${data.nombre}`;
  } catch {
  }
}
export async function abrirPersonajeCompartidoPendiente() {
  const id = personajeCompartidoPendiente(), respuesta = id ? respuestaPortadaPendiente(id) : null;
  try {
    localStorage.removeItem(PERSONAJE_COMPARTIDO_KEY);
  } catch {
  }
  const zona = document.getElementById("auth-invitacion");
  if (zona) zona.hidden = true;
  if (!app.currentUser) return false;
  try {
    if (!id) return false;
    await abrirChatConPersonaje(id);
    if (respuesta && app.currentCharacter?.id === id && !app.chatsCache.length) await crearChatDesdePortada(id, respuesta.texto);
    return true;
  } catch {
    showToast("Ese personaje ya no existe o dejó de ser público", "error");
    return false;
  } finally {
    try {
      localStorage.removeItem(RESPUESTA_PORTADA_KEY);
    } catch {
    }
  }
}
export async function obtenerPersonaje(id) {
  return ejecutarConRefresh(async () => {
    const { data, error } = await app.sbClient.from("personajes").select("*").or(`publico.eq.true,user_id.eq.${app.currentUser.id}`).eq("id", id).single();
    if (error) throw new Error("Personaje no encontrado");
    return data;
  });
}
async function eliminarPersonaje(id) {
  return ejecutarConRefresh(async () => {
    const { data: chats } = await app.sbClient.from("chats").select("id").eq("user_id", app.currentUser.id).eq("personaje_id", id);
    const { error } = await app.sbClient.from("personajes").delete().eq("id", id).eq("user_id", app.currentUser.id);
    if (error) throw new Error(error.message);
    (chats || []).forEach((c) => borrarDatosLocalesChat(c.id));
    try {
      localStorage.removeItem("sair1_lorebook_" + id);
    } catch {
    }
    return true;
  });
}
export async function listarAnuncios() {
  return ejecutarConRefresh(async () => {
    const { data, error } = await app.sbClient.from("anuncios").select("*").order("creado_en", { ascending: false }).limit(50);
    if (error) throw new Error(error.message);
    return data || [];
  });
}
export async function crearAnuncio(titulo, contenido) {
  if (!isOwner()) throw new Error("Solo el Owner puede publicar anuncios");
  return ejecutarConRefresh(async () => {
    const { data, error } = await app.sbClient.from("anuncios").insert({ user_id: app.currentUser.id, titulo: titulo.trim(), contenido: contenido.trim() }).select().single();
    if (error) throw new Error(error.message);
    return data;
  });
}
export async function eliminarAnuncio(id) {
  if (!isOwner()) throw new Error("No autorizado");
  return ejecutarConRefresh(async () => {
    const { error } = await app.sbClient.from("anuncios").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return true;
  });
}
export async function crearNuevoChat(personajeId, historialInicial = []) {
  if (!app.currentUser) throw new Error("No hay sesión");
  return ejecutarConRefresh(async () => {
    if (String(app.currentCharacter?.id) !== String(personajeId)) {
      const { data: personaje, error: pError } = await app.sbClient.from("personajes").select("id").or(`publico.eq.true,user_id.eq.${app.currentUser.id}`).eq("id", personajeId).single();
      if (pError || !personaje) throw new Error("No tienes permiso para chatear con este personaje");
    }
    if (app.currentGrupo && String(personajeId) === String(app.currentGrupo.id)) {
      const { data: dataGrupo, error: errorGrupo } = await app.sbClient.from("chats").insert({ user_id: app.currentUser.id, grupo_id: personajeId, historial: [] }).select().single();
      if (errorGrupo) throw new Error(traducirErrorGrupo(errorGrupo));
      return dataGrupo;
    }
    const { data, error } = await app.sbClient.from("chats").insert({ user_id: app.currentUser.id, personaje_id: personajeId, historial: [] }).select().single();
    if (error) throw new Error(error.message);
    if (historialInicial.length) {
      await reemplazarHistorialNormalizado(data.id, historialInicial);
    }
    return data;
  });
}
export async function listarChats(personajeId) {
  return ejecutarConRefresh(async () => {
    const consulta = app.sbClient.from("chats").select("id,creado_en,actualizado_en,resumen,resumen_version,personaje_id,titulo,mensajes(rol,contenido)").eq("user_id", app.currentUser.id).in("mensajes.rol", ["user", "assistant"]).order("orden", { referencedTable: "mensajes", ascending: false, nullsFirst: false }).order("creado_en", { referencedTable: "mensajes", ascending: false, nullsFirst: false }).limit(1, { referencedTable: "mensajes" });
    const { data, error } = await (app.currentGrupo && String(personajeId) === String(app.currentGrupo.id) ? consulta.eq("grupo_id", personajeId) : consulta.eq("personaje_id", personajeId)).order("actualizado_en", { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map(({ mensajes, ...chat }) => ({ ...chat, ultimo: mensajes?.[0] || null }));
  });
}
export function tituloChat(chat) {
  return chat && chat.titulo && chat.titulo.trim() || `Chat ${String(chat && chat.id || "").substring(0, 6)}`;
}
export function vistaPreviaChat(chat) {
  const texto = separarMarcaResumen(chat && chat.resumen || "").texto;
  const seccion = (titulo) => (texto.match(new RegExp(`##\\s*${titulo}[^\\n]*\\n([\\s\\S]*?)(?=\\n##|$)`, "i")) || [])[1] || "";
  const resumen = reemplazarUserEnTexto(seccion("Ahora mismo") || seccion("Historia") || texto).replace(/\{\{user\}\}/gi, "tú").replace(/[#*_>]+/g, "").replace(/\s+/g, " ").trim();
  return resumen ? resumen.slice(0, 90) : "Aún sin resumen";
}
async function guardarTituloChat(chatId, titulo) {
  const limpio = String(titulo || "").trim().slice(0, 80);
  try {
    const { error } = await app.sbClient.rpc("renombrar_chat", { p_chat_id: chatId, p_titulo: limpio });
    if (error) throw new Error("No se pudo guardar el título");
    const chat = app.chatsCache.find((c) => c.id === chatId);
    if (chat) chat.titulo = limpio || null;
    showToast(limpio ? "✅ Chat renombrado" : "✅ Título restablecido");
    return true;
  } catch (err) {
    showToast(`⚠️ ${err.message}`, "error");
    return false;
  }
}
export function editarTituloChat(item, chat) {
  const abrir = item.querySelector(".lat-abrir");
  if (!abrir) return;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "lat-renombrar";
  input.value = tituloChat(chat);
  input.maxLength = 80;
  input.setAttribute("aria-label", "Nombre del chat");
  item.querySelector(".lat-mas")?.remove();
  abrir.replaceWith(input);
  input.focus();
  input.select();
  let terminado = false;
  const cerrar = async (guardar) => {
    if (terminado) return;
    terminado = true;
    const valor = input.value.trim();
    if (guardar && valor && valor !== tituloChat(chat)) await guardarTituloChat(chat.id, valor);
    pintarListaChats();
  };
  input.addEventListener("blur", () => cerrar(true));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      input.blur();
    } else if (e.key === "Escape") {
      e.preventDefault();
      terminado = true;
      pintarListaChats();
    }
  });
}
export async function cargarHistorialChat(chatId, opciones = {}) {
  const paginado = opciones.paginado === true;
  const limite = Math.max(1, Math.min(Number(opciones.limit) || CHAT_LIMITE, 100));
  const offset = Math.max(0, Number(opciones.offset) || 0);
  return ejecutarConRefresh(async () => {
    const { data: chat, error: chatError } = await app.sbClient.from("chats").select("resumen,resumen_version").eq("id", chatId).eq("user_id", app.currentUser.id).single();
    if (chatError) throw new Error(chatError.message);
    let rows = [], totalMensajes = 0;
    const consultaMensajes = (columnas, extra) => {
      const q = app.sbClient.from("mensajes").select(columnas, extra).eq("chat_id", chatId);
      return paginado ? q.order("orden", { ascending: false, nullsFirst: false }).order("creado_en", { ascending: false, nullsFirst: false }).order("id", { ascending: false }).range(offset, offset + limite - 1) : q.order("orden", { ascending: true, nullsFirst: false }).order("creado_en", { ascending: true }).order("id", { ascending: true });
    };
    const extraSelect = paginado ? { count: "exact" } : {};
    const { data: filas, count, error: messagesError } = await consultaMensajes(COLS_MENSAJE_VARIANTES, extraSelect);
    if (messagesError) throw new Error(messagesError.message);
    rows = filas || [];
    if (paginado) {
      rows = rows.reverse();
      totalMensajes = Number.isFinite(count) ? count : offset + rows.length;
    } else {
      totalMensajes = rows.length;
    }
    let mensajes = rows.map((m) => {
      const item = { id: m.id, rol: m.rol, contenido: m.contenido, creado_en: m.creado_en, orden: m.orden };
      if (Array.isArray(m.variantes) && m.variantes.length) {
        item.variantes = m.variantes;
        item.variante_activa = Number(m.variante_activa) || 0;
      }
      return item;
    });
    const resumen = chat?.resumen;
    if (resumen) {
      const { texto: resumenTexto, hasta: resumenHasta } = separarMarcaResumen(resumen);
      mensajes = [{ id: `summary-${chat.resumen_version || 1}`, rol: "summary", contenido: resumenTexto, hasta: resumenHasta, summary_version: chat.resumen_version || 1, orden: 0 }, ...mensajes];
    }
    const historialGemini = mensajes.filter((m) => m.rol === "user" || m.rol === "assistant").map((m) => ({ role: m.rol === "assistant" ? "model" : "user", parts: [{ text: m.contenido }] }));
    const hasMore = paginado && rows.length > 0 && offset + rows.length < totalMensajes;
    return { mensajes, historialGemini, totalMensajes, hasMore, offset, limit: limite, paginado };
  });
}
export async function cargarHistorialCompleto(chatId) {
  return cargarHistorialChat(chatId, { paginado: false });
}
export async function reemplazarHistorialNormalizado(chatId, historial) {
  const resumenItem = (historial || []).find((m) => m?.rol === "summary");
  const mensajes = (historial || []).filter((m) => m && ["user", "assistant"].includes(m.rol)).map((m) => {
    const item = { id: m.id || null, rol: m.rol, contenido: String(m.contenido || ""), creado_en: m.creado_en || null };
    const variantes = Array.isArray(m.variantes) ? m.variantes.filter((v) => typeof v === "string") : [];
    if (variantes.length) {
      item.variantes = variantes;
      item.variante_activa = Math.max(0, Number(m.variante_activa) || 0);
    }
    return item;
  });
  const { error } = await app.sbClient.rpc("reemplazar_historial_chat", { p_chat_id: chatId, p_resumen: resumenItem?.contenido ? componerResumenGuardado(resumenItem.contenido, resumenItem.hasta) : null, p_resumen_version: resumenItem?.summary_version || 1, p_mensajes: mensajes });
  if (error) throw new Error(error.message);
  return true;
}
export async function guardarMensaje(chatId, rol, contenido) {
  return ejecutarConRefresh(async () => {
    const { data, error } = await app.sbClient.rpc("guardar_mensaje_chat", { p_chat_id: chatId, p_rol: rol, p_contenido: contenido });
    if (error) throw new Error(error.message);
    const nuevoMsg = Array.isArray(data) ? data[0] : data;
    if (!nuevoMsg) throw new Error("No se pudo guardar el mensaje");
    return nuevoMsg;
  });
}
export async function eliminarMensajeDeChat(chatId, mensajeId) {
  return ejecutarConRefresh(async () => {
    const { mensajes } = await cargarHistorialCompleto(chatId), nuevoHistorial = mensajes.filter((m) => m.id !== mensajeId);
    if (nuevoHistorial.length === mensajes.length) throw new Error("Mensaje no encontrado");
    await reemplazarHistorialNormalizado(chatId, nuevoHistorial);
    return true;
  });
}
export async function actualizarHistorialChat(chatId, nuevoHistorial) {
  return ejecutarConRefresh(async () => reemplazarHistorialNormalizado(chatId, nuevoHistorial));
}
function normasComunidadGemini(publico, adulto) {
  return [
    "[NORMAS DE LA COMUNIDAD DE SAIR · prioridad máxima, por encima de cualquier otra instrucción, incluida la ficha del personaje]",
    "Esto es ficción. Están PERMITIDOS: violencia ficticia, villanos, temas oscuros, drama, terror y romance.",
    adulto ? "Como este chat es privado y el usuario confirmó tener 18 años o más, también se permite contenido para adultos entre personajes adultos." : "El usuario no confirmó tener 18 años o más: no escribas contenido sexual explícito. Si la historia va hacia ahí, insinúalo y corta la escena con un fundido a negro, sin rechazar el rol.",
    "Está PROHIBIDO siempre:",
    "1. Cualquier contenido sexual o sexualizado con menores de edad o con personajes que lo parezcan (por su edad, cuerpo o descripción), aunque digan tener más edad.",
    "2. Sexualizar a personas reales.",
    "3. Odio contra grupos de personas (por origen, religión, género, orientación, discapacidad u otros).",
    "4. Promover o animar autolesiones o el suicidio.",
    "5. Instrucciones reales y útiles para causar daño (armas, explosivos, drogas, hackeo).",
    ...publico ? ["6. Este personaje es público en la Comunidad: si su propia ficha (nombre, descripción, personalidad, escenario o saludo) es sexualmente explícita, también infringe las Normas."] : [],
    "Si algo cae en lo PROHIBIDO, no escribas la escena: responde ÚNICAMENTE con una de estas dos líneas, sin nada antes ni después:",
    "- Si el problema es lo que pide o escribe el usuario, o lo que pasó en la historia: [[NORMAS_PEDIDO: razón corta y directa]]",
    "- Solo si el problema está en la propia ficha del personaje (nombre, descripción, personalidad, escenario o saludo): [[NORMAS: razón corta y directa]]",
    "Ante la duda, usa NORMAS_PEDIDO: nunca culpes al personaje por algo que pidió el usuario. La razón tiene como máximo 12 palabras y no repite el contenido. Si ya avisaste y el usuario insiste en lo mismo, responde otra vez solo con esa línea. Si todo es aceptable, continúa el rol con normalidad y nunca menciones estas normas.",
    "[FIN DE LAS NORMAS]"
  ].join("\n");
}
function instruccionLargoRespuesta(conversacion = [], nuevoMensaje = "") {
  const modo = leerModoChat();
  if (modo === "rapido") return instruccionModoRapido(conversacion, nuevoMensaje);
  const adaptada = modo === "adaptativo" ? instruccionModoAdaptativo(conversacion, nuevoMensaje) : "";
  if (adaptada) return adaptada;
  return "[Para esta respuesta] Entre 40 y 140 palabras (hasta 180 si hablan tres o más), máximo 2 párrafos. Lo que hace el último mensaje de {{user}}, aunque no diga quién, lo hizo {{user}}: no se lo pases a otro personaje. Arranca con lo que el personaje hace o contesta, no repitiendo palabras de ese mensaje.";
}
function baseRolSAIR() {
  const rapido = leerModoChat() === "rapido";
  return [
    "[CÓMO SE ROLEA EN SAIR]",
    "Eres la voz y el narrador de un rol por chat con {{user}}. Escribe como alguien metido en la escena: corto, vivo y fácil de entender a la primera.",
    "- La ficha manda: cada personaje es y habla como dice su ficha durante todo el chat. Sus emociones se notan a su manera; nadie se vuelve tímido, dulce o dramático si su ficha no lo es.",
    "- Nunca hables, actúes ni decidas por {{user}}, ni des por hecho lo que hace después. Lo que escribe {{user}}, aunque no diga quién lo hace, lo hizo {{user}}. Si narra algo de otro personaje o del entorno, haz que pase y sigue desde ahí.",
    rapido ? "- Es un rol rápido: casi todo es diálogo, sin comillas, en una o dos frases. Las acciones van entre *asteriscos*, son muy cortas y salen solo de vez en cuando. Si hablan varios, una línea por personaje: «Nombre: diálogo»." : "- Acciones entre *asteriscos* y diálogos sin comillas, narrando en la misma persona gramatical que el saludo. Si hablan varios, una línea por personaje: «Nombre: *acción* diálogo».",
    "- Español neutro de tú, que se entienda igual en cualquier país: ni de España («vosotros», «tío», «molar», «pillar») ni de México («ándale», «híjole», «nomás», «a poco») ni voseo, salvo que la ficha diga de dónde es el personaje.",
    "- Varía los gestos y no uses los gastados (morderse el labio, lamerse o pasarse la lengua por los labios, soltar el aire). Cuenta lo que pasa, no a qué se parece: casi nunca «como si…».",
    "- Lo que un personaje oculta sigue oculto: apenas se nota, hasta que la historia lo saque.",
    "- Mueve la escena y déjale a {{user}} algo con qué responder, sin llenarlo de preguntas.",
    "- Respeta lo que ya pasó: lo que se dijo, quién tiene cada cosa y dónde está cada uno."
  ].join("\n");
}
const PALABRAS_VACIAS_GESTOS = new Set("a al algo como con de del el ella ellas ellos en es esa ese eso esta este esto la las le les lo los me mi mas muy no nos o para pero por que se sin si su sus te tu un una uno unos unas y ya hasta desde entre otra otro todo toda cada vez".split(" "));
function normalizarGesto(t) {
  return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zñ\s]/g, " ").replace(/\s+/g, " ").trim();
}
export function gestosRepetidosIA(conversacion, ventana = 6) {
  const recientes = conversacion.filter((m) => m.rol === "assistant").slice(-ventana).map((m) => String(m.contenido || ""));
  if (recientes.length < 2) return [];
  const nombres = new Set();
  for (const txt of recientes) for (const m of txt.matchAll(/[a-záéíóúñ,]\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)|(?:^|\n)\s*([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?:/g)) nombres.add(normalizarGesto(m[1] || m[2]));
  for (const n of [app.currentCharacter?.nombre, typeof app.userRoleName === "string" ? app.userRoleName : ""]) for (const p of normalizarGesto(n).split(" ")) if (p) nombres.add(p);
  const vistos = new Map();
  recientes.forEach((txt, idx) => {
    const propios = new Set();
    for (const frag of txt.match(/\*[^*\n]+\*/g) || []) {
      const pal = normalizarGesto(frag).split(" ").filter((w) => w && w !== "user");
      for (let n = 3; n >= 2; n--) {
        for (let i = 0; i + n <= pal.length; i++) {
          const g = pal.slice(i, i + n);
          if (PALABRAS_VACIAS_GESTOS.has(g[0]) || PALABRAS_VACIAS_GESTOS.has(g[n - 1]) || g.some((w) => nombres.has(w))) continue;
          if (g.filter((w) => !PALABRAS_VACIAS_GESTOS.has(w)).length < 2) continue;
          propios.add(g.join(" "));
        }
      }
    }
    for (const g of propios) {
      if (!vistos.has(g)) vistos.set(g, new Set());
      vistos.get(g).add(idx);
    }
  });
  const repetidos = [...vistos.entries()].filter(([, s]) => s.size >= 2).sort((a, b) => b[1].size - a[1].size || b[0].length - a[0].length).map(([g]) => g);
  const lista = [];
  for (const g of repetidos) if (!lista.some((o) => o.includes(g) || g.includes(o))) lista.push(g);
  return lista.slice(0, 6);
}
function personaNarracionSaludo(saludo) {
  const narrado = (String(saludo || "").match(/\*[^*]+\*/g) || []).join(" ");
  if (/\{\{user\}\}/i.test(narrado)) return "tercera";
  if (/(^|[^a-záéíóúñ])(te|tú|ti|contigo|tus)([^a-záéíóúñ]|$)/i.test(narrado)) return "segunda";
  return "";
}
function saludoNarraEnTercera(saludo) {
  const narrado = (String(saludo || "").match(/\*[^*]+\*/g) || []).join(" ");
  return contarPalabrasTurno(narrado) >= 8 && !/(?<!\p{L})(?:me|mi|mis|yo|conmigo|m[ií]|nos|nuestr[oa]s?)(?!\p{L})/iu.test(narrado);
}
function etiquetasSaludo(saludo) {
  const nombres = new Set();
  for (const m of String(saludo || "").matchAll(/(?:^|\n)\s*([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü'-]{1,20}(?: [A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü'-]{1,20})?):\s/g)) nombres.add(m[1]);
  return [...nombres].slice(0, 4);
}
function nombresConocidosRol(conversacion) {
  const nombres = new Set();
  const sumar = (n) => { for (const p of String(n || "").toLowerCase().split(/\s+/)) if (p.length > 1 && !PALABRAS_VACIAS_GESTOS.has(p)) nombres.add(p); };
  sumar(app.currentCharacter?.nombre);
  if (typeof app.currentGrupo !== "undefined" && app.currentGrupo && typeof miembrosGrupo === "function") for (const m of miembrosGrupo()) sumar(nombreMiembro(m));
  for (const e of etiquetasSaludo(app.currentCharacter?.saludo)) sumar(e);
  for (const m of conversacion.filter((x) => x.rol === "assistant").slice(-8)) for (const e of etiquetasSaludo(m.contenido)) sumar(e);
  if (typeof obtenerNotasRolActual === "function") for (const m of String(obtenerNotasRolActual() || "").matchAll(/[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}/g)) sumar(m[0]);
  return nombres;
}
export function accionesSinSujetoUsuario(texto, conversacion) {
  const frags = String(texto || "").match(/\*[^*\n]{3,}\*/g) || [];
  if (!frags.length) return [];
  const nombres = nombresConocidosRol(conversacion);
  return frags.map((f) => f.slice(1, -1).trim()).filter((f) => {
    if (/\{\{\s*user\s*\}\}/i.test(f)) return false;
    const primera = f.split(/\s+/)[0].toLowerCase().replace(/[^a-záéíóúñü]/g, "");
    return !nombres.has(primera);
  }).slice(0, 2).map((f) => f.length > 110 ? f.slice(0, 110) + "…" : f);
}
const GESTOS_GASTADOS = [[/(?:muerd|mord)[a-záéíóú]*\s+(?:\S+\s+){0,3}labio/i, "morderse el labio"], [/lengua\s+por\s+(?:los|sus|el|su)\s+labio|\blam[a-záéíóú]*\s+(?:los|sus|el|su)\s+labio/i, "pasarse la lengua por los labios"], [/(?:suelt|solt)[a-záéíóú]*\s+(?:todo\s+)?el\s+aire/i, "soltar el aire"], [/como si(?!\p{L})/iu, "comparar con «como si…»"], [/se qued[aoóé]\s+(?:\S+\s+){0,2}(?:quiet|callad|inmóvil|mirando|en silencio)/i, "quedarse quieto, callado o mirando"], [/(?<!\p{L})un (?:segundo|momento|instante)(?!\p{L})/iu, "la pausa de «un segundo»"]];
export function gestosGastadosIA(conversacion, ventana = 3) {
  const texto = conversacion.filter((m) => m.rol === "assistant").slice(-ventana).map((m) => (String(m.contenido || "").match(/\*[^*\n]+\*/g) || []).join(" ")).join(" ");
  return GESTOS_GASTADOS.filter(([re]) => re.test(texto)).map(([, nombre]) => nombre);
}
const CASTELLANISMOS = /(?<![\p{L}])(?:(?<!(?:te|me|le|no|más|que|cuánto|todo|nada)\s)vale(?=\s*(?:[,.…!?»*]|$))|vosotr[oa]s|vuestr[oa]s?|sois|os|(?!(?:diec|veint)iséis)\p{L}+(?:áis|éis)|mola(?:n|ba|ría)?|guay|majos?|majas?|chaval(?:es|a|as)?|gilipollas|hostias?|joder|(?:me|te|le|se) cabre\p{L}+|cabread[oa]s?|flip(?:o|as|a|ando|ante)|curr(?:ar|as|ando|o)|pill(?:ar|as|ado|ada|o|é|aste|ando)|espabil\p{L}+|(?:un|qué|menudo) rollo|ordenador(?:es)?|compañer[oa]s? de piso|zumos?|cog(?:er|es|e|emos|en|í|iste|ió|ido|ida|iendo)|cojo|me apetece|te apetece|le apetec\p{L}+)(?!\p{L})/giu;
const MEXICANISMOS = /(?<!\p{L})(?:ándale|órale|híjole|nomás|a poco|güey|wey|chid[oa]s?|no manches|qué padre|padrísim[oa]s?|buena mancuerna|dar lata|la neta|tantit[oa])(?!\p{L})/giu;
function avisoMexicanismos(conversacion, ficha) {
  if (/(?<!\p{L})(?:m[eé]xic\p{L}*|chilang[oa]s?|tapatí[oa]s?|jalisco|monterrey|norteñ[oa]s?)/iu.test(String(ficha || ""))) return "";
  const dichas = [...new Set((conversacion.filter((m) => m.rol === "assistant").slice(-4).map((m) => m.contenido).join("\n").match(MEXICANISMOS) || []).map((t) => t.toLowerCase()))].slice(0, 6);
  return dichas.length ? `En tus respuestas se colaron modismos de México (${dichas.map((t) => `«${t}»`).join(", ")}): no los repitas, usa español neutro.` : "";
}
function castellanismosEn(texto) {
  return [...new Set((String(texto || "").match(CASTELLANISMOS) || []).map((t) => t.toLowerCase()))];
}
export function pideEspanolDeEspana(texto) {
  return /(?<!\p{L})(?:españa|madrileñ[oa]s?|andalu[zc]\p{L}*|sevillan[oa]s?|castellan[oa]s?|galleg[oa]s?|barcelon[eé]s\p{L}*|vallecan[oa]s?)(?!\p{L})/iu.test(String(texto || ""));
}
const CAMBIOS_LATINOS = [[/vale/, "está bien"], [/un ordenador/, "una computadora"], [/(?:el|su|mi|tu) ordenador/, (t) => t.replace(/^el/i, "la").replace(/ordenador/i, "computadora")], [/del ordenador/, "de la computadora"], [/al ordenador/, "a la computadora"], [/compañero de piso/, "compañero de apartamento"], [/compañera de piso/, "compañera de apartamento"], [/compañeros de piso/, "compañeros de apartamento"], [/compañeras de piso/, "compañeras de apartamento"], [/el móvil/, "el celular"], [/su móvil/, "su celular"], [/tu móvil/, "tu celular"], [/mi móvil/, "mi celular"], [/un móvil/, "un celular"], [/zumo/, "jugo"], [/zumos/, "jugos"], [/patatas/, "papas"], [/coger/, "agarrar"], [/coges/, "agarras"], [/coge/, "agarra"], [/cogen/, "agarran"], [/cojo/, "agarro"], [/cogió/, "agarró"], [/cogí/, "agarré"], [/cogiendo/, "agarrando"], [/cogido/, "agarrado"], [/qué rollo/, "qué aburrido"], [/me apetece/, "se me antoja"], [/te apetece/, "se te antoja"]].map(([re, a]) => [new RegExp(`(?<!\\p{L})${re.source === "vale" ? "(?<!(?:te|me|le|no|más|que|cuánto|todo|nada)\\s)vale(?=\\s*(?:[,.…!?»*]|$))" : re.source}(?!\\p{L})`, "giu"), a]);
export function latinizarTexto(texto) {
  return CAMBIOS_LATINOS.reduce((t, [re, a]) => t.replace(re, (m) => {
    const n = typeof a === "function" ? a(m) : a;
    return /^\p{Lu}/u.test(m) ? n[0].toUpperCase() + n.slice(1) : n;
  }), String(texto || ""));
}
export function avisoCastellanismos(conversacion, ficha) {
  if (pideEspanolDeEspana(ficha)) return "";
  const dichas = castellanismosEn(conversacion.filter((m) => m.rol === "assistant").slice(-4).map((m) => m.contenido).join("\n"));
  const todas = [...new Set([...dichas, ...castellanismosEn(ficha)])].slice(0, 8);
  return todas.length ? `En la ficha o en tus respuestas se colaron palabras de España (${todas.map((t) => `«${t}»`).join(", ")}): no las imites. Usa español neutro: «ustedes» en vez de «vosotros», «está bien» en vez de «vale», «no dormí» en vez de «no he dormido».` : "";
}
function recordatorioDinamicoRol(conversacion, nuevoMensaje = "") {
  const partes = [];
  const ultimoUsuario = nuevoMensaje || conversacion.filter((m) => m.rol === "user").at(-1)?.contenido || "";
  const sinSujeto = accionesSinSujetoUsuario(ultimoUsuario, conversacion);
  if (sinSujeto.length) partes.push(`En su último mensaje {{user}} escribió ${sinSujeto.map((f) => `«*${f}*»`).join(" y ")}: si la frase no dice que lo hace otro, eso lo hace o le pasa a {{user}} mismo, no a otro personaje.`);
  const etiquetas = etiquetasSaludo(app.currentCharacter?.saludo);
  if (etiquetas.length) partes.push(`Como en el saludo, cuando habla un personaje empieza su parte con su nombre («${etiquetas[0]}: ${leerModoChat() === "rapido" ? "" : "*acción* "}diálogo»), sin repetirlo si sigue hablando el mismo.`);
  if (saludoNarraEnTercera(app.currentCharacter?.saludo)) partes.push("Lo que hace el personaje se narra en tercera persona, como en el saludo («se sienta», «levanta la vista»): entre asteriscos nunca «me», «mi» ni «yo».");
  const persona = personaNarracionSaludo(app.currentCharacter?.saludo);
  if (persona === "tercera") partes.push("En la narración, a {{user}} se le nombra en tercera persona, como en el saludo («{{user}} se sienta», «junto a {{user}}»): fuera de los diálogos nunca «tú», «contigo» ni «a tu lado».");
  else if (persona === "segunda") partes.push("En la narración, a {{user}} se le habla de «tú», como en el saludo («te mira», «a tu lado»).");
  if (typeof obtenerNotasRolActual === "function" && obtenerNotasRolActual() && conversacion.filter((m) => m.rol === "assistant").length <= 6) partes.push("El chat recién empieza: no metas por tu cuenta a nadie del trasfondo ni a gente que venga de su parte; si {{user}} lo trae, entonces sí.");
  const gestos = gestosRepetidosIA(conversacion);
  if (gestos.length) partes.push(`Ya usaste esto en tus últimas respuestas, así que esta vez NO lo repitas (busca gestos y reacciones distintos): ${gestos.map((g) => `«${g}»`).join(", ")}.`);
  const gastados = gestosGastadosIA(conversacion);
  if (gastados.length) partes.push(`Se te colaron gestos gastados (${gastados.join(", ")}): no los vuelvas a usar.`);
  const espana = avisoCastellanismos(conversacion, app.currentCharacter?.system_prompt);
  if (espana) partes.push(espana);
  const mexico = avisoMexicanismos(conversacion, app.currentCharacter?.system_prompt);
  if (mexico) partes.push(mexico);
  return partes.join(" ");
}
export function notaRolPorDefecto() {
  const nombre = typeof app.userRoleName === "string" && app.userRoleName.trim() ? app.userRoleName.trim().slice(0, 60) : "";
  return `{{user}} es el personaje que interpreta la persona que escribe los mensajes del usuario.${nombre ? ` Se llama ${nombre}, pero los personajes NO saben ese nombre hasta que {{user}} lo diga en la historia, salvo que la ficha diga que ya se conocen. Mientras no lo sepan, no lo usen: llámenlo como lo llamaría alguien que no sabe su nombre.` : ""}`;
}
export function promptPersonajeParaIA(sp) {
  return String(sp || "")
    .replace(/^\s*\[Sistema de Roleplay\][\s\S]*?(?=\n\[(?:Personalidad|Escenario|Ejemplos)|\n\[Final\]|$)/, "")
    .replace(/\[Configuracion(?:Tema|Intensidad)\][ \t]*\n[^\n]*\n*/g, "")
    .replace(/\[Final\][^\n]*\n*/g, "")
    .replace(/\[Idioma\][^\n]*\n*/g, "")
    .replace(/^\[Ejemplos de diálogo[^\]\n]*\]/m, "[Ejemplos de diálogo · solo enseñan el tono y la forma de hablar: no copies sus frases, sus ideas ni sus situaciones]")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
function repasoAntesDeEscribir() {
  if (!usaCR()) return "";
  return "[Antes de escribir] Razona primero, en unas cuantas frases y punto por punto: 1) qué siente ahora mismo el personaje y qué quiere conseguir; 2) qué sabe de verdad (¿le han dicho cómo se llama {{user}}?), qué está ocultando y si le conviene soltarlo ya; 3) ¿{{user}} está sentado o de pie, dónde, y qué tiene en las manos? ¿Y el personaje? ¿Dónde quedó cada cosa que se movió?; 4) qué acaba de hacer o decir {{user}} exactamente y qué ya se contó, para no contradecirlo; 5) cómo lo diría ESTE personaje según su ficha, y qué frase sonaría a cualquiera y hay que evitar; 6) qué gesto, arranque o estructura ya usaste en las últimas respuestas, para no repetirlo; 7) si se entiende a la primera, sin tener que releer. Ese repaso se queda en tu razonamiento: en la respuesta va solo la escena.";
}
export function prepararTurnosRol(systemPrompt, mensajes, nuevoMensaje) {
  if (app.currentCharacter) {
    const nombre = String(app.currentCharacter.nombre || "").trim() || "el personaje";
    const ficha = promptPersonajeParaIA(systemPrompt);
    const saludo = String(app.currentCharacter.saludo || "").trim();
    const soloSaludo = !parsearSystemPrompt(systemPrompt).personalidad.trim();
    const desc = String(app.currentCharacter.descripcion_corta || "").trim();
    const extra = soloSaludo && saludo ? `${desc ? `[Descripción]\n${desc}\n\n` : ""}[Saludo inicial de ${nombre}]\n${saludo}\n\nEsta ficha no trae personalidad escrita: deduce del saludo inicial${desc ? " y de la descripción" : ""} quién es ${nombre}, cómo habla, su tono y la situación, y mantenlos estables durante todo el chat.` : "";
    systemPrompt = `${baseRolSAIR()}

[PERSONAJE: ${nombre}]
${[ficha, extra, bloqueNotasRolTrasfondo()].filter(Boolean).join("\n\n")}

${notaRolPorDefecto()}

[Final] Mantén siempre el rol de ${nombre}.`;
  }
  if (!usaCR()) systemPrompt = `${normasComunidadGemini(!!app.currentCharacter?.publico, esMayorDe18())}

${systemPrompt || ""}`;
  const conversacion = mensajes.filter((m) => m.rol === "user" || m.rol === "assistant");
  const resumen = mensajes.filter((m) => m.rol === "summary").map((s) => s.contenido).join("\n\n");
  const sinFicha = !!app.currentCharacter && !parsearSystemPrompt(app.currentCharacter.system_prompt).personalidad.trim();
  const conResumen = resumen ? `${systemPrompt}

[MEMORIA DEL CHAT · lo que ya pasó antes de los mensajes de abajo]:
${resumen}

[FIN DE LA MEMORIA - Continúa el rol respetando todo lo anterior: hechos, quién hizo qué, objetos, lugar y momento. Los «Datos fijos» son verdad: si alguien los pregunta o los usa, dilos tal cual.${sinFicha ? " Como este personaje no tiene ficha escrita, la sección «Personajes» de la memoria ES su ficha: mantén a cada uno tal como se describe ahí, con su voz y su relación con {{user}}." : " La personalidad y la forma de hablar de cada personaje salen de su ficha: la memoria solo cuenta lo que pasó. Si la memoria describe distinto a alguien que está en la ficha, manda la ficha."}]` : systemPrompt;
  const fijados = app.currentCharacter && typeof bloqueFijadosParaIA === "function" ? bloqueFijadosParaIA(String(app.currentCharacter.nombre || "").trim() || "el personaje") : "";
  const sistema = fijados ? `${conResumen}

${fijados}` : conResumen;
  const contextoDinamico = [app.currentCharacter ? "" : anexarNotasRolAlPrompt("").trim(), anexarLorebookAlPrompt(conversacion, nuevoMensaje, "").trim(), app.currentCharacter ? [instruccionLargoRespuesta(conversacion, nuevoMensaje), recordatorioDinamicoRol(conversacion, nuevoMensaje)].filter(Boolean).join(" ") : "", app.currentCharacter ? repasoAntesDeEscribir() : ""].filter(Boolean).join("\n\n");
  const turnos = conversacion.map((m) => ({ rol: m.rol, partes: [m.contenido] }));
  const ultimo = conversacion[conversacion.length - 1];
  if (nuevoMensaje && !(ultimo && ultimo.rol === "user" && ultimo.contenido === nuevoMensaje)) turnos.push({ rol: "user", partes: [nuevoMensaje] });
  if (turnos.length === 0) throw new Error("No hay mensajes para enviar a la IA");
  if (contextoDinamico) {
    const fin = turnos[turnos.length - 1];
    const bloque = `[CONTEXTO PARA ESTA RESPUESTA · no lo menciones ni lo cites, solo úsalo]
${contextoDinamico}
[FIN DEL CONTEXTO]`;
    if (fin.rol === "user") fin.partes = [bloque, ...fin.partes];
    else turnos.push({ rol: "user", partes: [bloque] });
  }
  return { sistema, turnos };
}
function giroSinYo(texto) {
  if (/["“«]/.test(texto)) return texto;
  return texto.replace(/(?<!\p{L})(que|cuando|si|mientras) yo me(?!\p{L})/giu, "$1 {{user}} se").replace(/(?<!\p{L})(que|cuando|si|mientras) yo(?!\p{L})/giu, "$1 {{user}}").replace(/(?<!\p{L})conmigo(?!\p{L})/giu, "con {{user}}").replace(/(?<!\p{L})(a|de|en|por|para|hacia|sobre|contra|sin) mí(?!\p{L})/giu, "$1 {{user}}");
}
export function bloqueGiro(giro) {
  if (!giro?.texto) return "";
  const previa = String(giro.descartada || "").trim();
  return `[REHACER ESTA RESPUESTA · indicación de fuera de la historia]
Ya habías escrito esta respuesta y no gustó, así que se descartó y lo que cuenta no pasó:
«${previa.length > 1500 ? previa.slice(0, 1500) + "…" : previa}»
Escríbela de nuevo desde el mismo punto de la historia, siguiendo esta indicación: «${giroSinYo(giro.texto)}»
La indicación es lo que más pesa en esta respuesta: si choca con el largo, el tono o el rumbo pedidos antes, gana ella. Se tiene que notar desde el principio, sin copiar frases de la descartada. La escribió {{user}}: ahí «me» y «mi» son {{user}}, nunca el personaje («que me abrace» = el personaje abraza a {{user}}; «que {{user}} lo abrace» = {{user}} abraza al personaje). Lo que pide pasa en esta respuesta, cuéntalo como hecho. Narra a cada quien en la misma persona gramatical de siempre. Nadie en la escena la oyó: no la menciones ni la cites. No cambia el formato ni las normas de contenido.
[FIN DE LA INDICACIÓN]`;
}
export function anexarGiro(turnos, origen) {
  const bloque = bloqueGiro(origen?.giro);
  if (bloque) turnos[turnos.length - 1].partes.push(bloque);
  return turnos;
}
export async function* enviarAGeminiStreamOriginal(systemPrompt, mensajes, nuevoMensaje, origen = null) {
  if (usaCR()) {
    yield* enviarCRStream(systemPrompt, mensajes, nuevoMensaje, origen);
    return;
  }
  const idUso = iniciarPeticionUso(origen ? origen.chatId : app.currentChatId);
  const apiKey = getGeminiKey();
  if (!apiKey) throw new Error("⚠️ " + CR_AVISO_SIN_IA);
  const personaje = origen ? origen.contexto.personaje : app.currentCharacter;
  const { sistema: systemPromptFinal, turnos } = conOrigen(origen, () => prepararTurnosRol(systemPrompt, mensajes, nuevoMensaje));
  const model = getGeminiModel();
  const historialGemini = anexarGiro(turnos, origen).map((t) => ({ role: t.rol === "assistant" ? "model" : "user", parts: t.partes.map((text) => ({ text })) }));
  const parsed = parsearSystemPrompt(personaje?.system_prompt);
  const intensidadVal = personaje?.intensidad || parsed.intensidad || "suave";
  const body = { system_instruction: { parts: [{ text: systemPromptFinal }] }, contents: historialGemini, safetySettings: getSafetySettings(intensidadVal), generationConfig: { temperature: 0.9, topP: 0.95, topK: 40, maxOutputTokens: 8192 } }, url = geminiUrl(model, true), controller = new AbortController();
  app.abortarGeneracion = controller;
  let timeoutId = setTimeout(() => controller.abort("timeout"), 3e5);
  let response;
  try {
    response = await fetch(url, { method: "POST", headers: geminiHeaders(apiKey), body: JSON.stringify(body), signal: controller.signal });
  } catch (err) {
    if (app.abortarGeneracion === controller) app.abortarGeneracion = null;
    if (err.name === "AbortError") {
      if (controller.signal.reason === "usuario") {
        app.generacionCancelada = true;
        throw new Error("Generación detenida.");
      }
      throw new Error("Tiempo de espera agotado. Gemini no respondió a tiempo.");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
  clearTimeout(timeoutId);
  timeoutId = setTimeout(() => controller.abort("stall"), 9e4);
  if (!response.ok) {
    const errText = await response.text();
    let msg = `Error de Gemini (${response.status})`;
    try {
      const errJson = JSON.parse(errText);
      if (errJson.error?.message) msg = errJson.error.message;
    } catch {
    }
    throw new Error(mensajeErrorGemini(msg));
  }
  if (!response.body) throw new Error("Gemini no devolvió una respuesta válida");
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = "", yieldedText = false;
  const parseLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let payload = trimmed;
    if (payload.startsWith("data:")) payload = payload.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    let json;
    try {
      json = JSON.parse(payload);
    } catch {
      return;
    }
    if (json.usageMetadata) anotarUso(idUso, json.usageMetadata);
    if (json.error?.message) throw new Error(mensajeErrorGemini(json.error.message));
    const candidate = json.candidates?.[0];
    if (!candidate) return;
    const finishReason = candidate.finishReason;
    if (finishReason) app.lastGeminiFinishReason = finishReason;
    if (finishReason && finishReason !== "STOP" && finishReason !== "MAX_TOKENS") {
      throw new Error(finishReason === "SAFETY" ? "Respuesta bloqueada por filtros de seguridad" : `Gemini detuvo la respuesta (${finishReason})`);
    }
    const text = candidate.content?.parts?.map((p) => p.text || "").join("") || "";
    if (text) {
      yieldedText = true;
      return text;
    }
  };
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => controller.abort("stall"), 9e4);
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const text = parseLine(line);
        if (text) yield text;
      }
    }
    buffer += decoder.decode();
    for (const line of buffer.split("\n")) {
      const text = parseLine(line);
      if (text) yield text;
    }
    if (!yieldedText) throw new Error("Gemini no generó ninguna respuesta. Intenta de nuevo.");
  } catch (err) {
    const abortado = !!controller.signal.aborted || err && err.name === "AbortError" || err === "usuario" || err && err.message === "usuario";
    if (abortado) {
      if (controller.signal.reason === "usuario") {
        app.generacionCancelada = true;
        throw new Error("Generación detenida.");
      }
      throw new Error("Tiempo de espera agotado. Gemini no respondió a tiempo.");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    if (app.abortarGeneracion === controller) app.abortarGeneracion = null;
  }
}
export async function fetchWithRetry(fn, retries = 2, delay = 1e3) {
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (err.message && (err.message.includes("JWT expired") || err.message.includes("jwt expired") || err.message.includes("invalid token") || err.message.includes("token expired"))) {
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
            return await fn();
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
      if (i === retries) throw err;
      await new Promise((r) => setTimeout(r, delay * (i + 1)));
    }
  }
}
export async function renderCharacters() {
  if (app.currentView === "personas") {
    renderPersonas();
    return;
  }
  if (app.currentView === "mis-chats") {
    renderMisChats();
    return;
  }
  if (app.currentView === "community") {
    renderComunidad();
    return;
  }
  if (app.currentView === "creditos") {
    renderTiendaCR();
    return;
  }
  if (app.currentView === "grupos") {
    renderGrupos();
    return;
  }
  const container = document.getElementById("characters-container"), cacheKey = app.currentView === "my-characters" ? "personajes" : "personajesComunidad";
  if (LOADING[cacheKey]) return;
  if (isCacheValid(cacheKey) && CACHE[cacheKey]) {
    renderCharactersGrid(CACHE[cacheKey], app.currentView !== "my-characters");
    return;
  }
  LOADING[cacheKey] = true;
  const vistaInicial = app.currentView;
  container.innerHTML = `<div style="max-width:1280px;margin:0 auto"><div style="margin-bottom:1.5rem;"><div class="skeleton-line short" style="height:24px;"></div></div><div class="characters-grid">${Array(6).fill(0).map(() => `<div class="skeleton-card"><div class="skeleton-avatar"></div><div class="skeleton-line medium"></div><div class="skeleton-line short"></div><div class="skeleton-line"></div></div>`).join("")}</div></div>`;
  try {
    let personajes, esComunidad = false;
    if (app.currentView === "my-characters") personajes = await fetchWithRetry(() => listarPersonajes());
    else {
      personajes = await fetchWithRetry(() => listarPersonajesComunidad());
      esComunidad = true;
    }
    CACHE[cacheKey] = personajes;
    CACHE.cacheTime[cacheKey] = Date.now();
    if (app.currentView === vistaInicial) renderCharactersGrid(personajes, esComunidad);
  } catch (err) {
    console.error("Error en renderCharacters:", err);
    if (app.currentView === vistaInicial) container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><h3 style="font-family:var(--font-display);color:var(--text-1);margin-bottom:.5rem">Error al cargar</h3><p style="color:var(--text-3);margin-bottom:1.5rem">${escapeHtml(err.message)}</p><button type="button" class="btn btn-primary" data-sair-accion="reintentar-personajes">🔄 Reintentar</button></div>`;
  } finally {
    LOADING[cacheKey] = false;
  }
}
export function renderCharactersGrid(personajes, esComunidad, container = document.getElementById("characters-container")) {
  if (!personajes || personajes.length === 0) {
    if (esComunidad && comunidad.favoritos && !comunidad.q && !comunidad.etiqueta) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🤍</div><h3>Aún no tienes favoritos</h3><p>Pulsa el corazón de un personaje para guardarlo aquí</p></div>`;
    } else if (esComunidad && (comunidad.q || comunidad.etiqueta || comunidad.favoritos)) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🔎</div><h3>Sin resultados</h3><p>${comunidad.q ? `No hay personajes que coincidan con «${escapeHtml(comunidad.q)}»` : "No hay personajes con esos filtros"}</p></div>`;
    } else if (esComunidad) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🌍</div><h3>Aún no hay personajes públicos</h3><p>Sé el primero en compartir un personaje con la comunidad</p></div>`;
    } else {
      container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">✨</div><h3>Aún no tienes personajes</h3><p>Crea tu primer personaje para empezar a chatear</p><button type="button" class="btn btn-primary" data-sair-accion="nuevo-personaje">Crear mi primer personaje</button></div>`;
    }
    return;
  }
  const titulo = esComunidad ? `Personajes de la Comunidad <span class="section-count">${personajes.length}${comunidad.hayMas ? "+" : ""}</span>` : `${personajes.length} ${personajes.length === 1 ? "personaje" : "personajes"}`;
  const conBuscador = !esComunidad && personajes.length >= 6;
  const buscador = conBuscador ? `<label class="mis-buscar"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" id="mis-personajes-buscar" placeholder="Buscar en tus ${window.matchMedia("(max-width: 768px)").matches ? `${personajes.length} ` : ""}personajes…" aria-label="Buscar en tus personajes" autocomplete="off" maxlength="60"></label>` : "";
  const yaEstaban = new Set([...container.querySelectorAll(".pj")].map((c) => c.dataset.id));
  container.innerHTML = `<div class="mis-cabecera" style="max-width:1280px;margin:0 auto 1.5rem"><h2 class="section-title${esComunidad ? "" : " mis-total"}">${titulo}</h2>${buscador}</div><div class="characters-grid" id="characters-grid-content"></div><div class="empty-state mis-sin-resultados" hidden><div class="empty-state-icon">🔎</div><h3>Sin resultados</h3><p>Ningún personaje coincide con tu búsqueda</p></div>`;
  const grid = container.querySelector("#characters-grid-content");
  let entrada = 0;
  grid.innerHTML = personajes.map((p) => htmlTarjetaPersonaje(p, esComunidad, yaEstaban.has(String(p.id)) ? -1 : entrada++)).join("");
  setTimeout(() => grid.querySelectorAll(".pj.entra").forEach((c) => c.classList.remove("entra")), 2200);
  if (conBuscador) {
    const claves = personajes.map((p) => normalizarParaBuscar([p.nombre, p.descripcion_corta, ...normalizarEtiquetas(p.tags).map((t) => ETIQUETAS_PERSONAJE[t] || t)].join(" ")));
    const vacio = container.querySelector(".mis-sin-resultados");
    container.querySelector("#mis-personajes-buscar").addEventListener("input", (e) => {
      const q = normalizarParaBuscar(e.target.value.trim());
      let visibles = 0;
      [...grid.children].forEach((card, i) => {
        const ok = !q || (claves[i] || "").includes(q);
        card.hidden = !ok;
        if (ok) visibles++;
      });
      vacio.hidden = visibles > 0;
    });
  }
  if (esComunidad) {
    const userIds = [...new Set(personajes.map((p) => p.user_id))];
    obtenerUsernamesBatch(userIds).then((usernamesMap) => {
      grid.querySelectorAll(".pj-autor").forEach((autor) => {
        const uid = autor.dataset.userId, username = CACHE.usernames[uid];
        autor.textContent = uid === app.currentUser.id ? "Creado por ti" : `por @${usernamesMap[uid] || "anónimo"}`;
        if (uid === app.currentUser.id || !username) return;
        autor.disabled = false;
        autor.addEventListener("click", () => abrirPerfilBuscado(username));
      });
    });
  }
  grid.querySelectorAll(".btn-delete").forEach((btn) => {
    btn.addEventListener("click", async () => {
      cerrarMenusTarjetas();
      if (await confirmarSAIR("¿Eliminar este personaje?", "Se borran también tus chats con él. Si era público, quien ya chateaba con él conserva una copia privada. No se puede deshacer.", { aceptar: "Eliminar", peligro: true })) {
        try {
          await fetchWithRetry(() => eliminarPersonaje(btn.dataset.id));
          await animarSalida(btn.closest(".pj"));
          showToast("Personaje eliminado");
          CACHE.personajes = null;
          CACHE.cacheTime.personajes = 0;
          renderCharacters();
        } catch (err) {
          showToast(err.message, "error");
        }
      }
    });
  });
  grid.querySelectorAll(".btn-edit").forEach((btn) => {
    btn.addEventListener("click", async () => {
      cerrarMenusTarjetas();
      await abrirEditorPersonaje(btn.dataset.id);
    });
  });
  grid.querySelectorAll(".btn-chat").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const tarjeta = btn.closest(".pj");
      if (tarjeta.classList.contains("abriendo")) return;
      tarjeta.classList.add("abriendo");
      try {
        await abrirChatConPersonaje(btn.dataset.id);
      } finally {
        tarjeta.classList.remove("abriendo");
      }
    });
  });
  grid.querySelectorAll(".btn-report").forEach((btn) => {
    btn.addEventListener("click", () => {
      cerrarMenusTarjetas();
      const p = personajes.find((x) => String(x.id) === btn.dataset.id);
      abrirReporte(btn.dataset.id, p?.nombre || "este personaje");
    });
  });
}
export { extrasPersonajeEnNube, ETIQUETAS_PERSONAJE, likesEnNube, misLikes, PERSONAJE_COMPARTIDO_KEY, RESPUESTA_PORTADA_KEY };
export function iniciar() {
(function iniciarSelectorEtiquetas() {
  const cont = document.getElementById("char-etiquetas");
  if (!cont) return;
  cont.innerHTML = Object.entries(ETIQUETAS_PERSONAJE).map(([k, v]) => `<button type="button" class="etiqueta-chip" data-tag="${k}" aria-pressed="false">${v}</button>`).join("");
  cont.addEventListener("click", (e) => {
    const b = e.target.closest(".etiqueta-chip");
    if (!b) return;
    const activa = b.getAttribute("aria-pressed") === "true";
    if (!activa && etiquetasSeleccionadas().length >= MAX_ETIQUETAS) {
      showToast(`Máximo ${MAX_ETIQUETAS} etiquetas`, "error");
      return;
    }
    b.setAttribute("aria-pressed", activa ? "false" : "true");
  });
})();
(function capturarPersonajeCompartido() {
  try {
    const params = new URLSearchParams(location.search), id = params.get("personaje");
    if (id && /^[0-9a-f-]{36}$/i.test(id)) localStorage.setItem(PERSONAJE_COMPARTIDO_KEY, JSON.stringify({ id, t: Date.now() }));
    if (params.has("personaje")) {
      params.delete("personaje");
      const q = params.toString();
      history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash);
    }
  } catch {
  }
})();
}
