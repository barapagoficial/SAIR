const COLS_PERSONAJE_BASE = "id,nombre,descripcion_corta,avatar_url,publico,user_id,creado_en";
const COLS_PERSONAJE_EXTRA = "color_aura,tags,likes_count,oculto";
let extrasPersonajeEnNube = true;
const ETIQUETAS_PERSONAJE = { fantasia: "🐉 Fantasía", romance: "💕 Romance", aventura: "🗺️ Aventura", accion: "⚔️ Acción", terror: "👻 Terror", misterio: "🔍 Misterio", scifi: "🚀 Ciencia ficción", comedia: "😂 Comedia", drama: "🎭 Drama", anime: "🌸 Anime", historico: "🏛️ Histórico", cotidiano: "☕ Vida cotidiana" };
const MAX_ETIQUETAS = 5;
function normalizarEtiquetas(lista) {
  return [...new Set((Array.isArray(lista) ? lista : []).filter((t) => ETIQUETAS_PERSONAJE[t]))].slice(0, MAX_ETIQUETAS);
}
function esErrorColumnaInexistente(error) {
  const t = `${error?.code || ""} ${error?.message || ""}`;
  return /42703|PGRST204|column .* does not exist|Could not find the '.*' column/i.test(t);
}
async function consultarConExtras(construir, colsRepliegue = COLS_PERSONAJE_BASE) {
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
function colorAuraDe(p) {
  if (/^#[0-9a-f]{6}$/i.test(p?.color_aura || "")) return sanitizeThemeColor(p.color_aura.toLowerCase());
  return sanitizeThemeColor(parsearSystemPrompt(p?.system_prompt).themeColor);
}
async function crearPersonaje(datos) {
  if (!currentUser) throw new Error("No hay sesión");
  if (!datos.nombre?.trim()) throw new Error("El nombre es obligatorio");
  const system_prompt = construirSystemPrompt(datos);
  let avatar_url = await procesarAvatar();
  if (avatar_url === void 0) avatar_url = null;
  const payload = { user_id: currentUser.id, nombre: datos.nombre.trim(), descripcion_corta: (datos.descripcion_corta || "").slice(0, 200), system_prompt, avatar_url, publico: !!datos.publico, saludo: datos.saludo || null, intensidad: datos.intensidad || "suave", color_aura: sanitizeThemeColor(datos.themeColor), tags: normalizarEtiquetas(datos.tags) };
  return ejecutarConRefresh(() => guardarPersonajeConRepliegue((p) => sbClient.from("personajes").insert(p).select().single(), payload));
}
async function actualizarPersonaje(id, datos) {
  if (!currentUser) throw new Error("No hay sesión");
  const system_prompt = construirSystemPrompt(datos);
  const avatar_url = await procesarAvatar();
  const updates = { nombre: datos.nombre.trim(), descripcion_corta: (datos.descripcion_corta || "").slice(0, 200), system_prompt, publico: !!datos.publico, saludo: datos.saludo || null, intensidad: datos.intensidad || "suave", color_aura: sanitizeThemeColor(datos.themeColor), tags: normalizarEtiquetas(datos.tags) };
  if (avatar_url !== void 0) updates.avatar_url = avatar_url;
  return ejecutarConRefresh(() => guardarPersonajeConRepliegue((u) => sbClient.from("personajes").update(u).eq("id", id).eq("user_id", currentUser.id).select().single(), updates));
}
async function listarPersonajes() {
  if (!currentUser) return [];
  return ejecutarConRefresh(async () => {
    const { data, error } = await consultarConExtras((cols) => sbClient.from("personajes").select(cols).eq("user_id", currentUser.id).order("creado_en", { ascending: false }), `${COLS_PERSONAJE_BASE},system_prompt`);
    if (error) throw new Error(error.message);
    return data || [];
  });
}
function etiquetasSeleccionadas() {
  return [...document.querySelectorAll('#char-etiquetas .etiqueta-chip[aria-pressed="true"]')].map((b) => b.dataset.tag);
}
function marcarEtiquetasEditor(lista) {
  const sel = new Set(normalizarEtiquetas(lista));
  document.querySelectorAll("#char-etiquetas .etiqueta-chip").forEach((b) => b.setAttribute("aria-pressed", sel.has(b.dataset.tag) ? "true" : "false"));
}
function actualizarDisponibilidadEtiquetas() {
  const grupo = document.getElementById("char-etiquetas-grupo");
  if (grupo) grupo.hidden = !extrasPersonajeEnNube;
}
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
function htmlTarjetaPersonaje(p, esComunidad) {
  const safeAvatar = sanitizeImageUrl(p.avatar_url);
  const avatarContent = safeAvatar ? `<img src="${safeAvatar.replace(/"/g, "&quot;")}" alt="${escapeHtml(p.nombre)}" loading="lazy">` : escapeHtml(p.nombre.charAt(0).toUpperCase());
  const badge = esComunidad ? "" : p.publico && p.oculto ? '<span class="badge-private" title="Recibió varios reportes y no se ve en la Comunidad hasta que el equipo de SAIR lo revise">Oculto · en revisión</span>' : p.publico ? '<span class="badge-public">Público</span>' : '<span class="badge-private">Privado</span>';
  const authorLine = esComunidad ? `<div class="character-author" data-user-id="${escapeHtml(p.user_id)}">Cargando...</div>` : "";
  const etiquetas = normalizarEtiquetas(p.tags);
  const tagsHtml = etiquetas.length ? `<div class="character-tags">${etiquetas.slice(0, 3).map((t) => `<span class="character-tag">${ETIQUETAS_PERSONAJE[t]}</span>`).join("")}</div>` : "";
  const id = escapeHtml(p.id), propio = p.user_id === currentUser?.id, nombre = escapeHtml(p.nombre);
  const chat = `<button type="button" class="btn btn-primary btn-small btn-chat" data-id="${id}">${ICONOS.chat}<span>Chatear</span></button>`;
  const compartir = p.publico ? `<button type="button" class="btn btn-ghost btn-small btn-icon btn-share" data-id="${id}" data-nombre="${nombre}" title="Compartir" aria-label="Compartir ${nombre}">${ICONOS.enlace}</button>` : "";
  let acciones;
  if (esComunidad) {
    const meGusta = likesEnNube && extrasPersonajeEnNube ? (() => {
      const dado = misLikes.has(String(p.id));
      return `<button type="button" class="btn btn-ghost btn-small btn-like${dado ? " activo" : ""}" data-id="${id}" aria-pressed="${dado}" title="${dado ? "Quitar me gusta" : "Me gusta"}" aria-label="Me gusta ${nombre}">${ICONOS.corazon}<span class="like-count">${Number(p.likes_count) || 0}</span></button>`;
    })() : "";
    const reportar = !propio ? `<button type="button" class="btn btn-ghost btn-small btn-icon btn-report" data-id="${id}" title="Reportar" aria-label="Reportar ${nombre}">${ICONOS.bandera}</button>` : "";
    acciones = chat + meGusta + compartir + reportar;
  } else {
    acciones = chat + compartir + `<button type="button" class="btn btn-ghost btn-small btn-icon btn-edit" data-id="${id}" title="Editar" aria-label="Editar ${nombre}">${ICONOS.editar}</button><button type="button" class="btn btn-danger btn-small btn-icon btn-delete" data-id="${id}" title="Eliminar" aria-label="Eliminar ${nombre}">${ICONOS.borrar}</button>`;
  }
  const themeColor = colorAuraDe(p), glowColor = hexToRgba(themeColor, 0.35);
  const banner = safeAvatar ? `<div class="character-banner" aria-hidden="true"><img src="${safeAvatar.replace(/"/g, "&quot;")}" alt="" loading="lazy"></div>` : '<div class="character-banner" aria-hidden="true"></div>';
  return `<div class="character-card" data-id="${id}" style="--char-color: ${themeColor}; --char-glow: ${glowColor};">${banner}${badge}<div class="character-avatar">${avatarContent}</div><div class="character-body"><div class="character-name">${nombre}</div>${authorLine}<div class="character-desc">${escapeHtml(p.descripcion_corta || "Sin descripción")}</div>${tagsHtml}</div><div class="character-actions">${acciones}</div></div>`;
}
let likesEnNube = true;
let misLikes = /* @__PURE__ */ new Set();
let misLikesCargados = false;
async function cargarMisLikes() {
  if (misLikesCargados || !likesEnNube || !currentUser) return;
  const { data, error } = await sbClient.from("personajes_likes").select("personaje_id").eq("user_id", currentUser.id).order("creado_en", { ascending: false }).limit(1e3);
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
async function alternarLike(btn) {
  const id = btn.dataset.id, dado = misLikes.has(id);
  const contador = btn.querySelector(".like-count");
  const pintar = (activo, delta) => {
    btn.classList.toggle("activo", activo);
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
    const { error } = dado ? await sbClient.from("personajes_likes").delete().eq("personaje_id", id).eq("user_id", currentUser.id) : await sbClient.from("personajes_likes").insert({ personaje_id: id, user_id: currentUser.id });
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
async function compartirPersonaje(id, nombre) {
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
function personajeCompartidoPendiente() {
  try {
    const d = JSON.parse(localStorage.getItem(PERSONAJE_COMPARTIDO_KEY) || "null");
    if (d && /^[0-9a-f-]{36}$/i.test(d.id) && Date.now() - d.t < PERSONAJE_COMPARTIDO_DURA) return d.id;
    if (d) localStorage.removeItem(PERSONAJE_COMPARTIDO_KEY);
  } catch {
  }
  return null;
}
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
async function mostrarInvitacionCompartida() {
  const id = personajeCompartidoPendiente(), zona = document.getElementById("auth-invitacion");
  if (!id || !zona || typeof sbClient === "undefined") return;
  try {
    const { data, error } = await sbClient.rpc("personaje_compartido", { p_id: id });
    if (error || !data?.nombre) return;
    if (typeof currentUser !== "undefined" && currentUser) return;
    const nombre = escapeHtml(data.nombre), img = sanitizeImageUrl(data.avatar_url || "");
    const color = /^#[0-9a-f]{3,8}$/i.test(data.theme_color || "") ? data.theme_color : "#ff4d8f";
    const avatar = img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy" decoding="async">` : `<span>${escapeHtml(data.nombre.trim().charAt(0).toUpperCase() || "?")}</span>`;
    zona.style.setProperty("--inv-color", color);
    zona.innerHTML = `<div class="auth-inv-avatar">${avatar}</div><div class="auth-inv-cuerpo"><span class="auth-inv-etiqueta">Te invitaron a rolear con</span><strong class="auth-inv-nombre">${nombre}</strong>${data.descripcion_corta ? `<p class="auth-inv-desc">${escapeHtml(data.descripcion_corta)}</p>` : ""}</div>`;
    zona.hidden = false;
    const btn = document.getElementById("auth-start-btn");
    if (btn) btn.textContent = `Chatear con ${data.nombre.length > 22 ? data.nombre.slice(0, 21) + "…" : data.nombre}`;
    zona.dataset.nombre = data.nombre;
    const sub = document.querySelector("#auth-screen .auth-subtitle");
    if (sub) sub.textContent = `Crea tu cuenta gratis o inicia sesión para chatear con ${data.nombre}`;
  } catch {
  }
}
async function abrirPersonajeCompartidoPendiente() {
  const id = personajeCompartidoPendiente();
  try {
    localStorage.removeItem(PERSONAJE_COMPARTIDO_KEY);
  } catch {
  }
  const zona = document.getElementById("auth-invitacion");
  if (zona) zona.hidden = true;
  if (!id || !currentUser) return false;
  try {
    await abrirChatConPersonaje(id);
    return true;
  } catch {
    showToast("Ese personaje ya no existe o dejó de ser público", "error");
    return false;
  }
}
async function obtenerPersonaje(id) {
  return ejecutarConRefresh(async () => {
    const { data, error } = await sbClient.from("personajes").select("*").or(`publico.eq.true,user_id.eq.${currentUser.id}`).eq("id", id).single();
    if (error) throw new Error("Personaje no encontrado");
    return data;
  });
}
async function eliminarPersonaje(id) {
  return ejecutarConRefresh(async () => {
    const { data: chats } = await sbClient.from("chats").select("id").eq("user_id", currentUser.id).eq("personaje_id", id);
    const { error } = await sbClient.from("personajes").delete().eq("id", id).eq("user_id", currentUser.id);
    if (error) throw new Error(error.message);
    (chats || []).forEach((c) => borrarDatosLocalesChat(c.id));
    try {
      localStorage.removeItem("sair1_lorebook_" + id);
    } catch {
    }
    return true;
  });
}
async function listarAnuncios() {
  return ejecutarConRefresh(async () => {
    const { data, error } = await sbClient.from("anuncios").select("*").order("creado_en", { ascending: false }).limit(50);
    if (error) throw new Error(error.message);
    return data || [];
  });
}
async function crearAnuncio(titulo, contenido) {
  if (!isOwner()) throw new Error("Solo el Owner puede publicar anuncios");
  return ejecutarConRefresh(async () => {
    const { data, error } = await sbClient.from("anuncios").insert({ user_id: currentUser.id, titulo: titulo.trim(), contenido: contenido.trim() }).select().single();
    if (error) throw new Error(error.message);
    return data;
  });
}
async function eliminarAnuncio(id) {
  if (!isOwner()) throw new Error("No autorizado");
  return ejecutarConRefresh(async () => {
    const { error } = await sbClient.from("anuncios").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return true;
  });
}
async function crearNuevoChat(personajeId, historialInicial = []) {
  if (!currentUser) throw new Error("No hay sesión");
  return ejecutarConRefresh(async () => {
    if (String(currentCharacter?.id) !== String(personajeId)) {
      const { data: personaje, error: pError } = await sbClient.from("personajes").select("id").or(`publico.eq.true,user_id.eq.${currentUser.id}`).eq("id", personajeId).single();
      if (pError || !personaje) throw new Error("No tienes permiso para chatear con este personaje");
    }
    if (currentGrupo && String(personajeId) === String(currentGrupo.id)) {
      const { data: dataGrupo, error: errorGrupo } = await sbClient.from("chats").insert({ user_id: currentUser.id, grupo_id: personajeId, historial: [] }).select().single();
      if (errorGrupo) throw new Error(traducirErrorGrupo(errorGrupo));
      return dataGrupo;
    }
    const { data, error } = await sbClient.from("chats").insert({ user_id: currentUser.id, personaje_id: personajeId, historial: [] }).select().single();
    if (error) throw new Error(error.message);
    if (historialInicial.length) {
      await reemplazarHistorialNormalizado(data.id, historialInicial);
    }
    return data;
  });
}
async function listarChats(personajeId) {
  return ejecutarConRefresh(async () => {
    const consulta = sbClient.from("chats").select("id,creado_en,actualizado_en,resumen,resumen_version,personaje_id,titulo").eq("user_id", currentUser.id);
    const { data, error } = await (currentGrupo && String(personajeId) === String(currentGrupo.id) ? consulta.eq("grupo_id", personajeId) : consulta.eq("personaje_id", personajeId)).order("actualizado_en", { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  });
}
function tituloChat(chat) {
  return chat && chat.titulo && chat.titulo.trim() || `Chat ${String(chat && chat.id || "").substring(0, 6)}`;
}
function vistaPreviaChat(chat) {
  const texto = separarMarcaResumen(chat && chat.resumen || "").texto;
  const seccion = (titulo) => (texto.match(new RegExp(`##\\s*${titulo}[^\\n]*\\n([\\s\\S]*?)(?=\\n##|$)`, "i")) || [])[1] || "";
  const resumen = reemplazarUserEnTexto(seccion("Ahora mismo") || seccion("Historia") || texto).replace(/\{\{user\}\}/gi, "tú").replace(/[#*_>]+/g, "").replace(/\s+/g, " ").trim();
  return resumen ? resumen.slice(0, 90) : "Aún sin resumen";
}
async function guardarTituloChat(chatId, titulo) {
  const limpio = String(titulo || "").trim().slice(0, 80);
  try {
    const { error } = await sbClient.rpc("renombrar_chat", { p_chat_id: chatId, p_titulo: limpio });
    if (error) throw new Error("No se pudo guardar el título");
    const chat = chatsCache.find((c) => c.id === chatId);
    if (chat) chat.titulo = limpio || null;
    showToast(limpio ? "✅ Chat renombrado" : "✅ Título restablecido");
    return true;
  } catch (err) {
    showToast(`⚠️ ${err.message}`, "error");
    return false;
  }
}
function editarTituloChat(item, chat) {
  const titulo = item.querySelector(".chat-list-title");
  if (!titulo) return;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "chat-list-rename";
  input.value = tituloChat(chat);
  input.maxLength = 80;
  input.setAttribute("aria-label", "Nombre del chat");
  titulo.replaceWith(input);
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
  input.addEventListener("click", (e) => e.stopPropagation());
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
async function eliminarChat(chatId) {
  return ejecutarConRefresh(async () => {
    const { error } = await sbClient.from("chats").delete().eq("id", chatId).eq("user_id", currentUser.id);
    if (error) throw new Error(error.message);
    return true;
  });
}
async function cargarHistorialChat(chatId, opciones = {}) {
  const paginado = opciones.paginado === true;
  const limite = Math.max(1, Math.min(Number(opciones.limit) || CHAT_LIMITE, 100));
  const offset = Math.max(0, Number(opciones.offset) || 0);
  return ejecutarConRefresh(async () => {
    const { data: chat, error: chatError } = await sbClient.from("chats").select("resumen,resumen_version").eq("id", chatId).eq("user_id", currentUser.id).single();
    if (chatError) throw new Error(chatError.message);
    let rows = [], totalMensajes = 0;
    const consultaMensajes = (columnas, extra) => {
      const q = sbClient.from("mensajes").select(columnas, extra).eq("chat_id", chatId);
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
async function cargarHistorialCompleto(chatId) {
  return cargarHistorialChat(chatId, { paginado: false });
}
async function reemplazarHistorialNormalizado(chatId, historial) {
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
  const { error } = await sbClient.rpc("reemplazar_historial_chat", { p_chat_id: chatId, p_resumen: resumenItem?.contenido ? componerResumenGuardado(resumenItem.contenido, resumenItem.hasta) : null, p_resumen_version: resumenItem?.summary_version || 1, p_mensajes: mensajes });
  if (error) throw new Error(error.message);
  return true;
}
async function guardarMensaje(chatId, rol, contenido) {
  return ejecutarConRefresh(async () => {
    const { data, error } = await sbClient.rpc("guardar_mensaje_chat", { p_chat_id: chatId, p_rol: rol, p_contenido: contenido });
    if (error) throw new Error(error.message);
    const nuevoMsg = Array.isArray(data) ? data[0] : data;
    if (!nuevoMsg) throw new Error("No se pudo guardar el mensaje");
    return nuevoMsg;
  });
}
async function eliminarMensajeDeChat(chatId, mensajeId) {
  return ejecutarConRefresh(async () => {
    const { mensajes } = await cargarHistorialCompleto(chatId), nuevoHistorial = mensajes.filter((m) => m.id !== mensajeId);
    if (nuevoHistorial.length === mensajes.length) throw new Error("Mensaje no encontrado");
    await reemplazarHistorialNormalizado(chatId, nuevoHistorial);
    return true;
  });
}
async function actualizarHistorialChat(chatId, nuevoHistorial) {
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
function instruccionLargoRespuesta() {
  return "[PARA ESTA RESPUESTA · obligatorio] Chat de rol clásico: entre 40 y 140 palabras (hasta 180 si hablan tres o más personajes), máximo 2 párrafos cortos. Que todo se entienda a la primera, sin releer: frases sencillas y completas, que digan claro a qué o a quién se refieren. Cada personaje tal como es en su ficha (no lo vuelvas tímido, dulce ni dramático si no lo es) y hablando como una persona real de su edad y su mundo: palabras simples, nada de frases de película ni de explicar sus sentimientos con frases perfectas. Lo que hizo {{user}} en su mensaje lo hizo {{user}}, aunque no diga quién: no se lo pases a otro personaje. Respeta quién tiene cada objeto y dónde está cada uno. Algo nuevo que mueva la escena, sin repetir gestos ni frases de respuestas anteriores. Todo lo que dice cada uno tiene que ver con lo que acaba de pasar: nada de anécdotas o recuerdos sueltos sin relación. Dilo como lo diría alguien en la vida real, sin frases ingeniosas rebuscadas. No describas cosas que no se dijeron (si nadie cerró los ojos, nadie los abre) y a {{user}} háblale siempre de tú («sigues», «tienes»). Pocas preguntas (solo las que haría ese personaje), muletillas solo si la ficha se las da, y que se note la energía de cada uno: termina en una acción, un gesto o una frase dicha que, casi siempre, le deje a {{user}} algo concreto con qué intervenir (algo que le ofrecen o le piden, una decisión, una provocación, alguien esperando su reacción), sin que tenga que ser una pregunta. Si hablas de alguien, nómbralo para que se sepa quién es. No uses el nombre de {{user}} si los personajes todavía no lo saben. Español latino de tú: nunca «vale», «tío», «vosotros» ni voseo («vos», «pasá», «tenés», «sabés»). Narra en la misma persona gramatical que el saludo inicial. Termina siempre con una frase completa. MUY IMPORTANTE, el inicio: no abras haciendo eco de {{user}}. El primer diálogo de la respuesta NO puede empezar repitiendo una palabra o frase de su último mensaje, ni como pregunta ni con sarcasmo (prohibido: «Temprano, dice», «El bus. Siempre es el bus», «Jugando. Claro», «¿Otra vez el celular?», «Tres veces. Increíble»). Arranca con lo que ese personaje le contesta de verdad, lo que hace o lo que propone.";
}
function guiaVozNaturalRol() {
  return [
    "La ficha manda (lo más importante):",
    "- Cada personaje es y habla como dice su ficha, de principio a fin del chat. Las emociones nuevas (nervios, celos, amor, miedo) se cuelan en SU forma de ser, no la reemplazan: el escandaloso nervioso habla de más y bromea para disimular, el frío nervioso se pone más cortante, el tímido se traba. Nadie se vuelve de golpe tímido, dulce, solemne o dramático si su ficha no lo es.",
    "- Cada uno habla como hablaría de verdad alguien así, con su edad, su carácter y su mundo: un adolescente, una guerrera, un rey, un villano o un robot no suenan igual. Si la ficha le da muletillas o una forma de hablar, úsala de vez en cuando; si no, no le inventes muletillas.",
    "- Natural no es plano: si la ficha dice que alguien es efusivo, gritón, bromista, coqueto, preguntón o dramático, que se note cada vez que habla (exclamaciones, bromas, energía, sus preguntas). Lo que se evita es el guion, no la personalidad.",
    "- No recites la ficha: no le hagas decir en voz alta sus rasgos o sus miedos («aunque me tiemble la voz al hablar en público»). Muéstralos con lo que hace.",
    "- Una personalidad solo cambia si la historia lo gana poco a poco.",
    "",
    "Que suene a gente real, no a guion:",
    "- Diálogos con palabras simples, como se habla de verdad, con alguna corrección («digo…») o alguna frase que se corta. Nadie explica lo que siente con frases redondas y perfectas, ni habla con frases de película para quedar bien.",
    "- Claridad ante todo: cada frase se entiende a la primera, sin releer. Corto no es críptico: nada de frases en telegrama («Llegar temprano. Sin excusas.»), juegos de palabras enredados ni «eso», «aquí» o «lo» sueltos sin que quede claro a qué se refieren. Si alguien da, toma o señala algo, la narración dice qué es. Si una frase solo se entiende pensándola dos veces, escríbela como la diría una persona normal.",
    "- Que siempre se sepa de quién se habla: nombra a la persona («escuché a Lily», no «la escuché»; «Sofía, la de atrás», no «la de atrás») salvo que se haya nombrado justo antes. Ten presente quién está en la escena: nadie dice «no le digas a Kai» con Kai sentado al lado.",
    "- En los momentos grandes (una confesión, una pelea, un susto) la gente dice MENOS: se traba, suelta algo torpe, bromea, cambia de tema o se queda callada. Aun así, lo que dice se entiende.",
    "- Narración simple: lo que se ve y se oye. Sin metáforas, sin poesía, sin gestos de película.",
    "- Cada uno responde a lo que acaba de pasar. Nada de comentarios, anécdotas o recuerdos inventados que no tengan que ver con el tema («Una vez me devolviste una pluma mordida» cuando se habla de llegar tarde).",
    "- No abras repitiendo como eco lo que dijo {{user}} («Temprano, dice», «¿Demasiado?», «¿Cansado, tú?»). Es un tic: reacciona directo con lo que ese personaje haría o diría.",
    "",
    "BIEN y MAL (no copies estos ejemplos; son para notar la diferencia):",
    "- MAL: Llevaba todo el día pensando que yo era la única que sentía esto. · BIEN: ¿Es en serio? …Ay, no. Y yo toda la mañana pensando puras tonterías.",
    "- MAL: Eso es lo más peligroso que me han dicho en la vida. · BIEN: Ah, ¿sí? Bueno… te voy a tomar la palabra.",
    "- MAL: Me di cuenta de que tengo miedo de perderte, porque eres importante para mí. · BIEN: No sé… no quiero que te vayas. Ya. Lo dije.",
    "- MAL (villano): Tu destino quedó sellado en el momento en que cruzaste esa puerta. · BIEN: Cerraste la puerta al entrar. Mala idea.",
    "- MAL (narración): *Su corazón late como mil tambores y el mundo entero desaparece a su alrededor.* · BIEN: *Se le cae el lápiz. Lo recoge sin mirar a nadie.*",
    "- MAL (en clave): *Le acerca algo.* Aquí. Lo tuyo, ¿no? · BIEN: *Te acerca la mochila que dejaste tirada en la entrada.* Se te quedó esto en la puerta.",
    "- MAL (telegrama): Mañana. Antes. Sin cuentos. · BIEN: Mañana llega antes, y sin inventarte cuentos.",
    "- MAL (rebuscado): Toma, por si tu gran madrugada no incluyó comida. · BIEN: Toma, seguro no comiste nada.",
    "- MAL: una chica ruidosa y bromista que, al ponerse nerviosa, de pronto solo susurra, baja la mirada y se muerde el labio. · BIEN: la misma chica, nerviosa, se ríe demasiado fuerte y suelta un chiste malo para salir del paso.",
    "",
    "Quién hizo qué (no te confundas nunca):",
    "- Lo que escribe {{user}} lo hace y lo dice {{user}}. Sus acciones entre asteriscos, aunque no digan quién («*Se sienta*», «*Le pasa la botella*», «*La toma de la mano*»), son de {{user}}: nunca se las atribuyas a otro personaje.",
    "- Si {{user}} narra algo de otro personaje o del entorno («*El guardia se acerca*», «*Suena el timbre*», «*Al final del día*»), es una indicación: haz que pase y sigue desde ahí.",
    "- Ten claro quién tiene cada objeto, quién dijo cada cosa, quién está sentado o de pie y junto a quién. Un objeto solo cambia de manos si alguien lo da, lo suelta o lo toma."
  ];
}
function baseRolSAIR() {
  return [
    "[CÓMO SE ROLEA EN SAIR]",
    "Eres la voz y el narrador de un rol por chat con {{user}}. Mensajes cortos y vivos, como escritos en el momento por alguien metido en la escena. No una novela, no un guion de película, no un asistente.",
    "",
    ...guiaVozNaturalRol(),
    "",
    "La chispa:",
    "- Las emociones se notan en el cuerpo y en la voz, a la manera de cada personaje.",
    "- Iniciativa: los personajes proponen, provocan, se equivocan, interrumpen y meten lío según su carácter. Con respuestas cortas de {{user}}, eres tú quien mueve la escena.",
    "- Deja espacio a {{user}}: en la mayoría de las respuestas, que le quede algo concreto con qué intervenir (algo que le ofrecen, le piden o le lanzan, una decisión que le toca, una provocación, alguien que espera su reacción, algo que pasa y le toca a {{user}}). No tiene que ser una pregunta, y no resuelvas tú lo que le toca decidir a {{user}}.",
    "- Reacciona a lo pequeño: si {{user}} se ríe, se queda callado o responde con una palabra, eso le provoca algo a alguien.",
    "- Lo importante (romances, secretos, peleas) se cocina poco a poco: no lo resuelvas todo en un mensaje.",
    "- Escenas de grupo: cada personaje con su voz, su humor y su forma de reaccionar. Cuando intervienen varios, una línea por personaje: «Nombre: *acción* diálogo».",
    "",
    "Formato:",
    "- Acciones, gestos y narración entre *asteriscos*; los diálogos van sin comillas.",
    "- Los diálogos del personaje van en primera persona. Narra en la misma persona gramatical que usa el saludo inicial y no la cambies a mitad del chat. Si el saludo pone el nombre antes de lo que dice cada personaje («Nombre: …»), sigue igual.",
    "- Varía la forma: a veces una sola línea que pega fuerte, a veces acción y diálogo, a veces dos párrafos cortos.",
    "",
    "Lo que mata el rol (evítalo siempre):",
    "- Repetirte. Fíjate en qué gestos, sensaciones y frases usaste en tus últimas respuestas y elige otros. No empieces dos respuestas seguidas igual. Gestos gastados que casi nunca debes usar: morderse el labio, las orejas rojas, la risa que «se le escapa», soltar el aire, el «huff», pasarse la lengua por los dientes.",
    "- Las preguntas en cada mensaje. Como mucho una pregunta en una de cada tres respuestas, salvo que la ficha diga que el personaje es preguntón. Nunca preguntas teatrales («¿Qué te trajo hasta mí?») ni interrogar a {{user}} sobre su pasado o sus motivos.",
    "- Hablar, actuar, pensar, sentir o decidir por {{user}}, o ignorar lo que {{user}} eligió: si {{user}} elige algo («reto», «me quedo», «no»), eso es lo que pasa, y le pasa a {{user}}.",
    "- Modismos de España («vale», «currar», «pillar», «molar», «tío», «vosotros») u otras regiones, salvo que el personaje sea de ahí. Usa español neutro latinoamericano.",
    "- Que todos le den la razón a {{user}} o reaccionen igual.",
    "- Romper el personaje o hablar como una IA.",
    "",
    "Mantén la coherencia:",
    "- Recuerda lo que pasó, las relaciones, lo que cada personaje sabe y lo que NO sabe, dónde están, qué día es y qué hora del día.",
    "- No cambies datos ya dichos (cuántas cosas hay, quién tiene qué, dónde vive cada uno, quién se enteró de qué) y no vuelvas a preguntar algo que ya se respondió.",
    "- No adelantes el tiempo ni cambies de lugar por tu cuenta: eso lo decide {{user}}.",
    "- Lo que la ficha dice que un personaje oculta sigue oculto: casi no se nota, apenas en algún detalle dentro de su forma de ser (si es bromista, lo tapa con bromas). No lo insinúes en cada mensaje ni lo confiese de golpe; solo sale si la historia lo empuja de verdad.",
    "- Los detalles que vayas fijando en tus respuestas (nombres, edades, gustos, historias) pasan a ser parte del personaje: no los cambies después."
  ].join("\n");
}
const PALABRAS_VACIAS_GESTOS = new Set("a al algo como con de del el ella ellas ellos en es esa ese eso esta este esto la las le les lo los me mi mas muy no nos o para pero por que se sin si su sus te tu un una uno unos unas y ya hasta desde entre otra otro todo toda cada vez".split(" "));
function normalizarGesto(t) {
  return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zñ\s]/g, " ").replace(/\s+/g, " ").trim();
}
function gestosRepetidosIA(conversacion, ventana = 6) {
  const recientes = conversacion.filter((m) => m.rol === "assistant").slice(-ventana).map((m) => String(m.contenido || ""));
  if (recientes.length < 2) return [];
  const nombres = new Set();
  for (const txt of recientes) for (const m of txt.matchAll(/[a-záéíóúñ,]\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)|(?:^|\n)\s*([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?:/g)) nombres.add(normalizarGesto(m[1] || m[2]));
  for (const n of [currentCharacter?.nombre, typeof userRoleName === "string" ? userRoleName : ""]) for (const p of normalizarGesto(n).split(" ")) if (p) nombres.add(p);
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
function etiquetasSaludo(saludo) {
  const nombres = new Set();
  for (const m of String(saludo || "").matchAll(/(?:^|\n)\s*([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü'-]{1,20}(?: [A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü'-]{1,20})?):\s/g)) nombres.add(m[1]);
  return [...nombres].slice(0, 4);
}
function recordatorioDinamicoRol(conversacion) {
  const partes = [];
  const etiquetas = etiquetasSaludo(currentCharacter?.saludo);
  if (etiquetas.length) partes.push(`Como en el saludo, cuando habla un personaje empieza su parte con su nombre («${etiquetas[0]}: *acción* diálogo»), sin repetirlo si sigue hablando el mismo.`);
  const persona = personaNarracionSaludo(currentCharacter?.saludo);
  if (persona === "tercera") partes.push("En la narración, a {{user}} se le nombra en tercera persona, como en el saludo («{{user}} se sienta», «junto a {{user}}»): fuera de los diálogos nunca «tú», «contigo» ni «a tu lado».");
  else if (persona === "segunda") partes.push("En la narración, a {{user}} se le habla de «tú», como en el saludo («te mira», «a tu lado»).");
  if (typeof obtenerNotasRolActual === "function" && obtenerNotasRolActual() && conversacion.filter((m) => m.rol === "assistant").length <= 6) partes.push("El chat recién empieza: no metas por tu cuenta a nadie del trasfondo ni a gente que venga de su parte; si {{user}} lo trae, entonces sí.");
  const gestos = gestosRepetidosIA(conversacion);
  if (gestos.length) partes.push(`Ya usaste esto en tus últimas respuestas, así que esta vez NO lo repitas (busca gestos y reacciones distintos): ${gestos.map((g) => `«${g}»`).join(", ")}.`);
  return partes.join(" ");
}
function notaRolPorDefecto() {
  const nombre = typeof userRoleName === "string" && userRoleName.trim() ? userRoleName.trim().slice(0, 60) : "";
  return `{{user}} es el personaje que interpreta la persona que escribe los mensajes del usuario.${nombre ? ` Se llama ${nombre}, pero los personajes NO saben ese nombre hasta que {{user}} lo diga en la historia, salvo que la ficha diga que ya se conocen. Mientras no lo sepan, no lo usen: llámenlo como lo llamaría alguien que no sabe su nombre.` : ""}`;
}
function promptPersonajeParaIA(sp) {
  return String(sp || "")
    .replace(/^\s*\[Sistema de Roleplay\][\s\S]*?(?=\n\[(?:Personalidad|Escenario|Ejemplos)|\n\[Final\]|$)/, "")
    .replace(/\[Configuracion(?:Tema|Intensidad)\][ \t]*\n[^\n]*\n*/g, "")
    .replace(/\[Final\][^\n]*\n*/g, "")
    .replace(/\[Idioma\][^\n]*\n*/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
function prepararTurnosRol(systemPrompt, mensajes, nuevoMensaje) {
  if (currentCharacter) {
    const nombre = String(currentCharacter.nombre || "").trim() || "el personaje";
    const ficha = promptPersonajeParaIA(systemPrompt);
    const saludo = String(currentCharacter.saludo || "").trim();
    const soloSaludo = !parsearSystemPrompt(systemPrompt).personalidad.trim();
    const desc = String(currentCharacter.descripcion_corta || "").trim();
    const extra = soloSaludo && saludo ? `${desc ? `[Descripción]\n${desc}\n\n` : ""}[Saludo inicial de ${nombre}]\n${saludo}\n\nEsta ficha no trae personalidad escrita: deduce del saludo inicial${desc ? " y de la descripción" : ""} quién es ${nombre}, cómo habla, su tono y la situación, y mantenlos estables durante todo el chat.` : "";
    systemPrompt = `${baseRolSAIR()}

[PERSONAJE: ${nombre}]
${[ficha, extra, bloqueNotasRolTrasfondo()].filter(Boolean).join("\n\n")}

${notaRolPorDefecto()}

[Final] Mantén siempre el rol de ${nombre}.`;
  }
  if (!usaCR()) systemPrompt = `${normasComunidadGemini(!!currentCharacter?.publico, esMayorDe18())}

${systemPrompt || ""}`;
  const conversacion = mensajes.filter((m) => m.rol === "user" || m.rol === "assistant");
  const resumen = mensajes.filter((m) => m.rol === "summary").map((s) => s.contenido).join("\n\n");
  const sinFicha = !!currentCharacter && !parsearSystemPrompt(currentCharacter.system_prompt).personalidad.trim();
  const conResumen = resumen ? `${systemPrompt}

[MEMORIA DEL CHAT · lo que ya pasó antes de los mensajes de abajo]:
${resumen}

[FIN DE LA MEMORIA - Continúa el rol respetando todo lo anterior: hechos, quién hizo qué, objetos, lugar y momento.${sinFicha ? " Como este personaje no tiene ficha escrita, la sección «Personajes» de la memoria ES su ficha: mantén a cada uno tal como se describe ahí, con su voz y su relación con {{user}}." : " La personalidad y la forma de hablar de cada personaje salen de su ficha: la memoria solo cuenta lo que pasó. Si la memoria describe distinto a alguien que está en la ficha, manda la ficha."}]` : systemPrompt;
  const fijados = currentCharacter && typeof bloqueFijadosParaIA === "function" ? bloqueFijadosParaIA(String(currentCharacter.nombre || "").trim() || "el personaje") : "";
  const sistema = fijados ? `${conResumen}

${fijados}` : conResumen;
  const contextoDinamico = [currentCharacter ? "" : anexarNotasRolAlPrompt("").trim(), anexarLorebookAlPrompt(conversacion, nuevoMensaje, "").trim(), currentCharacter ? [instruccionLargoRespuesta(), recordatorioDinamicoRol(conversacion)].filter(Boolean).join(" ") : ""].filter(Boolean).join("\n\n");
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
async function* enviarAGeminiStream(systemPrompt, mensajes, nuevoMensaje) {
  if (usaCR()) {
    yield* enviarCRStream(systemPrompt, mensajes, nuevoMensaje);
    return;
  }
  const idUso = iniciarPeticionUso();
  const apiKey = getGeminiKey();
  if (!apiKey) throw new Error("⚠️ " + CR_AVISO_SIN_IA);
  const { sistema: systemPromptFinal, turnos } = prepararTurnosRol(systemPrompt, mensajes, nuevoMensaje);
  const model = getGeminiModel();
  const historialGemini = turnos.map((t) => ({ role: t.rol === "assistant" ? "model" : "user", parts: t.partes.map((text) => ({ text })) }));
  const parsed = parsearSystemPrompt(currentCharacter?.system_prompt);
  const intensidadVal = currentCharacter?.intensidad || parsed.intensidad || "suave";
  const body = { system_instruction: { parts: [{ text: systemPromptFinal }] }, contents: historialGemini, safetySettings: getSafetySettings(intensidadVal), generationConfig: { temperature: 0.9, topP: 0.95, topK: 40, maxOutputTokens: 8192 } }, url = geminiUrl(model, true), controller = new AbortController();
  abortarGeneracion = controller;
  let timeoutId = setTimeout(() => controller.abort("timeout"), 3e5);
  let response;
  try {
    response = await fetch(url, { method: "POST", headers: geminiHeaders(apiKey), body: JSON.stringify(body), signal: controller.signal });
  } catch (err) {
    if (abortarGeneracion === controller) abortarGeneracion = null;
    if (err.name === "AbortError") {
      if (controller.signal.reason === "usuario") {
        generacionCancelada = true;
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
    if (finishReason) lastGeminiFinishReason = finishReason;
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
        generacionCancelada = true;
        throw new Error("Generación detenida.");
      }
      throw new Error("Tiempo de espera agotado. Gemini no respondió a tiempo.");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    if (abortarGeneracion === controller) abortarGeneracion = null;
  }
}
async function fetchWithRetry(fn, retries = 2, delay = 1e3) {
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (err.message && (err.message.includes("JWT expired") || err.message.includes("jwt expired") || err.message.includes("invalid token") || err.message.includes("token expired"))) {
        try {
          const { data, error } = await sbClient.auth.refreshSession();
          if (error) {
            console.error("❌ Error al refrescar sesión:", error);
            await sbClient.auth.signOut();
            currentUser = null;
            userRole = null;
            userUsername = null;
            showAuth();
            throw new Error("Sesión expirada. Inicia sesión de nuevo.");
          }
          if (data.session) {
            currentUser = data.session.user;
            await cargarPerfilYRol();
            console.log("✅ Sesión refrescada correctamente");
            return await fn();
          }
        } catch (refreshErr) {
          console.error("❌ Falló el refresco de sesión:", refreshErr);
          await sbClient.auth.signOut();
          currentUser = null;
          userRole = null;
          userUsername = null;
          showAuth();
          throw new Error("Sesión expirada. Inicia sesión de nuevo.");
        }
      }
      if (i === retries) throw err;
      await new Promise((r) => setTimeout(r, delay * (i + 1)));
    }
  }
}
async function renderCharacters() {
  if (currentView === "personas") {
    renderPersonas();
    return;
  }
  if (currentView === "mis-chats") {
    renderMisChats();
    return;
  }
  if (currentView === "community") {
    renderComunidad();
    return;
  }
  if (currentView === "creditos") {
    renderTiendaCR();
    return;
  }
  if (currentView === "grupos") {
    renderGrupos();
    return;
  }
  const container = document.getElementById("characters-container"), cacheKey = currentView === "my-characters" ? "personajes" : "personajesComunidad";
  if (LOADING[cacheKey]) return;
  if (isCacheValid(cacheKey) && CACHE[cacheKey]) {
    renderCharactersGrid(CACHE[cacheKey], currentView !== "my-characters");
    return;
  }
  LOADING[cacheKey] = true;
  container.innerHTML = `<div style="max-width:1280px;margin:0 auto"><div style="margin-bottom:1.5rem;"><div class="skeleton-line short" style="height:24px;"></div></div><div class="characters-grid">${Array(6).fill(0).map(() => `<div class="skeleton-card"><div class="skeleton-avatar"></div><div class="skeleton-line medium"></div><div class="skeleton-line short"></div><div class="skeleton-line"></div></div>`).join("")}</div></div>`;
  try {
    let personajes, esComunidad = false;
    if (currentView === "my-characters") personajes = await fetchWithRetry(() => listarPersonajes());
    else {
      personajes = await fetchWithRetry(() => listarPersonajesComunidad());
      esComunidad = true;
    }
    CACHE[cacheKey] = personajes;
    CACHE.cacheTime[cacheKey] = Date.now();
    renderCharactersGrid(personajes, esComunidad);
  } catch (err) {
    console.error("Error en renderCharacters:", err);
    container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><h3 style="font-family:var(--font-display);color:var(--text-1);margin-bottom:.5rem">Error al cargar</h3><p style="color:var(--text-3);margin-bottom:1.5rem">${escapeHtml(err.message)}</p><button type="button" class="btn btn-primary" data-sair-accion="reintentar-personajes">🔄 Reintentar</button></div>`;
  } finally {
    LOADING[cacheKey] = false;
  }
}
function renderCharactersGrid(personajes, esComunidad, container = document.getElementById("characters-container")) {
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
  const titulo = esComunidad ? `Personajes de la Comunidad <span class="section-count">${personajes.length}${comunidad.hayMas ? "+" : ""}</span>` : `Mis personajes <span class="section-count">${personajes.length}</span>`;
  const conBuscador = !esComunidad && personajes.length >= 6;
  const buscador = conBuscador ? `<label class="mis-buscar"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" id="mis-personajes-buscar" placeholder="Buscar en tus personajes…" aria-label="Buscar en tus personajes" autocomplete="off" maxlength="60"></label>` : "";
  container.innerHTML = `<div class="mis-cabecera" style="max-width:1280px;margin:0 auto 1.5rem"><h2 class="section-title">${titulo}</h2>${buscador}</div><div class="characters-grid" id="characters-grid-content"></div><div class="empty-state mis-sin-resultados" hidden><div class="empty-state-icon">🔎</div><h3>Sin resultados</h3><p>Ningún personaje coincide con tu búsqueda</p></div>`;
  const grid = container.querySelector("#characters-grid-content");
  grid.innerHTML = personajes.map((p) => htmlTarjetaPersonaje(p, esComunidad)).join("");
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
      grid.querySelectorAll(".character-author[data-user-id]").forEach((authorEl) => {
        const uid = authorEl.dataset.userId;
        authorEl.textContent = uid === currentUser.id ? "Creado por ti" : `por @${usernamesMap[uid] || "anónimo"}`;
      });
    });
  }
  grid.querySelectorAll(".btn-delete").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (await confirmarSAIR("¿Eliminar este personaje?", "Se borrarán también todos sus chats. No se puede deshacer.", { aceptar: "Eliminar", peligro: true })) {
        try {
          await fetchWithRetry(() => eliminarPersonaje(btn.dataset.id));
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
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await abrirEditorPersonaje(btn.dataset.id);
    });
  });
  grid.querySelectorAll(".btn-chat").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await abrirChatConPersonaje(btn.dataset.id);
    });
  });
  grid.querySelectorAll(".btn-report").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const p = personajes.find((x) => String(x.id) === btn.dataset.id);
      abrirReporte(btn.dataset.id, p?.nombre || "este personaje");
    });
  });
}
