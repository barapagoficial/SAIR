import { ETIQUETAS_PERSONAJE, actualizarDisponibilidadEtiquetas, actualizarHistorialChat, actualizarPersonaje, alternarLike, cargarHistorialChat, cargarHistorialCompleto, cargarMisLikes, colorAuraDe, compartirPersonaje, consultarConExtras, crearAnuncio, crearNuevoChat, crearPersonaje, editarTituloChat, eliminarAnuncio, etiquetasSeleccionadas, extrasPersonajeEnNube, fetchWithRetry, latinizarTexto, likesEnNube, listarAnuncios, listarChats, marcarEtiquetasEditor, misLikes, normalizarEtiquetas, obtenerPersonaje, pideEspanolDeEspana, reemplazarHistorialNormalizado, renderCharacters, renderCharactersGrid, tituloChat, vistaPreviaChat } from "./personajes.js";
import { ICONO_ALTAVOZ, actualizarIndicadorUso, anotarUsoUnico, cargarLorebook, detenerDictado, detenerLectura, guardarBorradorAhora, guardarBorradorDe, normalizarParaBuscar, restaurarBorrador, vozDisponible } from "./extras.js";
import { CR_COSTOS, CR_MODELOS, abrirAjustesRol, exigirIA, modeloCR, peticionCRTexto, renderTiendaCR, usaCR } from "./creditos.js";
import { app } from "./estado.js";
import { AURA_COLORS, CACHE, CHAT_LIMITE, ICONOS, LOADING, abrirAjustes, actualizarAvatarEnUI, actualizarIndicadoresChat, animacionesCompletas, animarSalida, aplicarAvataresMensajes, aplicarFondoChat, avatarContainer, avatarData, avisarResumenPendiente, closeModal, colorHexValido, confirmarSAIR, ejecutarConRefresh, escapeHtml, formatDate, geminiHeaders, geminiUrl, getGeminiKey, getSafetySettings, getSummaryModel, hexToRgba, isCacheValid, isOwner, lightenColor, normalizarIntensidad, obtenerUsernamesBatch, openModal, pintarMedidorContexto, posImagen, quitarAvisoResumen, razonAvisoNormas, renderMarkdown, renderTextoUsuario, sanitizeImageUrl, sanitizeThemeColor, scrollChatToBottom, setAvatarForEdit, showToast, verificarYMostrarModalRol } from "./nucleo.js";
import { abrirChatGrupo, autorMensajeGrupo, cargarMentesGrupo, gruposCache, htmlBurbujaGrupo, htmlMosaicoGrupo, renderGrupos, salirModoGrupo, tarjetaInicioGrupo, textoListaNombres } from "./grupos.js";
import { aplicarAvisoRespuestaIncompleta, cargarChangelogSAIR, cargarNotasRol, changelogSAIR, cuerpoVersionNovedad, fechaNovedad, guardarNotasRol, heredarNotasRol, obtenerNotasRolActual } from "./herramientas.js";
import { guardarDiario, normalizarDiario, obtenerDiarioActual, prepararDiarioLocal } from "./diario.js";
import { pintarIndiceHistoria } from "./historia.js";
import { ESCENAS_PORTADA } from "./arranque.js";
import { guardarModoChat, leerModoChat, pintarModoChat } from "./modos.js";
import { ICONO_PAPELERA, abrirPapelera, cargarPapelera, eliminarChat, pintarEntradaPapelera } from "./papelera.js";
import { actualizarEstadoBotonEnviar, aplicarVariantesUI, cargarFijados, contenidoVariante, dejarVistaChat, enviarMensaje, estaFijado, generacionEnCurso, pintarFijados, regenerarRespuesta, reintentarRespuestaAsistente, reponerBurbujaEnCurso, seguirEscena, vistaChat } from "./chat.js";
const COMUNIDAD_POR_PAGINA = 24;
const ORDENES_COMUNIDAD = { recientes: [["creado_en", false]], antiguos: [["creado_en", true]], nombre: [["nombre", true]], populares: [["likes_count", false], ["creado_en", false]] };
const comunidad = { q: "", orden: "recientes", etiqueta: "", favoritos: false, panel: false, lista: [], hayMas: false, peticion: 0 };
const MOTIVOS_REPORTE = { normas_ia: "La IA avisó que infringe las Normas", contenido_sexual_menores: "Contenido sexual con menores", contenido_sexual: "Contenido sexual explícito", odio_acoso: "Odio o acoso", violencia_extrema: "Violencia extrema", spam: "Spam o publicidad", suplantacion: "Suplanta a una persona real", otro: "Otro motivo" };
function limpiarBusquedaComunidad(q) {
  return String(q || "").replace(/[%_,()*\\:."'`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}
export async function listarPersonajesComunidad({ q = "", orden = "recientes", etiqueta = "", favoritos = false, desde = 0 } = {}) {
  if (!app.currentUser) return { filas: [], hayMas: false };
  if (favoritos && !misLikes.size) return { filas: [], hayMas: false };
  return ejecutarConRefresh(async () => {
    const construir = (cols) => {
      const extras = cols.includes("likes_count");
      let consulta = app.sbClient.from("personajes").select(cols).eq("publico", true);
      const texto = limpiarBusquedaComunidad(q);
      if (texto) consulta = consulta.or(`nombre.ilike.*${texto}*,descripcion_corta.ilike.*${texto}*`);
      if (etiqueta && extras && ETIQUETAS_PERSONAJE[etiqueta]) consulta = consulta.contains("tags", [etiqueta]);
      if (favoritos) consulta = consulta.in("id", [...misLikes].slice(0, 300));
      const criterios = orden === "populares" && !extras ? ORDENES_COMUNIDAD.recientes : ORDENES_COMUNIDAD[orden] || ORDENES_COMUNIDAD.recientes;
      for (const [col, asc] of criterios) consulta = consulta.order(col, { ascending: asc });
      return consulta.order("id", { ascending: true }).range(desde, desde + COMUNIDAD_POR_PAGINA);
    };
    const { data, error } = await consultarConExtras(construir);
    if (error) throw new Error(error.message);
    const filas = data || [];
    return { filas: filas.slice(0, COMUNIDAD_POR_PAGINA), hayMas: filas.length > COMUNIDAD_POR_PAGINA };
  });
}
const NOMBRES_ORDEN_COMUNIDAD = { recientes: "Recientes", populares: "Populares", nombre: "A-Z", antiguos: "Antiguos" };
export function renderComunidad() {
  const container = document.getElementById("characters-container");
  const lupa = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>';
  const icoFiltros = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>';
  container.innerHTML = `<div class="comunidad-toolbar com-barra">
<label class="comunidad-busqueda-wrap">${lupa}<input id="comunidad-q" class="form-input comunidad-busqueda" type="search" placeholder="Buscar personajes…" maxlength="60" autocomplete="off" aria-label="Buscar personajes de la comunidad"></label>
<button type="button" class="btn btn-ghost btn-small com-filtros-btn" id="btn-comunidad-filtros" aria-expanded="false" aria-controls="comunidad-panel">${icoFiltros}<span class="com-filtros-txt">Filtros</span><span class="com-filtros-n" id="comunidad-filtros-n" hidden></span></button>
${isOwner() ? `<button type="button" class="btn btn-ghost btn-small com-icono" id="btn-ver-metricas" title="Métricas" aria-label="Ver métricas"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg></button><button type="button" class="btn btn-ghost btn-small com-icono" id="btn-ver-reportes" title="Reportes" aria-label="Ver reportes">${ICONOS.bandera}</button>` : ""}
</div>
<div class="com-panel" id="comunidad-panel" hidden>
<div class="com-panel-grupo"><span class="com-panel-titulo">Ordenar por</span><div class="com-segmento" id="comunidad-orden" role="group" aria-label="Ordenar personajes">${Object.entries(NOMBRES_ORDEN_COMUNIDAD).map(([k, v]) => `<button type="button" data-orden="${k}" aria-pressed="false">${v}</button>`).join("")}</div></div>
<div class="com-panel-grupo" id="comunidad-grupo-etiquetas"><span class="com-panel-titulo">Género</span><div class="comunidad-etiquetas" id="comunidad-etiquetas" role="group" aria-label="Filtrar por género"><button type="button" class="etiqueta-chip" data-tag="" aria-pressed="true">Todos</button>${Object.entries(ETIQUETAS_PERSONAJE).map(([k, v]) => `<button type="button" class="etiqueta-chip" data-tag="${k}" aria-pressed="false">${v}</button>`).join("")}</div></div>
<div class="com-panel-pie"><button type="button" class="btn btn-ghost btn-small comunidad-fav" id="btn-comunidad-favoritos" aria-pressed="false">${ICONOS.corazon}<span>Solo mis favoritos</span></button><button type="button" class="com-limpiar" id="btn-comunidad-limpiar">Quitar filtros</button></div>
</div>
<div class="com-activos" id="comunidad-activos"></div>
<div id="comunidad-resultados" aria-live="polite"></div><div class="comunidad-mas"><button type="button" class="btn btn-ghost" id="btn-comunidad-mas" hidden>Cargar más</button></div>`;
  const input = document.getElementById("comunidad-q"), panel = document.getElementById("comunidad-panel"), btnFiltros = document.getElementById("btn-comunidad-filtros");
  input.value = comunidad.q;
  panel.hidden = !comunidad.panel;
  btnFiltros.setAttribute("aria-expanded", String(!!comunidad.panel));
  actualizarToolbarComunidad();
  let timer = null;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const q = input.value.trim();
      if (q === comunidad.q) return;
      comunidad.q = q;
      cargarComunidad(true);
    }, 350);
  });
  btnFiltros.addEventListener("click", () => {
    comunidad.panel = panel.hidden;
    panel.hidden = !comunidad.panel;
    btnFiltros.setAttribute("aria-expanded", String(comunidad.panel));
  });
  const cambiar = (cambios) => {
    Object.assign(comunidad, cambios);
    pintarFiltrosComunidad();
    cargarComunidad(true);
  };
  document.getElementById("comunidad-orden").addEventListener("click", (e) => {
    const b = e.target.closest("[data-orden]");
    if (b && b.dataset.orden !== comunidad.orden) cambiar({ orden: b.dataset.orden });
  });
  document.getElementById("comunidad-etiquetas").addEventListener("click", (e) => {
    const b = e.target.closest(".etiqueta-chip");
    if (b && b.dataset.tag !== comunidad.etiqueta) cambiar({ etiqueta: b.dataset.tag });
  });
  document.getElementById("btn-comunidad-favoritos").addEventListener("click", () => cambiar({ favoritos: !comunidad.favoritos }));
  document.getElementById("btn-comunidad-limpiar").addEventListener("click", () => cambiar({ orden: "recientes", etiqueta: "", favoritos: false }));
  document.getElementById("comunidad-activos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-quitar]");
    if (!b) return;
    const q = b.dataset.quitar;
    cambiar(q === "orden" ? { orden: "recientes" } : q === "etiqueta" ? { etiqueta: "" } : { favoritos: false });
  });
  document.getElementById("btn-comunidad-mas").addEventListener("click", () => cargarComunidad(false));
  document.getElementById("btn-ver-reportes")?.addEventListener("click", abrirReportes);
  document.getElementById("btn-ver-metricas")?.addEventListener("click", () => abrirMetricas());
  cargarComunidad(true);
}
function pintarFiltrosComunidad() {
  document.querySelectorAll("#comunidad-orden [data-orden]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.orden === comunidad.orden)));
  document.querySelectorAll("#comunidad-etiquetas .etiqueta-chip").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tag === comunidad.etiqueta)));
  document.getElementById("btn-comunidad-favoritos")?.setAttribute("aria-pressed", String(comunidad.favoritos));
  const x = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const activos = [];
  if (comunidad.orden !== "recientes") activos.push(["orden", NOMBRES_ORDEN_COMUNIDAD[comunidad.orden]]);
  if (comunidad.etiqueta) activos.push(["etiqueta", ETIQUETAS_PERSONAJE[comunidad.etiqueta]]);
  if (comunidad.favoritos) activos.push(["favoritos", "❤️ Favoritos"]);
  const cont = document.getElementById("comunidad-activos");
  if (cont) cont.innerHTML = activos.map(([k, v]) => `<button type="button" class="com-activo" data-quitar="${k}" aria-label="Quitar filtro ${escapeHtml(v)}">${escapeHtml(v)}${x}</button>`).join("");
  const n = document.getElementById("comunidad-filtros-n");
  if (n) {
    n.hidden = !activos.length;
    n.textContent = activos.length;
  }
  const limpiar = document.getElementById("btn-comunidad-limpiar");
  if (limpiar) limpiar.hidden = !activos.length;
}
function actualizarToolbarComunidad() {
  const extras = extrasPersonajeEnNube, likes = likesEnNube && extras;
  const grupo = document.getElementById("comunidad-grupo-etiquetas");
  if (grupo) grupo.hidden = !extras;
  const fav = document.getElementById("btn-comunidad-favoritos");
  if (fav) fav.hidden = !likes;
  const pop = document.querySelector('#comunidad-orden [data-orden="populares"]');
  if (pop) pop.hidden = !extras;
  if (!extras) {
    comunidad.etiqueta = "";
    if (comunidad.orden === "populares") comunidad.orden = "recientes";
  }
  if (!likes) comunidad.favoritos = false;
  pintarFiltrosComunidad();
}
export async function cargarComunidad(reiniciar) {
  const res = document.getElementById("comunidad-resultados");
  if (!res) return;
  const btn = document.getElementById("btn-comunidad-mas");
  const id = ++comunidad.peticion;
  if (reiniciar) {
    comunidad.lista = [];
    comunidad.hayMas = false;
    res.innerHTML = `<div class="characters-grid">${Array(6).fill(0).map(() => `<div class="skeleton-card"><div class="skeleton-avatar"></div><div class="skeleton-line medium"></div><div class="skeleton-line short"></div><div class="skeleton-line"></div></div>`).join("")}</div>`;
    if (btn) btn.hidden = true;
  }
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Cargando…";
  }
  try {
    await cargarMisLikes();
    const { filas, hayMas } = await fetchWithRetry(() => listarPersonajesComunidad({ q: comunidad.q, orden: comunidad.orden, etiqueta: comunidad.etiqueta, favoritos: comunidad.favoritos, desde: comunidad.lista.length }));
    if (id !== comunidad.peticion) return;
    actualizarToolbarComunidad();
    const vistos = new Set(comunidad.lista.map((p) => p.id));
    comunidad.lista.push(...filas.filter((p) => !vistos.has(p.id)));
    comunidad.hayMas = hayMas;
    renderCharactersGrid(comunidad.lista, true, res);
    if (btn) {
      btn.hidden = !hayMas;
      btn.disabled = false;
      btn.textContent = "Cargar más";
    }
  } catch (err) {
    if (id !== comunidad.peticion) return;
    console.error("Error cargando la Comunidad:", err);
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Cargar más";
    }
    if (reiniciar) res.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><h3>Error al cargar</h3><p>${escapeHtml(err.message)}</p><button type="button" class="btn btn-primary" data-sair-accion="reintentar-comunidad">🔄 Reintentar</button></div>`;
    else showToast(`❌ ${err.message}`, "error");
  }
}
export function cerrarMenusTarjetas(salvo = null) {
  document.querySelectorAll(".pj-sup[open]").forEach((d) => {
    if (d !== salvo) d.open = false;
  });
}
function seguirPuntero(zona, selector, clase, giro) {
  let activo = null, rect = null, cuadro = 0;
  const soltar = () => {
    cancelAnimationFrame(cuadro);
    cuadro = 0;
    if (!activo) return;
    activo.classList.remove(clase);
    for (const v of ["--rx", "--ry", "--px", "--py"]) activo.style.removeProperty(v);
    activo = null;
  };
  zona.addEventListener("pointermove", (e) => {
    const el = e.pointerType === "mouse" && animacionesCompletas() ? e.target.closest(selector) : null;
    if (!el || el.querySelector(".pj-sup[open]")) return soltar();
    if (el !== activo) {
      soltar();
      activo = el;
      el.classList.add(clase);
      rect = el.getBoundingClientRect();
    }
    if (cuadro) return;
    cuadro = requestAnimationFrame(() => {
      cuadro = 0;
      if (!activo) return;
      const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)), y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      const s = activo.style;
      s.setProperty("--mx", `${x * 100}%`);
      s.setProperty("--my", `${y * 100}%`);
      s.setProperty("--px", `${(0.5 - x) * 3}%`);
      s.setProperty("--py", `${(0.5 - y) * 3}%`);
      if (giro) {
        s.setProperty("--rx", `${(0.5 - y) * giro}deg`);
        s.setProperty("--ry", `${(x - 0.5) * giro}deg`);
      }
    });
  });
  zona.addEventListener("pointerleave", soltar);
  window.addEventListener("scroll", soltar, { passive: true, capture: true });
}
export function esErrorTablaInexistente(error) {
  const t = `${error?.code || ""} ${error?.message || ""}`;
  return /42P01|PGRST20[0-5]|does not exist|schema cache|Could not find/i.test(t);
}
let reportePersonajeId = null;
export function abrirReporte(id, nombre) {
  reportePersonajeId = id;
  document.getElementById("report-personaje").textContent = `Vas a reportar «${nombre}». El equipo de SAIR revisará el reporte y, si incumple las normas, lo retirará de la Comunidad.`;
  document.getElementById("form-report").reset();
  openModal("report-modal");
}
const DOLAR_COP_APROX = 4e3;
let metricasDias = 14;
function fechaCortaMetricas(v) {
  if (!v) return "—";
  const d = new Date(v);
  return isNaN(d) ? "—" : d.toLocaleDateString("es-CO", { day: "numeric", month: "short" });
}
function usdMetricas(v) {
  const n = Number(v) || 0;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: n && n < 1 ? 4 : 2, maximumFractionDigits: n && n < 1 ? 4 : 2 })}`;
}
function copMetricas(v) {
  return `$${Math.round(Number(v) || 0).toLocaleString("es-CO")}`;
}
async function abrirMetricas(dias) {
  if (!isOwner()) return;
  if (dias) metricasDias = dias;
  const cont = document.getElementById("metricas-contenido");
  document.querySelectorAll("#metricas-dias [data-dias]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.dias) === metricasDias)));
  cont.innerHTML = '<p class="reportes-vacio">Cargando métricas…</p>';
  if (!document.getElementById("metricas-modal").classList.contains("visible")) openModal("metricas-modal");
  try {
    const { data, error } = await app.sbClient.rpc("metricas_owner", { p_dias: metricasDias });
    if (error) throw new Error(/SOLO_OWNER/.test(error.message) ? "Solo el Owner puede ver las métricas" : "No se pudieron cargar las métricas");
    const t = data.totales || {}, a = data.activos || {}, dias = data.dias || [], usuarios = data.usuarios || [];
    const tarjeta = (valor, etiqueta, nota = "") => `<div class="met-tarjeta"><strong>${escapeHtml(String(valor))}</strong><span>${escapeHtml(etiqueta)}</span>${nota ? `<small>${escapeHtml(nota)}</small>` : ""}</div>`;
    const sumar = (k) => dias.reduce((s, d) => s + (Number(d[k]) || 0), 0);
    const maxMensajes = Math.max(1, ...dias.map((d) => Number(d.mensajes) || 0));
    cont.innerHTML = `<h3 class="met-titulo">Usuarios</h3>
<div class="met-grid">${tarjeta(t.usuarios ?? 0, "Registrados", `${t.confirmados ?? 0} confirmados`)}${tarjeta(a.d1 ?? 0, "Activos hoy", "últimas 24 h")}${tarjeta(a.d7 ?? 0, "Activos 7 días")}${tarjeta(a.d30 ?? 0, "Activos 30 días")}</div>
<h3 class="met-titulo">Contenido</h3>
<div class="met-grid">${tarjeta(t.personajes ?? 0, "Personajes", `${t.publicos ?? 0} públicos`)}${tarjeta(t.chats ?? 0, "Chats")}${tarjeta((t.mensajes ?? 0).toLocaleString("es-CO"), "Mensajes enviados", "solo los del usuario")}${tarjeta(sumar("registros"), `Registros en ${metricasDias} días`)}</div>
<h3 class="met-titulo">Dinero</h3>
<div class="met-grid">${tarjeta(copMetricas(t.ingresos_cop), "Ingresos", `${t.compras ?? 0} ${t.compras === 1 ? "compra aprobada" : "compras aprobadas"}`)}${tarjeta(usdMetricas(t.costo_api_usd), "Gasto en DeepSeek", `≈ ${copMetricas((Number(t.costo_api_usd) || 0) * DOLAR_COP_APROX)} COP`)}${tarjeta((t.cr_vendidos ?? 0).toLocaleString("es-CO"), "CR vendidos")}${tarjeta((t.cr_pendientes ?? 0).toLocaleString("es-CO"), "CR sin usar", "deuda vigente")}${tarjeta(`${t.regalos ?? 0} / ${t.regalos_limite ?? 10}`, "Regalos de bienvenida", `${(t.cr_regalados ?? 0).toLocaleString("es-CO")} CR regalados`)}${tarjeta(usdMetricas(t.costo_24h_usd), "Gasto en 24 h", "DeepSeek, todas las cuentas")}${tarjeta(t.devueltos ?? 0, "Respuestas devueltas", `costaron ${usdMetricas(t.costo_devueltos_usd)}`)}</div>
<h3 class="met-titulo">Base de datos</h3>
<div class="met-grid">${tarjeta(`${t.db_mb ?? "?"} MB`, "Espacio usado", `de ${t.db_limite_mb ?? 500} MB del plan gratis (${Math.round((Number(t.db_mb) || 0) / (Number(t.db_limite_mb) || 500) * 100)} %)`)}</div>
<h3 class="met-titulo">Día por día <small>(hora de Colombia)</small></h3>
<div class="met-tabla-wrap"><table class="met-tabla"><thead><tr><th>Día</th><th>Registros</th><th>Mensajes</th><th>Chateando</th><th>Personajes</th><th>CR usados</th><th>Gasto API</th></tr></thead><tbody>${dias.map((d) => `<tr><td>${escapeHtml(fechaCortaMetricas(`${d.dia}T12:00:00`))}</td><td>${Number(d.registros) || 0}</td><td><span class="met-barrita" style="--p:${Math.round((Number(d.mensajes) || 0) / maxMensajes * 100)}%"></span>${Number(d.mensajes) || 0}</td><td>${Number(d.chateadores) || 0}</td><td>${Number(d.personajes) || 0}</td><td>${Number(d.cr_usados) || 0}</td><td>${escapeHtml(usdMetricas(d.costo_usd))}</td></tr>`).join("")}</tbody></table></div>
<h3 class="met-titulo">Gasto por usuario</h3>
<div class="met-tabla-wrap"><table class="met-tabla"><thead><tr><th>Usuario</th><th>Gasto API</th><th>CR usados</th><th>Pagó</th><th>Mensajes</th><th>Devueltas</th><th>Último</th></tr></thead><tbody>${usuarios.map((u) => `<tr><td class="met-usuario">${escapeHtml(u.username || "")}</td><td title="≈ ${escapeHtml(copMetricas((Number(u.costo_usd) || 0) * DOLAR_COP_APROX))} COP">${escapeHtml(usdMetricas(u.costo_usd))}</td><td>${Number(u.cr_usados) || 0}</td><td>${escapeHtml(copMetricas(u.pagado_cop))}</td><td>${Number(u.mensajes) || 0}</td><td>${Number(u.devueltos) || 0}</td><td>${escapeHtml(fechaCortaMetricas(u.ultimo_mensaje))}</td></tr>`).join("")}</tbody></table></div>
<p class="met-pie">El gasto en COP es aproximado (dólar a ${copMetricas(DOLAR_COP_APROX)}). El gasto en DeepSeek ya cuenta el precio fuera de hora pico. Actualizado ${escapeHtml(new Date(data.generado_en || Date.now()).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" }))}.</p>`;
  } catch (err) {
    cont.innerHTML = `<p class="reportes-vacio">❌ ${escapeHtml(err.message)}</p>`;
  }
}
async function abrirReportes() {
  if (!isOwner()) return;
  const lista = document.getElementById("reportes-lista");
  lista.innerHTML = '<p class="reportes-vacio">Cargando reportes…</p>';
  openModal("reportes-modal");
  try {
    const { data, error } = await app.sbClient.from("reportes_personajes").select("id,motivo,detalle,creado_en,personaje_id,personajes(nombre,oculto)").order("creado_en", { ascending: false }).limit(200);
    if (error) {
      if (esErrorTablaInexistente(error)) throw new Error("Los reportes no están disponibles en este momento");
      throw new Error(error.message);
    }
    const grupos = /* @__PURE__ */ new Map();
    for (const r of data || []) {
      if (!grupos.has(r.personaje_id)) grupos.set(r.personaje_id, { nombre: r.personajes?.nombre || "(personaje eliminado)", oculto: !!r.personajes?.oculto, reportes: [] });
      grupos.get(r.personaje_id).reportes.push(r);
    }
    if (!grupos.size) {
      lista.innerHTML = '<p class="reportes-vacio">🎉 No hay reportes pendientes</p>';
      return;
    }
    const prioridad = (g) => (g.reportes.some((r) => r.motivo === "normas_ia") ? 1e3 : 0) + (g.oculto ? 500 : 0) + g.reportes.length;
    lista.innerHTML = [...grupos.entries()].sort((a, b) => prioridad(b[1]) - prioridad(a[1])).map(([pid, g]) => `<div class="reporte-item${g.reportes.some((r) => r.motivo === "normas_ia") ? " reporte-ia" : ""}" data-personaje-id="${escapeHtml(pid)}">
<div class="reporte-cabecera"><strong>${escapeHtml(g.nombre)}</strong>${g.oculto ? '<span class="reporte-oculto">Oculto automáticamente</span>' : ""}<span class="reporte-contador">${g.reportes.length} ${g.reportes.length === 1 ? "reporte" : "reportes"}</span></div>
<ul class="reporte-motivos">${g.reportes.slice(0, 5).map((r) => `<li>${escapeHtml(MOTIVOS_REPORTE[r.motivo] || r.motivo)}${r.detalle ? ` — <em>${escapeHtml(r.detalle)}</em>` : ""}</li>`).join("")}${g.reportes.length > 5 ? `<li>…y ${g.reportes.length - 5} más</li>` : ""}</ul>
<div class="reporte-acciones"><button type="button" class="btn btn-danger btn-small" data-accion="retirar">Retirar de la Comunidad</button><button type="button" class="btn btn-ghost btn-small" data-accion="descartar">${g.oculto ? "Descartar y volver a mostrar" : "Descartar"}</button></div>
</div>`).join("");
  } catch (err) {
    lista.innerHTML = `<p class="reportes-vacio">⚠️ ${escapeHtml(err.message)}</p>`;
  }
}
export async function renderAnuncios() {
  const container = document.getElementById("characters-container");
  if (CACHE.anuncios && changelogSAIR) pintarNovedadesSeccion(CACHE.anuncios, changelogSAIR);
  else container.innerHTML = '<div class="nv s6" aria-busy="true"><h1>Cargando novedades…</h1></div>';
  if (LOADING.anuncios || isCacheValid("anuncios") && CACHE.anuncios && changelogSAIR) return;
  LOADING.anuncios = true;
  try {
    const [avisos, versiones] = await Promise.allSettled([fetchWithRetry(() => listarAnuncios()), cargarChangelogSAIR()]);
    if (avisos.status === "fulfilled") {
      CACHE.anuncios = avisos.value;
      CACHE.cacheTime.anuncios = Date.now();
    }
    if (app.currentView !== "announcements") return;
    if (avisos.status === "rejected" && versiones.status === "rejected") container.innerHTML = '<div class="nv s6"><h1>No se pudieron cargar las novedades</h1><p class="nv-nada">Revisa tu conexión y vuelve a intentarlo.</p><button type="button" class="s6-bot" data-sair-accion="reintentar-anuncios">Reintentar</button></div>';
    else pintarNovedadesSeccion(CACHE.anuncios || [], versiones.value || []);
  } finally {
    LOADING.anuncios = false;
  }
}
const NOVEDADES_A_LA_VISTA = 8, DIAS_AVISO_RECIENTE = 21;
function datosPerfilPropio() {
  return { user_id: app.currentUser?.id, username: app.userUsername, descripcion: app.userDescription, avatar_url: app.userAvatarUrl, fondo_url: app.userBackgroundUrl, avatar_pos_x: app.userAvatarPos?.x, avatar_pos_y: app.userAvatarPos?.y, fondo_pos_x: app.userBackgroundPos?.x, fondo_pos_y: app.userBackgroundPos?.y, rol: app.userRole || "user" };
}
async function cargarAutoresAnuncios(ids) {
  const autores = {};
  const otros = ids.filter((id) => id !== app.currentUser?.id);
  if (ids.includes(app.currentUser?.id) && app.userUsername) autores[app.currentUser.id] = datosPerfilPropio();
  if (!otros.length) return autores;
  const nombres = await obtenerUsernamesBatch(otros);
  await Promise.all(otros.map(async (id) => {
    const username = nombres[id];
    if (!username) return;
    autores[id] = { username };
    try {
      const { data } = await app.sbClient.rpc("buscar_usuarios", { p_busqueda: username });
      const u = (data || []).find((x) => x.user_id === id);
      if (u) autores[id] = u;
    } catch {
    }
  }));
  return autores;
}
export function tiempoRelativoAnuncio(iso) {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 6e4);
  if (!(min >= 0)) return formatDate(iso);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return d === 1 ? "ayer" : `hace ${d} días`;
  return formatDate(iso);
}
function htmlAvisoNovedades(a) {
  return `<article class="nv-aviso" data-id="${escapeHtml(a.id)}"><h2>${escapeHtml(a.titulo)}</h2><p>${escapeHtml(a.contenido)}</p><footer><button type="button" class="nv-autor" data-user-id="${escapeHtml(a.user_id)}" disabled>SAIR</button><time datetime="${escapeHtml(a.creado_en)}" title="${escapeHtml(formatDate(a.creado_en))}">${escapeHtml(tiempoRelativoAnuncio(a.creado_en))}</time>${isOwner() ? `<button type="button" class="nv-borrar" data-id="${escapeHtml(a.id)}">Eliminar</button>` : ""}</footer></article>`;
}
function pintarNovedadesSeccion(avisos, versiones) {
  const container = document.getElementById("characters-container"), limite = Date.now() - DIAS_AVISO_RECIENTE * 864e5;
  const recientes = avisos.filter((a) => new Date(a.creado_en).getTime() >= limite), viejos = avisos.filter((a) => !recientes.includes(a));
  const [ultima, ...anteriores] = versiones;
  const publicar = isOwner() ? '<details class="s6-det nv-publicar"><summary>Publicar un aviso</summary><form id="form-anuncio"><input type="text" id="anuncio-titulo" placeholder="Título" aria-label="Título del aviso" required maxlength="100"><textarea id="anuncio-contenido" placeholder="¿Qué quieres contarle a la comunidad?" aria-label="Texto del aviso" required maxlength="2000" rows="4"></textarea><button type="submit" class="s6-bot">Publicar aviso</button></form></details>' : "";
  const plegada = (v, i) => `<details class="s6-det"${i >= NOVEDADES_A_LA_VISTA ? " hidden" : ""}><summary><b>SAIR ${escapeHtml(v.version)}</b><span>${escapeHtml(fechaNovedad(v.fecha))}</span></summary>${cuerpoVersionNovedad(v)}</details>`;
  container.innerHTML = `<div class="nv s6">${publicar}${recientes.map(htmlAvisoNovedades).join("")}${ultima ? `<section class="nv-ultima"><h1>SAIR ${escapeHtml(ultima.version)}</h1><time datetime="${escapeHtml(ultima.fecha)}">${escapeHtml(fechaNovedad(ultima.fecha))}</time>${cuerpoVersionNovedad(ultima)}</section>` : ""}<div class="nv-dc"><p><b>¿Ideas o problemas?</b>En el Discord te leemos, y ahí avisamos primero de los drops.</p><a class="s6-sec" href="https://discord.gg/yFVjc4E9jr" target="_blank" rel="noopener">Entrar al Discord</a></div><div class="nv-lista">${anteriores.map(plegada).join("")}${viejos.length ? `<details class="s6-det"><summary><b>Avisos anteriores</b><span>${viejos.length}</span></summary>${viejos.map(htmlAvisoNovedades).join("")}</details>` : ""}</div>${anteriores.length > NOVEDADES_A_LA_VISTA ? `<button type="button" class="s6-sec nv-todas">Ver las ${anteriores.length} versiones anteriores</button>` : ""}</div>`;
  const vista = container.firstElementChild;
  cargarAutoresAnuncios([...new Set(avisos.map((a) => a.user_id))]).then((autores) => vista.querySelectorAll(".nv-autor").forEach((btn) => {
    const nombre = autores[btn.dataset.userId]?.username;
    if (!nombre) return;
    btn.dataset.username = nombre;
    btn.disabled = false;
    btn.textContent = nombre;
    btn.setAttribute("aria-label", `Ver el perfil de ${nombre}`);
  })).catch(() => {});
}
function olvidarCacheAnuncios() {
  CACHE.anuncios = null;
  CACHE.cacheTime.anuncios = 0;
}
export async function abrirEditorPersonaje(id = null) {
  const form = document.getElementById("form-personaje");
  form.reset();
  form.querySelectorAll(".cre-ficha").forEach((f) => f.open = false);
  cerrarIdeaIA();
  verSaludo(false);
  form.querySelectorAll(".recien").forEach((el) => el.classList.remove("recien"));
  document.getElementById("ai-completar-status").textContent = "";
  document.getElementById("avatar-preview-container").classList.remove("falta");
  document.getElementById("avatar-remove").click();
  document.getElementById("char-id").value = "";
  marcarEtiquetasEditor([]);
  actualizarDisponibilidadEtiquetas();
  if (id) {
    document.getElementById("character-modal-title").textContent = "Editar personaje";
    document.getElementById("btn-crear-personaje").textContent = "Guardar cambios";
    try {
      const p = await obtenerPersonaje(id);
      document.getElementById("char-id").value = p.id;
      document.getElementById("char-nombre").value = p.nombre;
      document.getElementById("char-desc").value = p.descripcion_corta || "";
      document.getElementById("char-publico").checked = !!p.publico;
      marcarEtiquetasEditor(p.tags);
      const parsed = parsearSystemPrompt(p.system_prompt);
      document.getElementById("char-personalidad").value = parsed.personalidad;
      document.getElementById("char-escenario").value = parsed.escenario;
      document.getElementById("char-ejemplos").value = parsed.ejemplos;
      document.getElementById("char-saludo").value = p.saludo || "";
      marcarIntensidad(normalizarIntensidad(p.intensidad || parsed.intensidad || "suave"));
      setAvatarForEdit(p.avatar_url);
      setAuraColorUI(colorAuraDe(p));
    } catch (err) {
      showToast(err.message, "error");
      return;
    }
  } else {
    document.getElementById("character-modal-title").textContent = "Crear personaje";
    document.getElementById("btn-crear-personaje").textContent = "Crear personaje";
    setAuraColorUI(AURA_COLORS[0]);
    marcarIntensidad("suave");
  }
  actualizarBotonGenerarIA();
  actualizarVistaPersonaje();
  openModal("character-modal");
  subirCreador(false);
}
export function parsearSystemPrompt(sp) {
  const result = { personalidad: "", escenario: "", ejemplos: "", themeColor: "#ff4d8f", intensidad: "suave" };
  if (!sp) return result;
  const secciones = sp.split(/\n\[(?=[^\]]+\])/);
  for (const sec of secciones) {
    if (sec.startsWith("Personalidad de")) result.personalidad = sec.replace(/^(?:\[?Personalidad de[^\]\n]*\][ \t]*\n?)+/, "").trim();
    else if (sec.startsWith("Escenario]")) result.escenario = sec.replace(/^(?:\[?Escenario\][ \t]*\n?)+/, "").trim();
    else if (sec.startsWith("Ejemplos de diálogo")) result.ejemplos = sec.replace(/^(?:\[?Ejemplos de diálogo[^\]\n]*\][ \t]*\n?)+/, "").trim();
    else if (sec.startsWith("ConfiguracionTema]")) result.themeColor = sec.replace(/^ConfiguracionTema\]\n?/, "").trim();
    else if (sec.startsWith("ConfiguracionIntensidad]")) result.intensidad = sec.replace(/^ConfiguracionIntensidad\]\n?/, "").trim();
  }
  return result;
}
function marcarIntensidad(valor) {
  document.getElementById("char-intensidad").value = valor;
  document.querySelectorAll("#intensity-picker button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === valor)));
}
function subirCreador(suave = true) {
  const behavior = suave && animacionesCompletas() ? "smooth" : "instant";
  for (const el of [document.querySelector("#character-modal .modal"), document.getElementById("cre-cuerpo")]) el.scrollTo({ top: 0, behavior });
}
function faltantesPersonaje() {
  return [
    { id: "avatar-preview-container", texto: "la foto", ok: !!avatarData.original },
    { id: "char-nombre", texto: "el nombre", ok: !!valorCampoPersonaje("char-nombre") },
    { id: "char-saludo", texto: "su primer mensaje", ok: !!valorCampoPersonaje("char-saludo") }
  ].filter((c) => !c.ok);
}
function irACampoPersonaje(id) {
  if (id === "char-saludo") verSaludo(false);
  const el = document.getElementById(id);
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "center", behavior: animacionesCompletas() ? "smooth" : "auto" });
}
function avisarFaltaFotoPersonaje() {
  const cont = document.getElementById("avatar-preview-container");
  cont.classList.remove("falta");
  void cont.offsetWidth;
  cont.classList.add("falta");
  showToast("Elige una foto para tu personaje", "error");
  irACampoPersonaje(cont.id);
}
function verSaludo(ver) {
  const escena = document.getElementById("cre-escena");
  document.getElementById("char-saludo").hidden = ver;
  escena.hidden = !ver;
  document.querySelectorAll("[data-saludo]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.saludo === "ver") === ver)));
  if (ver) pintarEscenaSaludo();
}
function pintarEscenaSaludo() {
  const nombre = valorCampoPersonaje("char-nombre") || "Tu personaje", saludo = valorCampoPersonaje("char-saludo"), foto = sanitizeImageUrl(avatarData.original);
  document.getElementById("cre-escena").innerHTML = `<span class="cre-escena-foto" aria-hidden="true">${foto ? `<img src="${escapeHtml(foto)}" alt="">` : escapeHtml(nombre.charAt(0).toUpperCase())}</span><span class="cre-escena-nombre">${escapeHtml(nombre)}</span>${saludo ? renderMarkdown(saludo) : '<span class="cre-escena-nada">Todavía no hay nada escrito. Toca «Escribir» y dale su primera frase.</span>'}`;
}
function repararJSONDeIA(s) {
  let out = "", enTexto = false, escape = false;
  for (const ch of s) {
    if (enTexto) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') enTexto = false;
      else if (ch === "\n") {
        out += "\\n";
        continue;
      } else if (ch === "\r") continue;
      else if (ch === "\t") {
        out += "\\t";
        continue;
      }
    } else if (ch === '"') enTexto = true;
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}
export function extraerJSONDeTexto(texto) {
  const limpiado = String(texto || "").trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const bloque = (limpiado.match(/\{[\s\S]*\}/) || [limpiado])[0];
  for (const candidato of [limpiado, bloque, repararJSONDeIA(bloque)]) {
    try {
      return JSON.parse(candidato);
    } catch {
    }
  }
  throw new Error("La IA devolvió una respuesta incompleta. Prueba de nuevo.");
}
const NOMBRES_AURA = ["Rosa", "Azul", "Morado", "Verde", "Naranja", "Amarillo"];
function setAuraColorUI(valor, conservar = false) {
  const color = colorHexValido(valor), cont = document.getElementById("cre-aura"), tonos = [...AURA_COLORS];
  if (!tonos.includes(color)) tonos.push(color);
  document.getElementById("char-color").value = color;
  document.querySelector("#character-modal .modal").style.setProperty("--aura", color);
  if (conservar) {
    cont.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.color === color)));
    return;
  }
  cont.innerHTML = tonos.map((c, i) => `<button type="button" data-color="${c}" style="--tono:${c}" aria-pressed="${c === color}" title="${NOMBRES_AURA[i] || "Su color original"}" aria-label="${NOMBRES_AURA[i] || "Su color original"}"></button>`).join("");
}
function guiaCamposPersonajeIA() {
  return `Cómo se escribe cada campo. La app ya le da a la IA del chat las reglas del rol: dentro de los campos no pongas instrucciones para la IA, ni nombres de apartados («Contradicción:», «Cómo habla:»), ni aclaraciones sobre estas reglas.
- "descripcion_corta": una frase para la tarjeta, de 200 caracteres como máximo, con el gancho del personaje.
- "personalidad": 4 párrafos cortos en prosa y en tercera persona, entre 900 y 2500 caracteres en total. Quien chatea es {{user}} también aquí y en el escenario, nunca «tú» ni «tu casa». Los cuatro párrafos, sin títulos: primero, su edad (siempre 18 años o más, aunque esté en el colegio, salvo que el usuario haya escrito otra y no haya nada de romance), su aspecto en una frase y a qué se dedica; segundo, cómo es, con rasgos concretos que se noten en un chat (qué hace cuando se enoja, con qué bromea, qué evita) en vez de adjetivos sueltos, y algo en lo que no es lo que aparenta; tercero, qué quiere, qué le da miedo y qué relación tiene con {{user}}; cuarto, cómo habla (ritmo, humor, confianza) con 2 frases suyas entre «» que solo podría decir este personaje. La voz sale de quién es: no le pongas a todos «o sea», «bueno», «oye» ni titubeos; solo titubea quien es tímido, y muchos personajes no tienen muletilla. Nada de coletillas como «¿eh?» o «¿no?».
- "escenario": un párrafo corto, de 700 caracteres como máximo: dónde y cuándo empieza, qué está pasando y qué tiene pendiente con {{user}}.
- "ejemplos": 3 intercambios cortos que pasan OTRO día, en momentos cotidianos (comer, un favor, una broma, un plan), sin mencionar el conflicto del saludo ni del escenario: enseñan cómo habla, no qué pasa después. Una intervención por línea: {{user}}: … y en la línea siguiente {{char}}: *acción corta* diálogo. Escribe {{char}} tal cual, no su nombre. Si la ficha es de varios personajes, cada uno lleva su propia línea con su nombre en vez de {{char}}. Cada respuesta muestra un ánimo distinto y termina en una acción o en una frase dicha, no en una pregunta.
- "etiquetas": de 1 a 3 claves de esta lista, tal cual: ${Object.keys(ETIQUETAS_PERSONAJE).join(", ")}.
- "color": el que mejor le quede de estos hex exactos: ${AURA_COLORS.join(", ")}.
Diálogos naturales, como habla la gente: frases claras, sin sentencias de película ni comparaciones rebuscadas.
IDIOMA, en todos los campos, también en la narración: español de Latinoamérica, tratando de «tú», como lo escribiría alguien de Colombia o México. Nada de España ni de voseo:
- Pasado simple: «no dormí bien», «llegó tarde», «me cayó mal»; no «no he dormido bien», «ha llegado tarde», «me ha sentado mal».
- Plural con «ustedes»: «¿qué hacen?», «ustedes son»; no «¿qué hacéis?», «sois», «os», «vuestro».
- «está bien» o «bueno», no «vale»; «agarrar» o «tomar», no «coger»; «celular», no «móvil»; «computadora», no «ordenador»; «apartamento», no «piso»; «enojarse», no «enfadarse» ni «cabrearse»; «lugar», no «sitio»; «qué aburrido», no «qué rollo»; «me quedó horrible», no «está fatal»; «no te lo voy a mostrar», no «no pienso enseñártelo». Tampoco «tío», «pillar», «molar», «majo», «guay», «currar», «borde» ni «venga».
Si lo que escribió el usuario trae palabras de España, conserva sus datos pero no imites ese vocabulario. La única excepción es que pida expresamente un personaje de España.
Nada de contenido sexual explícito.`;
}
function cierrePeticionPersonajeIA(claves) {
  return `\n\n---\nResponde solo con el JSON, con las ${claves.length} claves y ninguna vacía: ${claves.join(", ")}. Dentro de los textos usa «» en vez de comillas dobles. Antes de escribir cada frase, piensa cómo la diría alguien de Latinoamérica (pasado simple, «ustedes», sin «vale»).`;
}
function textoCampoIA(valor) {
  if (Array.isArray(valor)) return valor.map(textoCampoIA).filter(Boolean).join("\n");
  if (valor && typeof valor === "object") return Object.entries(valor).map(([k, v]) => `${k}: ${textoCampoIA(v)}`).join("\n");
  return String(valor ?? "").replace(/(?:[\\]r)?[\\]n/g, "\n").replace(/\\"/g, '"').replace(/([.…!?»])"$/, "$1").replace(/\n{3,}/g, "\n\n").trim();
}
function recortarCampoIA(texto, max) {
  if (texto.length <= max) return texto;
  const corte = texto.slice(0, max), fin = Math.max(...[". ", ".\n", "! ", "? ", "* ", "» ", "\n"].map((f) => corte.lastIndexOf(f)));
  return (fin > max * 0.6 ? corte.slice(0, fin + 1) : corte).trim();
}
function limpiarPersonajeIA(res, pedido, nombre) {
  if (!res || typeof res !== "object" || Array.isArray(res)) throw new Error("La IA devolvió una respuesta incompleta. Prueba de nuevo.");
  const latino = pideEspanolDeEspana(pedido) ? (t) => t : latinizarTexto;
  const out = { ...res };
  for (const k of ["nombre", "descripcion_corta", "personalidad", "saludo", "escenario", "ejemplos"]) out[k] = latino(textoCampoIA(res[k]));
  if (typeof res.etiquetas === "string") out.etiquetas = res.etiquetas.split(/[,;\n]/).map((t) => t.trim()).filter(Boolean);
  const quien = String(nombre || out.nombre || "").trim().toLowerCase();
  if (quien) out.ejemplos = out.ejemplos.split("\n").map((l) => {
    const i = l.indexOf(":");
    return i > 0 && l.slice(0, i).trim().toLowerCase() === quien ? `{{char}}${l.slice(i)}` : l;
  }).join("\n");
  out.ejemplos = out.ejemplos.replace(/^\{\{char\}\}:\s*(?=\p{Lu}[\p{L} ]{1,30}:\s)/gmu, "");
  return out;
}
async function pedirPersonajeIA(systemPrompt, contenido) {
  let texto;
  if (usaCR()) {
    ({ texto } = await peticionCRTexto({ systemPrompt, contenido, accion: "generar_personaje" }));
  } else {
    const body = { system_instruction: { parts: [{ text: systemPrompt }] }, contents: [{ role: "user", parts: [{ text: contenido }] }], safetySettings: getSafetySettings("mediana"), generationConfig: { temperature: 1, topP: 0.95, topK: 40, maxOutputTokens: 8192 } };
    const response = await fetch(geminiUrl(getSummaryModel(), false), { method: "POST", headers: geminiHeaders(getGeminiKey()), body: JSON.stringify(body) });
    if (!response.ok) {
      const errText = await response.text();
      let msg = `Error al generar (${response.status})`;
      try {
        const errJson = JSON.parse(errText);
        if (errJson.error?.message) msg = errJson.error.message;
      } catch {
      }
      throw new Error(msg);
    }
    const data = await response.json();
    anotarUsoUnico(data.usageMetadata);
    texto = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!texto && data.promptFeedback?.blockReason) throw new Error(`Generación bloqueada (${data.promptFeedback.blockReason}). Prueba con otra idea.`);
  }
  if (!texto) throw new Error("No se pudo generar el personaje");
  return extraerJSONDeTexto(texto);
}
function marcarRecien(el, orden) {
  el.classList.remove("recien");
  void el.offsetWidth;
  el.style.setProperty("--i", orden);
  el.classList.add("recien");
  const ficha = el.parentElement.closest(".cre-ficha");
  if (ficha) marcarRecien(ficha, orden);
}
function aplicarCamposPersonajeIA(res, soloVacios) {
  let cambios = 0;
  const poner = (id, valor, max) => {
    const el = document.getElementById(id), v = recortarCampoIA(String(valor || "").trim(), max);
    if (!el || !v || soloVacios && el.value.trim()) return;
    el.value = v;
    marcarRecien(el, cambios + 1);
    cambios++;
  };
  poner("char-desc", res.descripcion_corta, 200);
  poner("char-personalidad", res.personalidad, 3e3);
  poner("char-escenario", res.escenario, 2e3);
  poner("char-ejemplos", res.ejemplos, 4e3);
  const etiquetas = normalizarEtiquetas(res.etiquetas);
  if (etiquetas.length && (!soloVacios || !etiquetasSeleccionadas().length)) {
    marcarEtiquetasEditor(etiquetas);
    marcarRecien(document.getElementById("char-etiquetas-grupo"), cambios + 1);
    cambios++;
  }
  const color = String(res.color || "").toLowerCase();
  if (AURA_COLORS.includes(color) && (!soloVacios || document.getElementById("char-color").value === AURA_COLORS[0])) setAuraColorUI(color, true);
  return cambios;
}
async function generarPersonajeConIA() {
  const idea = document.getElementById("ai-idea").value.trim();
  const statusEl = document.getElementById("ai-status");
  if (!idea) {
    showToast("Escribe una idea para tu personaje", "error");
    return;
  }
  if (!exigirIA()) return;
  const genBtn = document.getElementById("btn-ai-generar");
  genBtn.disabled = true;
  genBtn.textContent = "Generando…";
  statusEl.textContent = "Pensando tu personaje…";
  formularioPersonaje.classList.add("pensando");
  try {
    const claves = ["nombre", "descripcion_corta", "personalidad", "saludo", "escenario", "ejemplos", "etiquetas", "color"];
    const systemPrompt = `Creas personajes para una app de rol por chat en español latinoamericano. A partir de la idea del usuario, escribe un personaje con chispa, coherente y con una voz que no se confunda con la de otro.
RESPETA todos los datos que dé el usuario (nombre, apariencia, edad, historia, relaciones, forma de hablar, lugar, gustos…) sin contradecirlos ni suavizarlos; inventa solo lo que falte.
Devuelve EXCLUSIVAMENTE un objeto JSON válido, sin markdown ni texto adicional, con EXACTAMENTE estas claves: {"nombre":"…","descripcion_corta":"…","personalidad":"…","saludo":"…","escenario":"…","ejemplos":"…","etiquetas":["…"],"color":"…"}
- "nombre": solo el nombre, como lo llamaría la gente, sin apodos ni descripción detrás. Si son varios, sus nombres («Ana y Sofía») o el del grupo. Máximo 60 caracteres.
- "saludo": es lo más importante, porque es el primer mensaje de cada chat. De 50 a 130 palabras: la primera escena, con la narración entre *asteriscos* en tercera persona que le habla a {{user}} de «tú» (por ejemplo: *Cierra la puerta y te mira de reojo*), los diálogos sin comillas, una emoción que se note y un final que dé ganas de contestar: algo que pasa, que te pide o que te toca decidir. Si termina en pregunta, que sea corta y natural. Si hablan varios, cada uno en su línea: «Nombre: *acción* diálogo». No hables ni decidas por {{user}}.
${guiaCamposPersonajeIA()}`;
    const res = limpiarPersonajeIA(await pedirPersonajeIA(systemPrompt, `Idea: ${idea}${cierrePeticionPersonajeIA(claves)}`), idea);
    const nombre = res.nombre.slice(0, 60).trim();
    if (!nombre || !res.saludo) throw new Error("La IA devolvió el personaje incompleto. Prueba de nuevo.");
    document.getElementById("char-nombre").value = nombre;
    document.getElementById("char-saludo").value = recortarCampoIA(res.saludo, 2e3);
    verSaludo(false);
    marcarRecien(document.getElementById("char-nombre"), 0);
    marcarRecien(document.getElementById("char-saludo"), 2);
    aplicarCamposPersonajeIA(res, false);
    actualizarVistaPersonaje();
    cerrarIdeaIA(false);
    showToast(avatarData.original ? "✅ Listo. Cambia lo que quieras" : "✅ Listo. Ahora elígele una foto");
    subirCreador();
  } catch (err) {
    statusEl.textContent = "";
    showToast(`❌ ${err.message}`, "error");
  } finally {
    genBtn.disabled = false;
    formularioPersonaje.classList.remove("pensando");
    actualizarBotonGenerarIA();
  }
}
async function completarPersonajeDesdeSaludo() {
  const nombre = valorCampoPersonaje("char-nombre"), saludo = valorCampoPersonaje("char-saludo");
  const statusEl = document.getElementById("ai-completar-status"), btn = document.getElementById("btn-ai-completar");
  if (!nombre || !saludo) {
    showToast("Primero escribe el nombre y el saludo inicial", "error");
    irACampoPersonaje(nombre ? "char-saludo" : "char-nombre");
    return;
  }
  const campos = ["char-desc", "char-personalidad", "char-escenario", "char-ejemplos"];
  let soloVacios = true;
  if (campos.every((id) => valorCampoPersonaje(id)) && etiquetasSeleccionadas().length) {
    const ok = await confirmarSAIR("¿Reescribir los detalles?", "Ya llenaste todos los detalles avanzados. La IA va a reemplazar la descripción, la personalidad, el escenario, los ejemplos y las etiquetas.", { aceptar: "Reescribir" });
    if (!ok) return;
    soloVacios = false;
  }
  if (!exigirIA()) return;
  btn.disabled = true;
  btn.textContent = "Completando…";
  statusEl.textContent = "Leyendo el saludo…";
  formularioPersonaje.classList.add("pensando");
  try {
    const claves = ["descripcion_corta", "personalidad", "escenario", "ejemplos", "etiquetas", "color"];
    const systemPrompt = `Completas fichas de personajes para una app de rol por chat en español latinoamericano. Te paso el nombre, el saludo inicial y lo que el usuario ya escribió.
Deduce del saludo quién es: su carácter, cómo habla, el lugar, la situación y su relación con {{user}}. Lo que dice el saludo y lo ya escrito es un hecho: no lo contradigas, no lo suavices y no lo copies palabra por palabra. Inventa solo lo que falte y que encaje con esa escena; si el saludo deja algo en misterio, no lo resuelvas. Si el nombre es el de un grupo, un lugar o una historia, la ficha trata de las personas que aparecen en el saludo, con sus nombres.
Devuelve EXCLUSIVAMENTE un objeto JSON válido, sin markdown ni texto adicional, con EXACTAMENTE estas claves: {"descripcion_corta":"…","personalidad":"…","escenario":"…","ejemplos":"…","etiquetas":["…"],"color":"…"}
${guiaCamposPersonajeIA()}`;
    const yaEscrito = [["Descripción corta", "char-desc"], ["Personalidad", "char-personalidad"], ["Escenario", "char-escenario"], ["Ejemplos de diálogo", "char-ejemplos"]].filter(([, id]) => soloVacios && valorCampoPersonaje(id)).map(([t, id]) => `${t}:\n${valorCampoPersonaje(id)}`);
    const contenido = [`Nombre: ${nombre}`, `Saludo inicial:\n${saludo}`, yaEscrito.length ? `Lo que el usuario ya escribió (respétalo):\n${yaEscrito.join("\n\n")}` : ""].filter(Boolean).join("\n\n");
    const res = limpiarPersonajeIA(await pedirPersonajeIA(systemPrompt, contenido + cierrePeticionPersonajeIA(claves)), contenido, nombre);
    const cambios = aplicarCamposPersonajeIA(res, soloVacios);
    actualizarVistaPersonaje();
    statusEl.textContent = cambios ? "Listo. Revisa los detalles y cambia lo que quieras." : "No había nada vacío para completar.";
    if (cambios) showToast("✅ Detalles completados con IA");
  } catch (err) {
    statusEl.textContent = "";
    showToast(`❌ ${err.message}`, "error");
  } finally {
    btn.disabled = false;
    formularioPersonaje.classList.remove("pensando");
    actualizarBotonGenerarIA();
  }
}
export function actualizarBotonGenerarIA() {
  const btn = document.getElementById("btn-ai-generar"), completar = document.getElementById("btn-ai-completar");
  const cr = usaCR(), gemini = !cr && !!getGeminiKey();
  const titulo = cr ? `Usa ${CR_COSTOS.generar_personaje} Créditos de Rol (${CR_MODELOS[modeloCR()]})` : gemini ? "Usa tu API Key de Gemini, no gasta Créditos de Rol" : "";
  if (btn && !btn.disabled) {
    btn.textContent = cr ? `Generar por ${CR_COSTOS.generar_personaje} CR` : gemini ? "Generar con Gemini" : "Generar";
    btn.title = titulo;
  }
  if (completar && !completar.disabled) {
    completar.textContent = cr ? `Completar por ${CR_COSTOS.generar_personaje} CR` : "Completar";
    completar.title = titulo;
  }
}
function cerrarIdeaIA(borrar = true) {
  document.getElementById("ai-assistant").classList.add("hidden");
  document.getElementById("btn-ai-crear").setAttribute("aria-expanded", "false");
  document.getElementById("ai-status").textContent = "";
  if (borrar) document.getElementById("ai-idea").value = "";
  actualizarContadorIdeaIA();
}
function actualizarContadorIdeaIA() {
  const el = document.getElementById("ai-idea"), c = document.getElementById("ai-idea-count");
  if (el && c) c.textContent = `${el.value.length} / ${el.maxLength}`;
}
const CHAR_DETALLES = {
  personalidad: () => valorCampoPersonaje("char-personalidad"),
  escenario: () => valorCampoPersonaje("char-escenario"),
  ejemplos: () => valorCampoPersonaje("char-ejemplos"),
  etiquetas: () => etiquetasSeleccionadas().map((k) => ETIQUETAS_PERSONAJE[k]).join("  "),
  filtros: () => {
    const b = document.querySelector('#intensity-picker [aria-pressed="true"]');
    return b && b.dataset.value !== "suave" ? b.textContent : "";
  }
};
function pintarFichasPersonaje() {
  document.querySelectorAll(".cre-ficha").forEach((f) => {
    const texto = CHAR_DETALLES[f.dataset.detalle]().slice(0, 160).replace(/\s+/g, " "), previa = f.querySelector("small");
    f.classList.toggle("llena", !!texto);
    const mostrar = texto || previa.dataset.vacio;
    if (previa.textContent !== mostrar) previa.textContent = mostrar;
  });
}
let vistaPersonajeFrame = 0;
function valorCampoPersonaje(id) {
  return (document.getElementById(id)?.value || "").trim();
}
export function actualizarVistaPersonaje() {
  cancelAnimationFrame(vistaPersonajeFrame);
  vistaPersonajeFrame = requestAnimationFrame(pintarVistaPersonaje);
}
function pintarVistaPersonaje() {
  const nombre = valorCampoPersonaje("char-nombre"), tieneFoto = !!avatarData.original, falta = faltantesPersonaje().map((c) => c.texto);
  document.getElementById("cre-inicial").textContent = (nombre || "?").charAt(0).toUpperCase();
  document.getElementById("cre-elegir-texto").textContent = tieneFoto ? "Cambiar foto" : "Elegir foto";
  if (tieneFoto) avatarContainer.classList.remove("falta");
  formularioPersonaje.classList.toggle("lista", !falta.length);
  const aviso = !falta.length ? "Todo listo" : `Falta${falta.length > 1 ? "n" : ""} ${falta.length > 1 ? `${falta.slice(0, -1).join(", ")} y ` : ""}${falta.at(-1)}`;
  const avisoEl = document.getElementById("cre-falta");
  if (avisoEl.textContent !== aviso) avisoEl.textContent = aviso;
  pintarFichasPersonaje();
  if (!document.getElementById("cre-escena").hidden) pintarEscenaSaludo();
  document.querySelectorAll("#form-personaje .cre-cuenta[data-para]").forEach((c) => {
    const campo = document.getElementById(c.dataset.para), n = campo.value.length;
    c.textContent = n ? `${n} / ${campo.maxLength}` : "";
    c.classList.toggle("cerca", n > campo.maxLength * 0.9);
  });
}
function insertarEnEjemplos(texto) {
  const ta = document.getElementById("char-ejemplos");
  if (!ta) return;
  const ini = ta.selectionStart ?? ta.value.length, fin = ta.selectionEnd ?? ta.value.length;
  const antes = ta.value.slice(0, ini), salto = texto.startsWith("{{") && antes && !antes.endsWith("\n") ? "\n" : "";
  ta.setRangeText(salto + texto, ini, fin, "end");
  ta.focus();
}
const formularioPersonaje = document.getElementById("form-personaje");
let friendsSearchTimer = null;
function mostrarPerfilPublico(user) {
  const cover = document.getElementById("public-profile-cover"), avatar = document.getElementById("public-profile-avatar"), name = document.getElementById("public-profile-name"), role = document.getElementById("public-profile-role"), description = document.getElementById("public-profile-description"), safeAvatar = sanitizeImageUrl(user.avatar_url), safeCover = sanitizeImageUrl(user.fondo_url), initial = (user.username || "U").charAt(0).toUpperCase();
  name.textContent = user.username || "Usuario";
  const rolVisible = { owner: "Owner", admin: "Admin" }[user.rol] || "";
  role.textContent = rolVisible;
  role.hidden = !rolVisible;
  description.textContent = user.descripcion || "Todavía no escribió una descripción.";
  description.className = `public-profile-description${user.descripcion ? "" : " public-profile-empty"}`;
  avatar.innerHTML = safeAvatar ? `<img src="${safeAvatar.replace(/"/g, "&quot;")}" alt="">` : initial;
  avatar.style.transform = "none";
  if (safeAvatar) avatar.querySelector("img").style.objectPosition = `${posImagen(user.avatar_pos_x)}% ${posImagen(user.avatar_pos_y)}%`;
  cover.style.backgroundImage = safeCover ? `url("${safeCover.replace(/"/g, "%22")}")` : "";
  cover.style.backgroundPosition = `${posImagen(user.fondo_pos_x)}% ${posImagen(user.fondo_pos_y)}%`;
  cargarPersonajesDePerfil(user);
  openModal("public-profile-modal");
}
let perfilPersonajesTurno = 0;
async function cargarPersonajesDePerfil(user) {
  const sec = document.getElementById("public-profile-personajes"), cont = document.getElementById("public-profile-pjs");
  if (!sec || !cont) return;
  const turno = ++perfilPersonajesTurno;
  sec.hidden = true;
  cont.innerHTML = "";
  if (!user?.user_id) return;
  try {
    const { data, error } = await app.sbClient.from("personajes").select("id,nombre,avatar_url,theme_color,descripcion_corta").eq("user_id", user.user_id).eq("publico", true).eq("oculto", false).order("likes_count", { ascending: false }).limit(12);
    if (error || turno !== perfilPersonajesTurno || !data?.length) return;
    document.getElementById("public-profile-personajes-titulo").textContent = data.length === 1 ? "Su personaje" : `Sus personajes (${data.length}${data.length === 12 ? "+" : ""})`;
    cont.innerHTML = data.map((p) => {
      const img = sanitizeImageUrl(p.avatar_url), nombre = escapeHtml(p.nombre || "Personaje");
      return `<button type="button" class="public-profile-pj" data-id="${escapeHtml(p.id)}" style="--c:${sanitizeThemeColor(p.theme_color || "#a855f7")}" title="Chatear con ${nombre}"><span class="public-profile-pj-av">${img ? `<img src="${img.replace(/"/g, "&quot;")}" alt="" loading="lazy">` : escapeHtml(nombre.charAt(0))}</span><span class="public-profile-pj-nombre">${nombre}</span></button>`;
    }).join("");
    sec.hidden = false;
  } catch {
  }
}
export async function abrirPerfilBuscado(username) {
  try {
    const { data, error } = await app.sbClient.rpc("buscar_usuarios", { p_busqueda: username });
    if (error) throw error;
    const user = (data || []).find((item) => item.username === username) || (username === app.userUsername ? datosPerfilPropio() : data?.[0]);
    if (user) mostrarPerfilPublico(user);
  } catch (err) {
    const { data, error } = await app.sbClient.from("perfiles").select("user_id,username,descripcion,avatar_url,fondo_url,avatar_pos_x,avatar_pos_y,fondo_pos_x,fondo_pos_y").eq("username", username).maybeSingle();
    if (!error && data) mostrarPerfilPublico({ ...data, rol: "user" });
  }
}
const personasEstado = { q: "", peticion: 0 };
const ICONO_BUSCAR_PERSONAS = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>';
export function renderPersonas() {
  const container = document.getElementById("characters-container");
  container.innerHTML = `<div class="pn s6"><label class="pn-bus">${ICONO_BUSCAR_PERSONAS}<input id="personas-input" type="search" placeholder="Buscar por nombre de usuario" autocomplete="off" spellcheck="false" maxlength="50" aria-label="Buscar personas" value="${escapeHtml(personasEstado.q)}"></label><div id="personas-resultados" aria-live="polite"></div></div>`;
  const input = document.getElementById("personas-input");
  input.addEventListener("input", () => {
    clearTimeout(friendsSearchTimer);
    friendsSearchTimer = setTimeout(() => {
      personasEstado.q = input.value.trim();
      buscarPersonas();
    }, 280);
  });
  buscarPersonas();
}
async function personajesPublicosDe(ids) {
  let consulta = app.sbClient.from("personajes").select("user_id,nombre,avatar_url,color_aura").eq("publico", true).eq("oculto", false).order("likes_count", { ascending: false }).limit(300);
  if (ids) consulta = consulta.in("user_id", ids);
  const { data, error } = await consulta;
  const porAutor = new Map();
  for (const p of error ? [] : data || []) {
    if (!porAutor.has(p.user_id)) porAutor.set(p.user_id, []);
    porAutor.get(p.user_id).push(p);
  }
  return porAutor;
}
const PERSONAS_CREADORAS = 8;
async function buscarPersonas() {
  const out = document.getElementById("personas-resultados");
  if (!out || !app.currentUser) return;
  const term = personasEstado.q, peticion = ++personasEstado.peticion;
  out.innerHTML = `<div class="pn-creadores" aria-hidden="true">${'<span class="pn-hueco"></span>'.repeat(term ? 2 : 4)}</div>`;
  try {
    const { data, error } = await app.sbClient.rpc("buscar_usuarios", { p_busqueda: term || "" });
    if (error) throw error;
    const filas = data || [], publicos = term && !filas.length ? new Map() : await personajesPublicosDe(term ? filas.map((u) => u.user_id) : null);
    if (!term) {
      const faltan = [...publicos.keys()].filter((id) => !filas.some((u) => u.user_id === id)).slice(0, PERSONAS_CREADORAS);
      filas.push(...Object.entries(await cargarAutoresAnuncios(faltan)).map(([user_id, u]) => ({ ...u, user_id, invitada: true })));
    }
    if (peticion === personasEstado.peticion) renderPersonasResultados(filas.map((u) => ({ ...u, personajes: publicos.get(u.user_id) || [] })), term);
  } catch (err) {
    if (peticion !== personasEstado.peticion) return;
    console.error("Error buscando personas:", err);
    out.innerHTML = '<div class="personas-vacio"><strong>No se pudo cargar</strong>Intenta de nuevo en un momento.</div>';
  }
}
function htmlFotoPersona(u) {
  const avatar = sanitizeImageUrl(u.avatar_url);
  return `<i class="pn-foto" aria-hidden="true">${avatar ? `<img src="${escapeHtml(avatar)}" alt="" loading="lazy" style="object-position:${posImagen(u.avatar_pos_x)}% ${posImagen(u.avatar_pos_y)}%">` : escapeHtml((u.username || "U").charAt(0).toUpperCase())}</i>`;
}
function htmlPersonaCreadora(u) {
  const nombre = escapeHtml(u.username || "Usuario"), n = u.personajes.length;
  const tiras = u.personajes.slice(0, 3).map((p) => {
    const img = sanitizeImageUrl(p.avatar_url);
    return `<i style="--c:${colorAuraDe(p)}">${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy">` : escapeHtml((p.nombre || "?").charAt(0).toUpperCase())}</i>`;
  }).join("");
  return `<article class="pn-creadora"><div class="pn-datos"><h3>${htmlFotoPersona(u)}<span>${nombre}${u.rol === "owner" ? "<small>Owner</small>" : ""}</span></h3>${u.descripcion ? `<p>${escapeHtml(u.descripcion)}</p>` : ""}<button type="button" class="s6-sec" data-persona="${nombre}">${n === 1 ? "Ver su personaje" : `Ver ${n} personajes`}</button></div><div class="pn-obra" aria-hidden="true">${tiras}</div></article>`;
}
function renderPersonasResultados(personas, term) {
  const out = document.getElementById("personas-resultados");
  if (!out) return;
  if (!personas.length) {
    out.innerHTML = term ? '<div class="personas-vacio"><strong>No encontramos a nadie con ese nombre</strong>Revisa cómo se escribe o prueba con una parte del nombre.</div>' : '<div class="personas-vacio"><strong>Todavía no hay nadie más por aquí</strong>Comparte SAIR con tus amigos para rolear juntos.</div>';
    return;
  }
  const crean = personas.filter((u) => u.personajes.length).sort((a, b) => b.personajes.length - a.personajes.length), otras = personas.filter((u) => !u.personajes.length && !u.invitada);
  const creadores = (term ? crean : crean.slice(0, PERSONAS_CREADORAS)).map(htmlPersonaCreadora).join("");
  const fichas = otras.map((u) => `<button type="button" data-persona="${escapeHtml(u.username || "")}" aria-label="Ver el perfil de ${escapeHtml(u.username || "Usuario")}">${htmlFotoPersona(u)}${escapeHtml(u.username || "Usuario")}</button>`).join("");
  out.innerHTML = `${creadores ? `<h2>${term ? "Crean personajes" : "Quién crea personajes"}</h2><div class="pn-creadores">${creadores}</div>` : ""}${fichas ? `<h2>${term ? "Más personas con ese nombre" : "Acaban de llegar"}</h2><div class="pn-nuevas">${fichas}</div>` : ""}`;
}
const misChatsEstado = { q: "", lista: [], peticion: 0, personajes: new Map(), grupos: new Map(), previas: new Map(), autores: new Map(), usuario: null, ver: "", escena: "" };
function nombresEnPrevia(texto, personaje) {
  return String(texto || "").replace(/\{\{\s*user\s*\}\}/gi, app.userRoleName || app.userUsername || "Tú").replace(/\{\{\s*char\s*\}\}/gi, personaje || "").replace(/\[\[\s*NORMAS[^\]]*\]?\]?/gi, "🚫 Aviso de las Normas");
}
function textoPreviaMisChats(texto, personaje) {
  const limpio = nombresEnPrevia(texto, personaje).replace(/[*_~`>#]+/g, "").replace(/\s+/g, " ").trim();
  return limpio.length > 110 ? limpio.slice(0, 110).trimEnd() + "…" : limpio;
}
export function htmlFinalMensaje(mensaje, personaje, esGrupo, max) {
  const texto = nombresEnPrevia(mensaje.contenido, personaje).replace(/\*\*|[~`>#]+/g, "").replace(/\*([^*]+)\*/g, (m, t) => t.split("\n").map((l) => l.trim() ? `*${l.trim()}*` : "").join("\n"));
  const partes = [];
  let voz = "";
  for (const linea of texto.split("\n")) {
    if (!linea.trim()) continue;
    const quien = mensaje.rol === "user" ? null : linea.match(/^\s*\*?(\p{Lu}[\p{L}'’.-]*(?: [\p{L}'’.-]+){0,3})\*?:\s*/u);
    if (quien) voz = quien[1];
    else if (!esGrupo) voz = "";
    (quien ? linea.slice(quien[0].length) : linea).split(/(\*[^*]+\*)/).forEach((tramo) => {
      const accion = /^\*[^*]+\*$/.test(tramo);
      for (const frase of tramo.replace(/\*/g, "").match(/[.!?…]*[^.!?…]+(?:[.!?…]+["»”)]*)?\s*|[.!?…]+/g) || []) if (frase.trim()) partes.push({ frase: frase.trim(), accion, voz });
    });
  }
  let desde = partes.length, largo = 0;
  while (desde > 0 && (desde === partes.length || largo + partes[desde - 1].frase.length <= max)) largo += partes[--desde].frase.length + 1;
  let html = mensaje.rol === "user" ? "Tú: " : "", antes = "";
  const cortado = !esGrupo && desde > 0 && partes[desde - 1]?.voz === partes[desde]?.voz;
  partes.slice(desde).forEach((x, i, lista) => {
    const suelta = cortado && x.accion && lista.slice(0, i).every((y) => y.accion) && x.voz === lista[0].voz;
    if (x.voz && x.voz !== antes && !suelta) html += `${escapeHtml(x.voz)}: `;
    antes = suelta ? "" : x.voz;
    html += `${x.accion ? `<i>${escapeHtml(x.frase)}</i>` : escapeHtml(x.frase)} `;
  });
  return html.trim();
}
export function renderMisChats() {
  const container = document.getElementById("characters-container"), hueso = '<div class="mh-fila mh-hueso"><span class="mh-cara"></span><span class="mh-cuerpo"><span class="skeleton-line short"></span><span class="skeleton-line"></span></span></div>';
  misChatsEstado.ver = "";
  misChatsEstado.escena = "";
  misChatsEstado.q = "";
  container.innerHTML = `<div class="mh" id="mh"><section class="mh-escena" id="mh-escena" aria-label="Historia elegida"></section><div class="mh-lado"><label class="mh-busca">${ICONO_BUSCAR_PERSONAS}<input id="mischats-input" type="search" placeholder="Buscar por personaje" autocomplete="off" maxlength="60" aria-label="Buscar en tus chats"></label><div id="mischats-lista">${hueso.repeat(4)}</div></div><button type="button" class="pa-entrada" id="pa-entrada" hidden>${ICONO_PAPELERA}<span></span></button></div>`;
  document.getElementById("pa-entrada").addEventListener("click", abrirPapelera);
  pintarEntradaPapelera();
  cargarPapelera();
  let timer = null;
  document.getElementById("mischats-input").addEventListener("input", (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      misChatsEstado.q = e.target.value.trim();
      misChatsEstado.ver = "";
      pintarMisChats();
    }, 200);
  });
  if (misChatsEstado.usuario === app.currentUser?.id && misChatsEstado.lista.length) pintarMisChats();
  cargarMisChats();
}
export async function cargarMisChats() {
  if (!app.currentUser || !app.sbClient) return;
  const peticion = ++misChatsEstado.peticion;
  try {
    const { data: chats, error } = await app.sbClient.from("chats").select("id,personaje_id,grupo_id,actualizado_en,titulo").eq("user_id", app.currentUser.id).order("actualizado_en", { ascending: false }).limit(400);
    if (error) throw error;
    const grupos = new Map();
    for (const c of chats || []) {
      const clave = c.personaje_id || (c.grupo_id ? `g:${c.grupo_id}` : "");
      if (!clave) continue;
      const g = grupos.get(clave);
      if (g) g.n++;
      else grupos.set(clave, { personajeId: c.personaje_id || null, grupoId: c.personaje_id ? null : c.grupo_id, n: 1, ultimo: c });
    }
    if (misChatsEstado.usuario !== app.currentUser.id) {
      misChatsEstado.usuario = app.currentUser.id;
      misChatsEstado.personajes.clear();
      misChatsEstado.grupos.clear();
      misChatsEstado.previas.clear();
      misChatsEstado.autores.clear();
    }
    const conocidos = misChatsEstado.personajes;
    for (const p of CACHE.personajes || []) if (p?.id) conocidos.set(p.id, p);
    const gruposConocidos = misChatsEstado.grupos;
    if (gruposCache.usuario === app.currentUser.id) for (const gr of gruposCache.lista) gruposConocidos.set(gr.id, gr);
    const faltanGrupos = [...grupos.values()].filter((g) => g.grupoId && !gruposConocidos.has(g.grupoId)).map((g) => g.grupoId);
    if (faltanGrupos.length) {
      const r = await app.sbClient.from("grupos").select("id,nombre,miembros").in("id", faltanGrupos);
      if (r.error) throw r.error;
      for (const gr of r.data || []) gruposConocidos.set(gr.id, gr);
    }
    const idsMiembros = [...grupos.values()].flatMap((g) => g.grupoId ? (gruposConocidos.get(g.grupoId)?.miembros || []).map((m) => m.id) : []);
    const faltan = [...new Set([...[...grupos.values()].filter((g) => g.personajeId).map((g) => g.personajeId), ...idsMiembros])].filter((id) => !conocidos.has(id));
    if (faltan.length) {
      const r = await app.sbClient.from("personajes").select("id,nombre,avatar_url,descripcion_corta,user_id,publico,color_aura").in("id", faltan);
      if (r.error) throw r.error;
      for (const p of r.data || []) conocidos.set(p.id, p);
    }
    if (peticion !== misChatsEstado.peticion) return;
    const claveP = (g) => `${g.ultimo.id}|${g.ultimo.actualizado_en || ""}`;
    const armar = () => [...grupos.values()].map((g) => {
      if (g.grupoId) {
        const grupo = gruposConocidos.get(g.grupoId) || null;
        return { ...g, grupo, miembros: (grupo?.miembros || []).map((m) => conocidos.get(m.id)).filter(Boolean), personaje: null, previa: misChatsEstado.previas.get(claveP(g)) || null, autor: "" };
      }
      const personaje = conocidos.get(g.personajeId) || null;
      return { ...g, personaje, previa: misChatsEstado.previas.get(claveP(g)) || null, autor: personaje && personaje.user_id !== app.currentUser.id ? misChatsEstado.autores.get(personaje.user_id) || "" : "" };
    });
    misChatsEstado.lista = armar();
    pintarMisChats();
    const sinPrevia = misChatsEstado.lista.slice(0, 30).filter((g) => !misChatsEstado.previas.has(claveP(g)));
    const autores = [...new Set(misChatsEstado.lista.map((g) => g.personaje).filter((p) => p && p.user_id !== app.currentUser.id && !misChatsEstado.autores.has(p.user_id)).map((p) => p.user_id))];
    if (!sinPrevia.length && !autores.length) return;
    const [nombres, previas] = await Promise.all([
      autores.length ? obtenerUsernamesBatch(autores).catch(() => ({})) : {},
      Promise.all(sinPrevia.map((g) => app.sbClient.from("mensajes").select("rol,contenido").eq("chat_id", g.ultimo.id).order("creado_en", { ascending: false }).limit(1).maybeSingle().then((r) => r.data || null, () => null)))
    ]);
    if (peticion !== misChatsEstado.peticion) return;
    for (const id of autores) misChatsEstado.autores.set(id, nombres[id] || "");
    sinPrevia.forEach((g, i) => {
      if (previas[i]) misChatsEstado.previas.set(claveP(g), previas[i]);
    });
    misChatsEstado.lista = armar();
    pintarMisChats();
  } catch (err) {
    if (peticion !== misChatsEstado.peticion) return;
    console.error("Error cargando Mis chats:", err);
    const out = document.getElementById("mischats-lista");
    if (misChatsEstado.usuario === app.currentUser?.id && misChatsEstado.lista.length) return;
    document.getElementById("mh")?.classList.add("sola");
    if (out) out.innerHTML = '<div class="personas-vacio"><strong>No se pudieron cargar tus chats</strong>Intenta de nuevo en un momento.</div>';
  }
}
function datosHistoria(g) {
  const p = g.personaje, iso = g.ultimo.actualizado_en, dia = cuandoChat(iso);
  const hoy = dia === "Hoy", semana = dia === "Ayer" || dia.startsWith("Hace ");
  const base = { clave: g.grupoId ? `g:${g.grupoId}` : g.personajeId, cuando: hoy || dia === "Ayer" ? tiempoRelativoAnuncio(iso) : semana ? dia.toLowerCase() : dia, seccion: hoy || dia === "Ayer" ? dia : semana ? "Esta semana" : "Antes", n: g.n, previa: g.previa, ids: `data-chat="${escapeHtml(g.ultimo.id)}" ${g.grupoId ? `data-grupo="${escapeHtml(g.grupoId)}"` : `data-personaje="${escapeHtml(g.personajeId)}"`}` };
  if (g.grupoId && g.grupo) {
    const nombres = textoListaNombres(g.miembros.map((pj) => pj.nombre || "Personaje"));
    return { ...base, nombre: g.grupo.nombre || "Grupo", color: "#a855f7", pjs: g.miembros, esGrupo: true, de: nombres ? `Grupo con ${nombres}` : "Grupo", sinPrevia: "Sin mensajes todavía" };
  }
  if (!p) return null;
  return { ...base, nombre: p.nombre || "Personaje", color: colorAuraDe(p), pjs: [p], esGrupo: false, de: p.user_id === app.currentUser.id ? "Creado por ti" : g.autor ? `De ${g.autor}` : "De la Comunidad", sinPrevia: p.descripcion_corta || "Sin mensajes todavía" };
}
function htmlPreviaHistoria(h, max) {
  return h.previa && htmlFinalMensaje(h.previa, h.esGrupo ? "" : h.nombre, h.esGrupo, max) || escapeHtml(h.sinPrevia);
}
function htmlCarasHistoria(pjs, carga = "lazy") {
  return pjs.map((pj) => {
    const img = sanitizeImageUrl(pj.avatar_url);
    return img ? `<img src="${escapeHtml(img)}" alt="" loading="${carga}">` : `<span>${escapeHtml(String(pj.nombre || "?").charAt(0).toUpperCase())}</span>`;
  }).join("");
}
function verHistoria(clave) {
  const escena = document.getElementById("mh-escena"), g = misChatsEstado.lista.find((x) => (x.grupoId ? `g:${x.grupoId}` : x.personajeId) === clave), h = g && datosHistoria(g);
  if (!escena || !h) return;
  const cambia = !!misChatsEstado.ver && misChatsEstado.ver !== clave;
  misChatsEstado.ver = clave;
  document.querySelectorAll("#mischats-lista .mh-fila").forEach((f) => f.classList.toggle("ve", f.dataset.clave === clave));
  const html = `<div class="mh-foto" aria-hidden="true">${htmlCarasHistoria(h.pjs.slice(0, 3), "eager")}</div><div class="mh-texto"><h2>${escapeHtml(h.nombre)}</h2><p class="mh-de"><span>${escapeHtml(h.de)}</span><time>${escapeHtml(h.cuando)}</time></p><p class="mh-cita">${htmlPreviaHistoria(h, 240)}</p><div class="mh-acciones"><button type="button" class="mh-seguir" data-historia ${h.ids}>${ICONOS.chat}Continuar</button>${h.n > 1 ? `<button type="button" class="mh-todos" data-historia data-todos="1" ${h.ids}>Ver ${h.n} chats</button>` : ""}</div></div>`;
  if (html === misChatsEstado.escena) return;
  misChatsEstado.escena = html;
  escena.style.setProperty("--c", h.color);
  escena.dataset.id = h.esGrupo ? "" : clave;
  escena.innerHTML = html;
  escena.classList.remove("cambia");
  if (cambia) {
    void escena.offsetWidth;
    escena.classList.add("cambia");
  }
}
function pintarMisChats() {
  const out = document.getElementById("mischats-lista"), vista = document.getElementById("mh");
  if (!out || !vista) return;
  const todos = misChatsEstado.lista, q = normalizarParaBuscar(misChatsEstado.q), disponibles = todos.filter((g) => datosHistoria(g));
  vista.classList.toggle("sola", !disponibles.length);
  vista.classList.toggle("una", todos.length === 1);
  vista.classList.toggle("buscando", !!q);
  if (!todos.length) {
    out.innerHTML = '<div class="personas-vacio"><strong>Aún no tienes chats</strong>Cuando chatees con un personaje, tuyo o de la Comunidad, aparecerá aquí para que retomes la historia.</div>';
    return;
  }
  const lista = q ? todos.filter((g) => [g.personaje?.nombre, g.grupo?.nombre, ...(g.miembros || []).map((p) => p.nombre)].some((x) => normalizarParaBuscar(x || "").includes(q))) : todos;
  if (!lista.length) {
    out.innerHTML = '<div class="personas-vacio"><strong>Ningún personaje coincide</strong>Prueba con otra parte del nombre.</div>';
    return;
  }
  const secciones = new Map();
  for (const g of lista) {
    const h = datosHistoria(g), chats = `${g.n} ${g.n === 1 ? "chat" : "chats"}`;
    const seccion = h ? h.seccion : "No disponibles";
    const fila = h ? `<div class="mh-fila${h.n > 1 ? " varios" : ""}" data-clave="${escapeHtml(h.clave)}" style="--c:${h.color}"><button type="button" class="mh-ir" data-historia ${h.ids}><span class="mh-cara" aria-hidden="true">${h.esGrupo ? htmlMosaicoGrupo(h.pjs) : htmlCarasHistoria(h.pjs)}</span><span class="mh-cuerpo"><span class="mh-nombre"><strong>${escapeHtml(h.nombre)}</strong><time datetime="${escapeHtml(g.ultimo.actualizado_en || "")}">${escapeHtml(h.cuando)}</time></span><span class="mh-previa">${htmlPreviaHistoria(h, 130)}</span></span></button>${h.n > 1 ? `<button type="button" class="mh-n" data-historia data-todos="1" ${h.ids} aria-label="Ver tus ${chats} con ${escapeHtml(h.nombre)}">${chats}</button>` : ""}</div>` : `<div class="mh-fila mh-perdida"><span class="mh-cara" aria-hidden="true"><span>?</span></span><span class="mh-cuerpo"><span class="mh-nombre"><strong>Personaje no disponible</strong></span><span class="mh-previa">Su creador lo hizo privado o lo eliminó, o está en revisión. ${g.n === 1 ? "Tu chat sigue guardado" : `Tus ${chats} siguen guardados`}.</span></span></div>`;
    secciones.set(seccion, (secciones.get(seccion) || "") + fila);
  }
  const orden = ["Hoy", "Ayer", "Esta semana", "Antes", "No disponibles"].filter((x) => secciones.has(x));
  out.innerHTML = orden.map((x) => `<section class="mh-dia"><h3>${x}</h3>${secciones.get(x)}</section>`).join("");
  const claves = [...out.querySelectorAll(".mh-fila[data-clave]")].map((f) => f.dataset.clave);
  if (claves.length) verHistoria(claves.includes(misChatsEstado.ver) ? misChatsEstado.ver : claves[0]);
}
async function abrirHistoria({ grupo, personaje, chat, todos }) {
  if (todos) {
    await (grupo ? abrirChatGrupo(grupo) : abrirChatConPersonaje(personaje));
    if (app.currentCharacter?.id === (grupo || personaje) && window.innerWidth <= 768) document.getElementById("chat-sidebar").classList.add("open");
    return;
  }
  if (grupo) {
    await abrirChatGrupo(grupo);
    if (chat && app.currentGrupo?.id === grupo && app.currentChatId !== chat) await seleccionarChat(chat);
    return;
  }
  await abrirChatConPersonaje(personaje, { abrirUltimo: !chat });
  if (chat && app.currentCharacter?.id === personaje) await seleccionarChat(chat);
}
const historiasMenu = { peticion: 0, personajes: new Map(), html: "" };
export function limpiarHistoriasMenu() {
  historiasMenu.peticion++;
  historiasMenu.personajes.clear();
  pintarHistoriasMenu([]);
}
function pintarHistoriasMenu(lista) {
  const caja = document.getElementById("mp-historias");
  if (!caja) return;
  const html = lista.map(({ chat, grupo, pjs }) => {
    const p = pjs[0], avatar = sanitizeImageUrl(p?.avatar_url), nombre = (grupo ? grupo.nombre : p.nombre) || (grupo ? "Grupo" : "Personaje");
    const foto = grupo ? htmlMosaicoGrupo(pjs) : avatar ? `<img src="${escapeHtml(avatar)}" alt="">` : escapeHtml(nombre.charAt(0).toUpperCase());
    const ultimo = chat.mensajes?.[0], previa = ultimo ? `${ultimo.rol === "user" ? "Tú: " : ""}${textoPreviaMisChats(ultimo.contenido, grupo ? "" : p.nombre)}` : "Sin mensajes todavía";
    return `<button type="button" class="mp-historia" data-chat="${escapeHtml(chat.id)}" ${grupo ? `data-grupo="${escapeHtml(grupo.id)}"` : `data-personaje="${escapeHtml(p.id)}"`}><span class="mp-cara" aria-hidden="true">${foto}</span><span class="mp-linea"><strong>${escapeHtml(nombre)}</strong><em>${escapeHtml(previa)}</em></span></button>`;
  }).join("");
  if (html === historiasMenu.html) return;
  historiasMenu.html = html;
  caja.innerHTML = html;
  document.getElementById("mp-sigue").hidden = !html;
}
export async function cargarHistoriasMenu() {
  if (!app.currentUser || !app.sbClient) return;
  const peticion = ++historiasMenu.peticion, conocidos = historiasMenu.personajes;
  try {
    const { data, error } = await app.sbClient.from("chats").select("id,personaje_id,grupo_id,grupos(id,nombre,miembros),mensajes(rol,contenido)").eq("user_id", app.currentUser.id).in("mensajes.rol", ["user", "assistant"]).order("orden", { referencedTable: "mensajes", ascending: false, nullsFirst: false }).order("creado_en", { referencedTable: "mensajes", ascending: false, nullsFirst: false }).limit(1, { referencedTable: "mensajes" }).order("actualizado_en", { ascending: false }).limit(15);
    if (error) throw error;
    if (peticion !== historiasMenu.peticion) return;
    const vistos = new Set(), recientes = (data || []).filter((c) => {
      const clave = c.personaje_id || c.grupos?.id;
      if (!clave || vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    });
    const idsDe = (c) => c.personaje_id ? [c.personaje_id] : (c.grupos.miembros || []).map((m) => m.id);
    for (const p of CACHE.personajes || []) if (p?.id) conocidos.set(p.id, p);
    const faltan = [...new Set(recientes.slice(0, 4).flatMap(idsDe))].filter((id) => !conocidos.has(id));
    if (faltan.length) {
      const r = await app.sbClient.from("personajes").select("id,nombre,avatar_url").in("id", faltan);
      if (r.error) throw r.error;
      if (peticion !== historiasMenu.peticion) return;
      for (const p of r.data || []) conocidos.set(p.id, p);
    }
    pintarHistoriasMenu(recientes.map((chat) => ({ chat, grupo: chat.personaje_id ? null : chat.grupos, pjs: idsDe(chat).map((id) => conocidos.get(id)).filter(Boolean) })).filter((h) => h.pjs.length).slice(0, 2));
  } catch (err) {
    console.warn("⚠️ Historias del menú:", err);
  }
}
function abrirMenuPrincipal() {
  const menu = document.getElementById("menu-principal"), fondo = document.getElementById("menu-principal-fondo"), btn = document.getElementById("btn-menu-principal");
  if (!menu || menu.classList.contains("abierto")) return;
  fondo.hidden = false;
  requestAnimationFrame(() => fondo.classList.add("abierto"));
  menu.classList.add("abierto");
  menu.querySelector(".mp-sube").scrollTop = 0;
  cargarHistoriasMenu();
  menu.setAttribute("aria-hidden", "false");
  btn?.setAttribute("aria-expanded", "true");
  document.body.classList.add("menu-abierto");
  setTimeout(() => (menu.querySelector(".dashboard-tab.active") || menu.querySelector(".dashboard-tab"))?.focus({ preventScroll: true }), 60);
}
export function cerrarMenuPrincipal(devolverFoco = true) {
  const menu = document.getElementById("menu-principal"), fondo = document.getElementById("menu-principal-fondo"), btn = document.getElementById("btn-menu-principal");
  if (!menu || !menu.classList.contains("abierto")) return;
  menu.classList.remove("abierto");
  menu.setAttribute("aria-hidden", "true");
  fondo.classList.remove("abierto");
  setTimeout(() => {
    if (!menu.classList.contains("abierto")) fondo.hidden = true;
  }, 260);
  btn?.setAttribute("aria-expanded", "false");
  document.body.classList.remove("menu-abierto");
  if (devolverFoco) btn?.focus({ preventScroll: true });
}
const VISTAS_DASHBOARD = {
  "my-characters": { titulo: "Personajes", pintar: () => renderCharacters() },
  "community": { titulo: "Comunidad", pintar: () => renderCharacters() },
  "announcements": { titulo: "Novedades", pintar: () => renderAnuncios() },
  "mis-chats": { titulo: "Mis chats", pintar: () => renderMisChats() },
  "grupos": { titulo: "Grupos", pintar: () => renderGrupos() },
  "personas": { titulo: "Personas", pintar: () => renderPersonas() },
  "creditos": { titulo: "Créditos de Rol", pintar: () => renderTiendaCR() }
};
function moverMarcaBarra() {
  const nav = document.getElementById("bs-sec"), marca = document.getElementById("bs-marca"), actual = nav.querySelector("[aria-current]");
  if (!actual?.offsetWidth) return;
  const antes = parseFloat(marca.style.getPropertyValue("--l")) || 0;
  marca.classList.toggle("atras", actual.offsetLeft < antes);
  marca.style.setProperty("--l", `${actual.offsetLeft}px`);
  marca.style.setProperty("--r", `${nav.clientWidth - actual.offsetLeft - actual.offsetWidth}px`);
  if (!marca.classList.contains("lista")) requestAnimationFrame(() => marca.classList.add("lista"));
}
function marcarSeccionBarra(titulo) {
  const h1 = document.getElementById("dashboard-title"), nav = document.getElementById("bs-sec"), otra = document.getElementById("bs-otra");
  const propia = nav.querySelector(`[data-ir="${app.currentView}"]:not(#bs-otra)`);
  if (h1.textContent !== titulo) {
    h1.textContent = titulo;
    if (animacionesCompletas()) h1.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  otra.hidden = !!propia;
  if (!propia) {
    otra.textContent = titulo;
    otra.dataset.ir = app.currentView;
  }
  nav.querySelectorAll("[aria-current]").forEach((b) => b.removeAttribute("aria-current"));
  (propia || otra).setAttribute("aria-current", "page");
  document.querySelectorAll("#bi [data-ir]").forEach((b, i) => {
    const activa = b.dataset.ir === app.currentView;
    if (!activa) return b.removeAttribute("aria-current");
    b.setAttribute("aria-current", "page");
    b.parentElement.style.setProperty("--i", i);
  });
  moverMarcaBarra();
}
export async function abrirChatConPersonaje(personajeId, { abrirUltimo = true } = {}) {
  guardarBorradorAhora();
  dejarVistaChat();
  salirModoGrupo();
  try {
    const personaje = await obtenerPersonaje(personajeId), sigue = () => app.currentCharacter === personaje;
    app.currentCharacter = personaje;
    cargarLorebook(app.currentCharacter.id).catch((err) => console.warn("⚠️ Lorebook:", err));
    app.currentChatId = null;
    await verificarYMostrarModalRol();
    await conVueloDePortada(personajeId, () => {
      if (sigue()) pintarVistaChat();
    });
    if (!sigue()) return;
    await renderChatList();
    animarLateral(1200);
    if (abrirUltimo && sigue() && !app.currentChatId && app.chatsCache[0]?.personaje_id === personajeId) await seleccionarChat(app.chatsCache[0].id);
  } catch (err) {
    showToast(err.message, "error");
  }
}
function pintarVistaChat() {
  const avatarEl = document.getElementById("chat-char-avatar");
  const safeAvatar = sanitizeImageUrl(app.currentCharacter.avatar_url);
  if (safeAvatar) avatarEl.innerHTML = `<img src="${safeAvatar.replace(/"/g, "&quot;")}" alt="">`;
  else avatarEl.textContent = app.currentCharacter.nombre.charAt(0).toUpperCase();
  document.getElementById("chat-char-name").textContent = app.currentCharacter.nombre;
  {
    const mAv = document.getElementById("chat-mobile-avatar"), mNom = document.getElementById("chat-mobile-name");
    if (mAv) mAv.innerHTML = avatarEl.innerHTML;
    if (mNom) mNom.textContent = app.currentCharacter.nombre;
  }
  actualizarIndicadoresChat();
  prepararLateral();
  document.getElementById("chat-view").classList.add("visible");
  document.getElementById("dashboard").style.display = "none";
  document.body.style.overflow = "hidden";
  const themeColor = colorAuraDe(app.currentCharacter);
  const glowColor = hexToRgba(themeColor, 0.35);
  const hoverColor = lightenColor(themeColor, 15);
  const chatViewEl = document.getElementById("chat-view");
  chatViewEl.style.setProperty("--pink", themeColor);
  chatViewEl.style.setProperty("--pink-glow", glowColor);
  aplicarAvataresMensajes();
  chatViewEl.style.setProperty("--grad-main", `linear-gradient(135deg, ${themeColor} 0%, var(--purple) 50%, var(--blue) 100%)`);
  chatViewEl.style.setProperty("--grad-main-hover", `linear-gradient(135deg, ${hoverColor} 0%, var(--purple) 50%, var(--blue) 100%)`);
  aplicarFondoChat();
  mostrarChatVacio();
}
export async function conVueloDePortada(personajeId, pintar) {
  const id = CSS.escape(String(personajeId)), foto = document.querySelector(`#characters-container .pj[data-id="${id}"] .pj-foto, #characters-container .gr-g[data-id="${id}"] .gr-foto, #mh-escena[data-id="${id}"] .mh-foto`), r = foto?.getBoundingClientRect();
  if (!document.startViewTransition || !animacionesCompletas() || !r?.width || r.bottom < 0 || r.top > window.innerHeight) {
    pintar();
    return;
  }
  const destino = document.getElementById(window.innerWidth <= 768 ? "chat-mobile-avatar" : "chat-char-avatar"), lateral = document.getElementById("chat-sidebar");
  foto.style.viewTransitionName = "portada-pj";
  const vuelo = document.startViewTransition(() => {
    foto.style.viewTransitionName = "";
    pintar();
    lateral.classList.add("con-vuelo");
    destino.style.viewTransitionName = "portada-pj";
  });
  vuelo.ready.catch(() => {});
  vuelo.finished.catch(() => {}).finally(() => {
    destino.style.viewTransitionName = "";
  });
  await vuelo.updateCallbackDone;
}
let finEntradaLateral = null;
export function animarLateral(ms) {
  const lateral = document.getElementById("chat-sidebar");
  clearTimeout(finEntradaLateral);
  lateral.classList.add("entrando");
  finEntradaLateral = setTimeout(() => lateral.classList.remove("entrando", "con-vuelo"), ms);
}
export function prepararLateral() {
  alternarBuscadorChats(false);
  document.getElementById("chat-list").innerHTML = "";
  document.getElementById("chat-sidebar").classList.remove("entrando", "con-vuelo");
  animarLateral(8000);
}
function cuandoChat(iso) {
  const d = new Date(iso), hoy = new Date();
  if (!iso || isNaN(d)) return "";
  const dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((dia(hoy) - dia(d)) / 864e5);
  if (dias <= 0) return "Hoy";
  if (dias === 1) return "Ayer";
  if (dias < 7) return `Hace ${dias} días`;
  return d.toLocaleDateString("es", d.getFullYear() === hoy.getFullYear() ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}
function previaChat(chat) {
  const m = chat?.ultimo, texto = m ? textoPreviaMisChats(m.contenido, app.currentCharacter?.nombre) : "";
  return texto ? (m.rol === "user" ? "Tú: " : "") + texto : "Sin mensajes todavía";
}
export function refrescarPreviaChat(usado = false) {
  const chat = app.chatsCache.find((c) => c.id === app.currentChatId);
  const m = app.historialCompleto.filter((x) => x.rol === "user" || x.rol === "assistant").at(-1);
  if (!chat || !m) return;
  const antes = previaChat(chat);
  chat.ultimo = { rol: m.rol, contenido: contenidoVariante(m) };
  const ahora = previaChat(chat);
  if (usado && ahora !== antes) chat.actualizado_en = new Date().toISOString();
  const item = document.querySelector(`#chat-list .lat-chat[data-id="${chat.id}"]`);
  if (!item) return;
  const voz = item.querySelector(".lat-voz");
  if (voz.textContent !== ahora && animacionesCompletas()) voz.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 350, easing: "ease-out" });
  voz.textContent = ahora;
  item.querySelector(".lat-cuando").textContent = cuandoChat(chat.actualizado_en);
}
function alternarBuscadorChats(abrir) {
  const caja = document.getElementById("chat-list-search"), btn = document.getElementById("chat-search-btn"), input = document.getElementById("chat-search-input");
  caja.hidden = !abrir;
  btn.setAttribute("aria-expanded", String(abrir));
  if (abrir) input.focus();
  else {
    input.value = "";
    app.filtroChats = "";
  }
}
export function pintarListaChats() {
  const list = document.getElementById("chat-list");
  if (!list) return;
  cerrarMenuLateral();
  const pocos = app.chatsCache.length < 2;
  document.getElementById("chat-search-btn").hidden = pocos;
  if (pocos) alternarBuscadorChats(false);
  const q = normalizarParaBuscar(app.filtroChats);
  const chats = q ? app.chatsCache.filter((c) => [tituloChat(c), previaChat(c), c.resumen ? vistaPreviaChat(c) : ""].some((t) => normalizarParaBuscar(t).includes(q))) : app.chatsCache;
  if (!chats.length) {
    list.innerHTML = `<p class="lat-vacio">${app.chatsCache.length ? "Ningún chat coincide con la búsqueda" : "Aún no tienes chats. Crea el primero con «Nuevo chat»."}</p>`;
    return;
  }
  list.innerHTML = chats.map((c, i) => `<div class="lat-chat${c.id === app.currentChatId ? " active" : ""}" data-id="${c.id}" style="--i:${Math.min(i, 10)}"><button type="button" class="lat-abrir"${c.id === app.currentChatId ? ' aria-current="true"' : ""}><span class="lat-titulo">${escapeHtml(tituloChat(c))}</span><span class="lat-voz">${escapeHtml(previaChat(c))}</span><span class="lat-cuando">${cuandoChat(c.actualizado_en || c.creado_en)}</span></button><button type="button" class="lat-mas" aria-label="Opciones de «${escapeHtml(tituloChat(c))}»" aria-haspopup="true" aria-expanded="false" aria-controls="lat-menu-chat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/></svg></button></div>`).join("");
  list.querySelectorAll(".lat-chat").forEach((item) => {
    const chat = chats.find((c) => c.id === item.dataset.id);
    item.querySelector(".lat-abrir").addEventListener("click", () => seleccionarChat(chat.id));
    item.querySelector(".lat-titulo").addEventListener("dblclick", () => editarTituloChat(item, chat));
    item.querySelector(".lat-mas").addEventListener("click", (e) => abrirMenuLateral("lat-menu-chat", e.currentTarget));
  });
}
async function borrarChatDeLista(chatId) {
  if (!await confirmarSAIR("¿Eliminar este chat?", "Podrás recuperarlo durante 30 días desde Mis chats, en «Eliminados».", { aceptar: "Eliminar", peligro: true })) return;
  try {
    await eliminarChat(chatId);
    await animarSalida(document.querySelector(`#chat-list .lat-chat[data-id="${chatId}"]`));
    if (app.currentChatId === chatId) {
      dejarVistaChat();
      app.currentChatId = null;
      app.notasRolCache = { chatId: null, texto: "" };
      app.diarioCache = { chatId: null, diario: null };
      pintarIndiceHistoria();
      pintarFijados();
      mostrarChatVacio();
    }
    renderChatList();
    showToast("Chat eliminado. Lo encuentras en Mis chats, en «Eliminados»");
  } catch (err) {
    showToast(err.message, "error");
  }
}
let menuLateral = null;
function cerrarMenuLateral(devolverFoco = false) {
  if (!menuLateral) return;
  const { menu, boton } = menuLateral;
  menuLateral = null;
  menu.hidden = true;
  boton.setAttribute("aria-expanded", "false");
  if (devolverFoco && boton.isConnected) boton.focus();
}
function abrirMenuLateral(id, boton) {
  const repetido = menuLateral?.boton === boton;
  cerrarMenuLateral();
  if (repetido) return;
  const menu = document.getElementById(id), lateral = document.getElementById("chat-sidebar").getBoundingClientRect(), b = boton.getBoundingClientRect();
  menu.hidden = false;
  const alto = menu.offsetHeight, abajo = b.bottom - lateral.top + 4, sube = abajo + alto > lateral.height - 8;
  menu.classList.toggle("arriba", sube);
  menu.style.top = `${sube ? Math.max(8, b.top - lateral.top - alto - 4) : abajo}px`;
  boton.setAttribute("aria-expanded", "true");
  menuLateral = { menu, boton, chatId: boton.closest(".lat-chat")?.dataset.id || null };
  menu.querySelector("button").focus({ preventScroll: true, focusVisible: false });
}
export async function renderChatList() {
  const list = document.getElementById("chat-list"), personajeId = app.currentCharacter?.id;
  if (!personajeId) return;
  try {
    const chats = await listarChats(personajeId);
    if (app.currentCharacter?.id !== personajeId) return;
    app.chatsCache = chats;
    pintarListaChats();
    if (!chats.length && !app.currentChatId) ofrecerPrimerChat();
  } catch (err) {
    console.error("Error en renderChatList:", err);
    list.innerHTML = '<p class="lat-vacio">No se pudieron cargar tus chats. Vuelve a entrar al personaje para intentarlo.</p>';
  }
}
function mostrarChatVacio() {
  quitarAvisoResumen();
  pintarMedidorContexto(null);
  pintarModoChat();
  const messages = document.getElementById("chat-messages");
  messages.innerHTML = `<div class="chat-empty" id="chat-empty"><div class="chat-empty-icon">💬</div><h3 style="font-family:var(--font-display);color:var(--text-1);margin-bottom:.5rem">Comienza una conversación</h3><p>Selecciona un chat o crea uno nuevo</p></div>`;
}
function ofrecerPrimerChat() {
  const vacio = document.getElementById("chat-empty");
  if (!vacio) return;
  vacio.querySelector("h3").textContent = app.currentCharacter.nombre;
  vacio.querySelector("p").textContent = "Todavía no tienes chats aquí.";
  vacio.insertAdjacentHTML("beforeend", '<button type="button" class="btn btn-primary chat-empty-empezar">Empezar a chatear</button>');
  vacio.querySelector("button").addEventListener("click", () => chatNewBtn.click());
}
export async function seleccionarChat(chatId, { historialConocido = null } = {}) {
  guardarBorradorAhora();
  const vista = dejarVistaChat(), personaje = app.currentCharacter;
  app.currentChatId = chatId;
  app.historialCompleto = [];
  app.historialCargandoMas = false;
  restaurarBorrador(chatId);
  pintarModoChat();
  actualizarIndicadorUso();
  cargarNotasRol(chatId);
  prepararDiarioLocal(chatId);
  cargarFijados(chatId);
  if (app.currentGrupo) cargarMentesGrupo(chatId);
  document.querySelectorAll("#chat-list .lat-chat").forEach((i) => {
    const activo = i.dataset.id === chatId, abrir = i.querySelector(".lat-abrir");
    i.classList.toggle("active", activo);
    if (activo) abrir?.setAttribute("aria-current", "true");
    else abrir?.removeAttribute("aria-current");
  });
  const messages = document.getElementById("chat-messages");
  if (Array.isArray(historialConocido)) {
    app.historialCompleto = historialConocido.slice();
    app.historialTotalMensajes = app.historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant").length;
    app.historialTieneMas = false;
    app.chatOffset = app.historialTotalMensajes;
    renderizarChatPaginado();
    avisarResumenPendiente(chatId, app.historialCompleto);
    return;
  }
  messages.innerHTML = '<div style="text-align:center;color:var(--text-3);padding:2rem">Cargando mensajes...</div>';
  try {
    const resultadoInicial = await cargarHistorialChat(chatId, { paginado: true });
    if (vista !== vistaChat) return;
    let { mensajes } = resultadoInicial;
    if (mensajes.filter((m) => m.rol === "user" || m.rol === "assistant").length === 0 && personaje.saludo && generacionEnCurso?.chatId !== chatId) {
      const saludoMsg = { id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substr(2, 5), rol: "assistant", contenido: personaje.saludo };
      mensajes.push(saludoMsg);
      await actualizarHistorialChat(chatId, mensajes);
      if (vista !== vistaChat) return;
      resultadoInicial.totalMensajes = 1;
      resultadoInicial.hasMore = false;
    }
    app.historialCompleto = mensajes;
    app.historialTotalMensajes = resultadoInicial.totalMensajes;
    app.historialTieneMas = resultadoInicial.hasMore;
    app.chatOffset = app.historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant").length;
    renderizarChatPaginado();
    avisarResumenPendiente(chatId);
  } catch (err) {
    console.error("Error en seleccionarChat:", err);
    if (vista !== vistaChat) return;
    messages.innerHTML = `<p style="color:#fca5a5;text-align:center;padding:2rem">Error al cargar mensajes</p>`;
  }
}
const chatNewBtn = document.getElementById("chat-new-btn");
export async function crearChatDesdePortada(personajeId, texto) {
  if (chatNewBtn.dataset.creando || !app.currentCharacter) return;
  chatNewBtn.dataset.creando = "1";
  chatNewBtn.disabled = true;
  try {
    const nuevoId = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substr(2, 5), guion = ESCENAS_PORTADA[personajeId];
    let historialInicial = [];
    if (app.currentCharacter.saludo) {
      historialInicial = [{ id: nuevoId(), rol: "assistant", contenido: app.currentCharacter.saludo }];
      if (guion) historialInicial.push({ id: nuevoId(), rol: "user", contenido: guion.respuesta }, { id: nuevoId(), rol: "assistant", contenido: guion.replica });
    }
    const modoAnterior = leerModoChat();
    const chat = await crearNuevoChat(personajeId);
    guardarModoChat(chat.id, modoAnterior);
    await Promise.all([
      historialInicial.length ? ejecutarConRefresh(() => reemplazarHistorialNormalizado(chat.id, historialInicial)) : null,
      heredarNotasRol(personajeId, chat.id)
    ]);
    if (app.currentCharacter?.id !== personajeId) return;
    app.chatsCache = [chat, ...app.chatsCache.filter((c) => c.id !== chat.id)];
    pintarListaChats();
    if (window.innerWidth <= 768) document.getElementById("chat-sidebar").classList.remove("open");
    await seleccionarChat(chat.id, { historialConocido: historialInicial });
    chatInput.value = texto;
    chatInput.style.height = "auto";
    chatInput.style.height = Math.min(chatInput.scrollHeight, 150) + "px";
    actualizarEstadoBotonEnviar();
    guardarBorradorDe(chat.id, texto);
    showToast(`Tu respuesta a ${String(app.currentCharacter.nombre || "").trim().split(/\s+/)[0]} está lista. Envíala cuando quieras.`);
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    delete chatNewBtn.dataset.creando;
    chatNewBtn.disabled = false;
  }
}
const chatSearchInput = document.getElementById("chat-search-input");
const chatInput = document.getElementById("chat-input"), chatSendBtn = document.getElementById("chat-send-btn");
const tecladoTactil = window.matchMedia("(pointer: coarse)");
async function cargarMensajesAnteriores() {
  if (!app.currentChatId || app.historialCargandoMas || !app.historialTieneMas) return;
  app.historialCargandoMas = true;
  renderizarChatPaginado({ scrollToBottom: false });
  const vista = vistaChat;
  try {
    const actuales = app.historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant");
    const resultado = await cargarHistorialChat(app.currentChatId, { paginado: true, offset: actuales.length, limit: CHAT_LIMITE });
    if (vista !== vistaChat) return;
    const anteriores = resultado.mensajes.filter((m) => m.rol === "user" || m.rol === "assistant");
    const resumen = app.historialCompleto.find((m) => m.rol === "summary") || resultado.mensajes.find((m) => m.rol === "summary");
    const idsActuales = new Set(actuales.filter((m) => m.id).map((m) => m.id));
    const anterioresUnicos = anteriores.filter((m) => !m.id || !idsActuales.has(m.id));
    app.historialCompleto = [...resumen ? [resumen] : [], ...anterioresUnicos, ...actuales];
    app.historialTotalMensajes = resultado.totalMensajes;
    app.historialTieneMas = resultado.hasMore && anterioresUnicos.length > 0;
    app.chatOffset = app.historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant").length;
  } catch (err) {
    console.error("Error cargando mensajes anteriores:", err);
    showToast(`❌ ${err.message}`, "error");
  } finally {
    if (vista === vistaChat) {
      app.historialCargandoMas = false;
      renderizarChatPaginado({ scrollToBottom: false, preserveScroll: true });
    }
  }
}
export function renderizarChatPaginado(opciones = {}) {
  const { scrollToBottom = true, preserveScroll = false } = opciones, messages = document.getElementById("chat-messages");
  let prevScrollHeight = 0, prevScrollTop = 0;
  if (preserveScroll) {
    prevScrollHeight = messages.scrollHeight;
    prevScrollTop = messages.scrollTop;
  }
  messages.innerHTML = "";
  const mensajesAMostrar = app.historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant");
  const fragment = document.createDocumentFragment();
  if (app.historialTieneMas || app.historialCargandoMas) {
    const restantes = Math.max(app.historialTotalMensajes - mensajesAMostrar.length, 0), loadMore = document.createElement("button");
    loadMore.className = "load-more-btn";
    loadMore.type = "button";
    loadMore.disabled = app.historialCargandoMas;
    loadMore.setAttribute("aria-label", "Cargar mensajes anteriores");
    loadMore.innerHTML = app.historialCargandoMas ? "<span>⏳ Cargando mensajes anteriores…</span>" : `<svg viewBox="0 0 24 24"><polyline points="18 15 12 9 6 15"></polyline></svg>Cargar ${Math.min(CHAT_LIMITE, restantes || CHAT_LIMITE)} mensajes anteriores`;
    if (!app.historialCargandoMas) loadMore.addEventListener("click", cargarMensajesAnteriores);
    fragment.appendChild(loadMore);
  }
  if (app.currentGrupo && !mensajesAMostrar.length && !app.historialTieneMas) fragment.appendChild(tarjetaInicioGrupo());
  mensajesAMostrar.forEach((m) => agregarBubble(contenidoVariante(m), m.rol, false, m.id, false, fragment, m));
  messages.appendChild(fragment);
  reponerBurbujaEnCurso();
  pintarFijados(true);
  actualizarEstadoBotonEnviar();
  refrescarPreviaChat(generacionEnCurso?.chatId === app.currentChatId);
  if (preserveScroll) requestAnimationFrame(() => requestAnimationFrame(() => {
    messages.scrollTop = prevScrollTop + (messages.scrollHeight - prevScrollHeight);
  }));
  else if (document.getElementById("sugerencias")) messages.scrollTop = 0;
  else if (scrollToBottom) scrollChatToBottom(true);
}
export function agregarBubble(texto, rol, conTyping = false, mensajeId = null, autoScroll = true, parent = null, mensaje = null) {
  const container = parent || document.getElementById("chat-messages"), div = document.createElement("div");
  div.className = `message-bubble ${rol}`;
  if (mensajeId) div.dataset.mensajeId = mensajeId;
  if (conTyping) div.innerHTML = `<div class="typing-indicator"><span></span><span></span><span></span></div>`;
  else {
    div.innerHTML = rol === "assistant" ? app.currentGrupo ? htmlBurbujaGrupo(div, texto) : renderMarkdown(texto) : renderTextoUsuario(texto);
    div.dataset.originalText = texto;
    agregarBotones(div, rol);
    aplicarAvisoRespuestaIncompleta(div);
    if (mensaje) aplicarVariantesUI(div, mensaje);
  }
  container.appendChild(div);
  if (autoScroll && !parent) scrollChatToBottom();
  return div;
}
export function agregarBotones(bubble, rol) {
  const oldActions = bubble.querySelector(".message-actions");
  if (oldActions) oldActions.remove();
  const actionsDiv = document.createElement("div");
  actionsDiv.className = "message-actions";
  let buttonsHTML = "";
  buttonsHTML += `<button type="button" class="btn-message btn-copy" title="Copiar mensaje"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>Copiar</button>`;
  buttonsHTML += `<button type="button" class="btn-message btn-delete-msg" title="Eliminar mensaje" aria-label="Eliminar este mensaje"><svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6M14 11v6"></path><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>Eliminar</button>`;
  const esAvisoNormas = rol === "assistant" && razonAvisoNormas(app.currentGrupo ? autorMensajeGrupo(bubble.dataset.originalText).texto : bubble.dataset.originalText) !== null;
  if (!esAvisoNormas && bubble.dataset.mensajeId) {
    const fijado = estaFijado(bubble.dataset.mensajeId);
    buttonsHTML += `<button type="button" class="btn-message btn-pin" aria-pressed="${fijado}" title="${fijado ? "Quitar de los mensajes fijados" : "Fijar: la IA lo recordará siempre, tal cual"}"><svg viewBox="0 0 24 24"><path d="M9 4h6l-1 6 4 4H6l4-4z"></path><line x1="12" y1="14" x2="12" y2="21"></line></svg><span class="btn-pin-texto">${fijado ? "Fijado" : "Fijar"}</span></button>`;
  }
  if (rol === "user") {
    buttonsHTML += `<button type="button" class="btn-message btn-edit-msg" title="Editar mensaje"><svg viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>Editar</button>`;
  } else if (rol === "assistant" && !esAvisoNormas) {
    if (vozDisponible) buttonsHTML += `<button type="button" class="btn-message btn-leer" title="Leer en voz alta" aria-pressed="false">${ICONO_ALTAVOZ}Leer</button>`;
    buttonsHTML += `<button type="button" class="btn-message btn-regenerate" data-mensaje-id="${bubble.dataset.mensajeId || ""}" title="Regenerar respuesta"><svg viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.63 4.36a9 9 0 0 0 14.85-3.36L23 14"></path></svg>Regenerar</button>`;
  }
  actionsDiv.innerHTML = buttonsHTML;
  bubble.appendChild(actionsDiv);
}
export function mostrarErrorRateLimit(bubble, errorMessage, actionType, actionData) {
  if (app.rateLimitTimer) {
    clearInterval(app.rateLimitTimer);
    app.rateLimitTimer = null;
  }
  let segundos = 60;
  const match = errorMessage.match(/(\d+)\s*seconds?/i);
  if (match) segundos = parseInt(match[1]) || 60;
  app.rateLimitCountdown = segundos;
  app.pendingAction = actionType;
  app.pendingData = actionData;
  const messages = document.getElementById("chat-messages");
  const div = document.createElement("div");
  div.className = "message-bubble error";
  div.style.maxWidth = "90%";
  const updateContent = () => {
    div.innerHTML = `<div style="display:flex;flex-direction:column;gap:.5rem;"><span style="color:#fca5a5;">⏳ Límite de peticiones excedido. Espera <strong>${app.rateLimitCountdown}s</strong> para reintentar.</span><div style="display:flex;gap:.5rem;justify-content:flex-end;margin-top:.3rem;"><button type="button" class="btn-message btn-retry" style="${app.rateLimitCountdown > 0 ? "opacity:.5;pointer-events:none;" : ""}"><svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.63 4.36a9 9 0 0 0 14.85-3.36L23 14"></path></svg>Reintentar</button></div></div>`;
  };
  updateContent();
  if (bubble) {
    bubble.innerHTML = div.innerHTML;
    bubble.className = "message-bubble error";
    bubble._rateLimitDiv = div;
  } else {
    messages.appendChild(div);
    window._rateLimitBubble = div;
  }
  app.rateLimitTimer = setInterval(() => {
    app.rateLimitCountdown--;
    if (app.rateLimitCountdown <= 0) {
      clearInterval(app.rateLimitTimer);
      app.rateLimitTimer = null;
      const targetBubble = bubble || window._rateLimitBubble;
      if (targetBubble) {
        const btn = targetBubble.querySelector(".btn-retry");
        if (btn) {
          btn.style.opacity = "1";
          btn.style.pointerEvents = "auto";
        }
        const span = targetBubble.querySelector("span");
        if (span) span.innerHTML = "⏳ Límite de peticiones excedido. <strong>¡Ya puedes reintentar!</strong>";
      }
    } else {
      const targetBubble = bubble || window._rateLimitBubble;
      if (targetBubble) {
        const span = targetBubble.querySelector("span");
        if (span) span.innerHTML = `⏳ Límite de peticiones excedido. Espera <strong>${app.rateLimitCountdown}s</strong> para reintentar.`;
      }
    }
  }, 1e3);
  if (app.rateLimitRetryHandler) document.removeEventListener("click", app.rateLimitRetryHandler);
  const retryHandler = (e) => {
    const btn = e.target.closest(".btn-retry");
    if (!btn) return;
    if (app.rateLimitCountdown > 0) return;
    if (app.rateLimitTimer) {
      clearInterval(app.rateLimitTimer);
      app.rateLimitTimer = null;
    }
    const targetBubble = bubble || window._rateLimitBubble;
    if (targetBubble) targetBubble.remove();
    if (window._rateLimitBubble) delete window._rateLimitBubble;
    if (app.pendingAction === "send") reintentarRespuestaAsistente(app.pendingData.bubbleIA, app.pendingData.text);
    else if (app.pendingAction === "regenerate") {
      const { mensajeId, bubbleElement, giro, cortes } = app.pendingData;
      regenerarRespuesta(mensajeId, bubbleElement, { giro, cortes });
    }
    app.pendingAction = null;
    app.pendingData = null;
    if (app.rateLimitRetryHandler) {
      document.removeEventListener("click", app.rateLimitRetryHandler);
      app.rateLimitRetryHandler = null;
    }
  };
  app.rateLimitRetryHandler = retryHandler;
  document.addEventListener("click", retryHandler);
}
export { comunidad, misChatsEstado, historiasMenu, chatInput, chatSendBtn, tecladoTactil };
export function iniciar() {
document.getElementById("characters-container")?.addEventListener("click", (e) => {
  const like = e.target.closest(".btn-like");
  if (like) {
    e.stopPropagation();
    if (!like.disabled) alternarLike(like);
    return;
  }
  const share = e.target.closest(".btn-share");
  if (share) {
    e.stopPropagation();
    cerrarMenusTarjetas();
    compartirPersonaje(share.dataset.id, share.dataset.nombre || "este personaje");
  }
});
document.addEventListener("click", (e) => cerrarMenusTarjetas(e.target.closest?.(".pj-sup")));
document.addEventListener("keydown", (e) => {
  const abierto = e.key === "Escape" && document.querySelector(".pj-sup[open]");
  if (!abierto) return;
  e.stopPropagation();
  abierto.open = false;
  abierto.querySelector("summary").focus();
}, true);
seguirPuntero(document.getElementById("characters-container"), ".pj", "inclinada", 9);
seguirPuntero(document.getElementById("chat-sidebar"), ".lat-portada", "mirando", 0);
document.getElementById("form-report")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!reportePersonajeId || !app.currentUser) return;
  const btn = e.target.querySelector('button[type="submit"]');
  const motivo = document.getElementById("report-motivo").value;
  const detalle = document.getElementById("report-detalle").value.trim().slice(0, 500) || null;
  btn.disabled = true;
  try {
    const { error } = await app.sbClient.from("reportes_personajes").insert({ personaje_id: reportePersonajeId, reportado_por: app.currentUser.id, motivo, detalle });
    if (error) {
      if (error.code === "23505") {
        closeModal("report-modal");
        showToast("Ya habías reportado este personaje. Gracias");
        return;
      }
      if (esErrorTablaInexistente(error)) throw new Error("Los reportes todavía no están activados en el servidor");
      throw new Error(error.message);
    }
    closeModal("report-modal");
    showToast("✅ Reporte enviado. Gracias por ayudar a cuidar la Comunidad");
  } catch (err) {
    showToast(`❌ ${err.message}`, "error");
  } finally {
    btn.disabled = false;
  }
});
document.getElementById("metricas-dias")?.addEventListener("click", (e) => {
  const b = e.target.closest("[data-dias]");
  if (b) abrirMetricas(Number(b.dataset.dias));
});
document.getElementById("btn-metricas-recargar")?.addEventListener("click", () => abrirMetricas());
document.getElementById("reportes-lista")?.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-accion]");
  if (!btn) return;
  const item = btn.closest(".reporte-item"), pid = item?.dataset.personajeId;
  if (!pid) return;
  const retirar = btn.dataset.accion === "retirar";
  if (retirar && !await confirmarSAIR("¿Retirar este personaje de la Comunidad?", "Pasará a ser privado y su autor no podrá volver a publicarlo.", { aceptar: "Retirar", peligro: true })) return;
  item.querySelectorAll("button").forEach((b) => b.disabled = true);
  try {
    const { error } = retirar ? await app.sbClient.rpc("retirar_personaje_reportado", { p_personaje_id: pid }) : await app.sbClient.from("reportes_personajes").delete().eq("personaje_id", pid);
    if (error) throw new Error(error.message);
    showToast(retirar ? "✅ Personaje retirado de la Comunidad" : "Reportes descartados");
    if (retirar && app.currentView === "community") cargarComunidad(true);
    abrirReportes();
  } catch (err) {
    showToast(`❌ ${err.message}`, "error");
    item.querySelectorAll("button").forEach((b) => b.disabled = false);
  }
});
document.getElementById("characters-container").addEventListener("click", async (e) => {
  const b = e.target.closest(".nv button");
  if (!b) return;
  if (b.matches(".nv-autor") && b.dataset.username) abrirPerfilBuscado(b.dataset.username);
  else if (b.matches(".nv-todas")) {
    document.querySelectorAll(".nv-lista details[hidden]").forEach((d) => d.hidden = false);
    b.remove();
  } else if (b.matches(".nv-borrar")) {
    if (!await confirmarSAIR("¿Eliminar este aviso?", "Dejará de verse para todos.", { aceptar: "Eliminar", peligro: true })) return;
    try {
      await fetchWithRetry(() => eliminarAnuncio(b.dataset.id));
      showToast("Aviso eliminado");
      olvidarCacheAnuncios();
      renderAnuncios();
    } catch (err) {
      showToast(err.message, "error");
    }
  }
});
document.getElementById("characters-container").addEventListener("submit", async (e) => {
  if (e.target.id !== "form-anuncio") return;
  e.preventDefault();
  const titulo = document.getElementById("anuncio-titulo").value.trim(), contenido = document.getElementById("anuncio-contenido").value.trim(), btn = e.target.querySelector('button[type="submit"]');
  if (!titulo || !contenido || btn.disabled) return;
  btn.disabled = true;
  try {
    await fetchWithRetry(() => crearAnuncio(titulo, contenido));
    showToast("Aviso publicado");
    olvidarCacheAnuncios();
    renderAnuncios();
  } catch (err) {
    showToast(err.message, "error");
    btn.disabled = false;
  }
});
document.getElementById("btn-nuevo-personaje").addEventListener("click", () => {
  abrirEditorPersonaje(null);
});
document.getElementById("intensity-picker").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) marcarIntensidad(b.dataset.value);
});
document.getElementById("form-personaje").addEventListener("submit", async (e) => {
  e.preventDefault();
  const falta = faltantesPersonaje()[0];
  if (falta) {
    if (falta.id === "avatar-preview-container") avisarFaltaFotoPersonaje();
    else {
      showToast(`Falta ${falta.texto}`, "error");
      irACampoPersonaje(falta.id);
    }
    return;
  }
  const btn = document.getElementById("btn-crear-personaje"), originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Guardando...";
  try {
    const fd = new FormData(e.target);
    const datos = {
      nombre: fd.get("nombre"),
      descripcion_corta: fd.get("descripcion_corta"),
      personalidad: fd.get("personalidad"),
      escenario: fd.get("escenario"),
      ejemplos: fd.get("ejemplos"),
      saludo: fd.get("saludo"),
      publico: document.getElementById("char-publico").checked,
      themeColor: colorHexValido(document.getElementById("char-color").value),
      tags: etiquetasSeleccionadas(),
      intensidad: normalizarIntensidad(document.getElementById("char-intensidad").value)
    };
    const id = document.getElementById("char-id").value;
    if (id) {
      const updated = await actualizarPersonaje(id, datos);
      actualizarAvatarEnUI(updated);
      showToast("✅ Personaje actualizado");
    } else {
      const created = await crearPersonaje(datos);
      showToast("✅ Personaje creado");
    }
    closeModal("character-modal");
    CACHE.personajes = null;
    CACHE.cacheTime.personajes = 0;
    CACHE.personajesComunidad = null;
    CACHE.cacheTime.personajesComunidad = 0;
    renderCharacters();
  } catch (err) {
    showToast(`❌ ${err.message}`, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
});
document.querySelectorAll("[data-saludo]").forEach((b) => b.addEventListener("click", () => verSaludo(b.dataset.saludo === "ver")));
for (const [id, siguiente] of [["char-nombre", "char-desc"], ["char-desc", "char-saludo"]]) document.getElementById(id).addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  e.preventDefault();
  irACampoPersonaje(siguiente);
});
document.getElementById("cre-aura").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) setAuraColorUI(b.dataset.color, true);
});
document.getElementById("btn-ai-crear").addEventListener("click", () => {
  const panel = document.getElementById("ai-assistant");
  const cerrado = panel.classList.toggle("hidden");
  document.getElementById("btn-ai-crear").setAttribute("aria-expanded", String(!cerrado));
  actualizarBotonGenerarIA();
  if (!panel.classList.contains("hidden")) document.getElementById("ai-idea").focus();
});
document.getElementById("btn-ai-generar").addEventListener("click", generarPersonajeConIA);
document.getElementById("btn-ai-completar").addEventListener("click", completarPersonajeDesdeSaludo);
document.getElementById("btn-ai-cancel").addEventListener("click", () => cerrarIdeaIA());
document.getElementById("ai-idea").addEventListener("input", actualizarContadorIdeaIA);
formularioPersonaje.addEventListener("input", actualizarVistaPersonaje);
formularioPersonaje.addEventListener("change", actualizarVistaPersonaje);
formularioPersonaje.addEventListener("click", (e) => {
  const insertar = e.target.closest(".char-insertar");
  if (insertar) insertarEnEjemplos(insertar.dataset.insertar);
  actualizarVistaPersonaje();
});
seguirPuntero(formularioPersonaje, ".cre-retrato", "mirando", 0);
formularioPersonaje.querySelectorAll(".cre-ficha > summary").forEach((s) => s.addEventListener("click", () => {
  const ficha = s.parentElement;
  if (ficha.open) return;
  setTimeout(() => {
    if (ficha.open) ficha.scrollIntoView({ block: "nearest", behavior: animacionesCompletas() ? "smooth" : "auto" });
  }, animacionesCompletas() ? 340 : 0);
}));
document.getElementById("public-profile-pjs")?.addEventListener("click", (e) => {
  const b = e.target.closest(".public-profile-pj");
  if (!b) return;
  closeModal("public-profile-modal");
  abrirChatConPersonaje(b.dataset.id);
});
document.getElementById("characters-container").addEventListener("click", (e) => {
  const persona = e.target.closest("[data-persona]")?.dataset.persona;
  if (persona) abrirPerfilBuscado(persona);
});
document.getElementById("characters-container").addEventListener("pointerover", (e) => {
  const fila = e.target.closest(".mh-fila[data-clave]");
  if (fila && fila.dataset.clave !== misChatsEstado.ver && e.pointerType === "mouse" && window.innerWidth > 860) verHistoria(fila.dataset.clave);
});
document.getElementById("characters-container").addEventListener("focusin", (e) => {
  const fila = e.target.closest(".mh-fila[data-clave]");
  if (fila && window.innerWidth > 860) verHistoria(fila.dataset.clave);
});
document.getElementById("characters-container").addEventListener("click", async (e) => {
  const abrir = e.target.closest("[data-historia]");
  if (!abrir || abrir.disabled) return;
  abrir.disabled = true;
  try {
    await abrirHistoria(abrir.dataset);
  } finally {
    abrir.disabled = false;
  }
});
document.getElementById("btn-menu-principal")?.addEventListener("click", () => {
  if (document.getElementById("menu-principal")?.classList.contains("abierto")) cerrarMenuPrincipal();
  else abrirMenuPrincipal();
});
document.getElementById("btn-menu-cerrar")?.addEventListener("click", () => cerrarMenuPrincipal());
document.getElementById("menu-principal")?.addEventListener("click", (e) => {
  const accion = e.target.closest("[data-menu-accion]")?.dataset.menuAccion;
  if (accion === "rol") abrirAjustesRol();
  else if (accion === "ajustes") {
    cerrarMenuPrincipal(false);
    abrirAjustes();
  } else if (accion === "perfil") {
    cerrarMenuPrincipal(false);
    document.getElementById("user-badge").click();
  } else if (e.target.closest(".mp-historia")) {
    cerrarMenuPrincipal(false);
    abrirHistoria(e.target.closest(".mp-historia").dataset);
  }
});
document.getElementById("menu-principal-fondo")?.addEventListener("click", () => cerrarMenuPrincipal());
document.addEventListener("keydown", (e) => {
  const menu = document.getElementById("menu-principal");
  if (!menu?.classList.contains("abierto")) return;
  if (e.key === "Escape") {
    e.stopPropagation();
    cerrarMenuPrincipal();
  } else if (e.key === "Tab") {
    const enfocables = [...menu.querySelectorAll("button:not([disabled]):not([hidden])")].filter((b) => b.offsetParent);
    if (!enfocables.length) return;
    const primero = enfocables[0], ultimo = enfocables[enfocables.length - 1];
    if (!menu.contains(document.activeElement)) {
      e.preventDefault();
      (e.shiftKey ? ultimo : primero).focus();
    } else if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primero.focus();
    }
  }
}, true);
["bs-sec", "bi"].forEach((id) => document.getElementById(id).addEventListener("click", (e) => {
  const ir = e.target.closest("[data-ir]")?.dataset.ir;
  if (!ir) return;
  if (ir === app.currentView && window.scrollY > 4) window.scrollTo({ top: 0, behavior: animacionesCompletas() ? "smooth" : "auto" });
  else document.querySelector(`.dashboard-tab[data-view="${ir}"]`)?.click();
}));
if ("ResizeObserver" in window) new ResizeObserver(moverMarcaBarra).observe(document.getElementById("bs-sec"));
window.addEventListener("scroll", () => document.getElementById("bs").classList.toggle("baja", window.scrollY > 4), { passive: true });
document.querySelectorAll(".dashboard-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    if (!tab.dataset.view) return;
    cerrarMenuPrincipal(false);
    document.querySelectorAll(".dashboard-tab").forEach((t) => {
      t.classList.toggle("active", t === tab);
      if (t === tab) t.setAttribute("aria-current", "page");
      else t.removeAttribute("aria-current");
    });
    app.currentView = tab.dataset.view;
    const vista = VISTAS_DASHBOARD[app.currentView];
    document.getElementById("btn-nuevo-personaje").style.display = app.currentView === "my-characters" ? "" : "none";
    marcarSeccionBarra(vista.titulo);
    window.scrollTo(0, 0);
    vista.pintar();
  });
});
document.addEventListener("click", (e) => {
  if (menuLateral && !menuLateral.boton.contains(e.target)) cerrarMenuLateral();
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !menuLateral) return;
  e.stopPropagation();
  cerrarMenuLateral(true);
}, true);
document.getElementById("chat-list").addEventListener("scroll", () => cerrarMenuLateral(), { passive: true });
document.getElementById("chat-opciones-btn").addEventListener("click", (e) => abrirMenuLateral("lat-menu-portada", e.currentTarget));
document.getElementById("chat-search-btn").addEventListener("click", () => {
  alternarBuscadorChats(document.getElementById("chat-list-search").hidden);
  pintarListaChats();
});
document.getElementById("lat-renombrar").addEventListener("click", () => {
  const chat = app.chatsCache.find((c) => c.id === menuLateral?.chatId), item = menuLateral?.boton.closest(".lat-chat");
  cerrarMenuLateral();
  if (chat && item) editarTituloChat(item, chat);
});
document.getElementById("lat-eliminar").addEventListener("click", () => {
  const id = menuLateral?.chatId;
  cerrarMenuLateral();
  if (id) borrarChatDeLista(id);
});
chatNewBtn.addEventListener("click", async () => {
  if (chatNewBtn.dataset.creando) return;
  chatNewBtn.dataset.creando = "1";
  chatNewBtn.disabled = true;
  const personajeId = app.currentCharacter?.id;
  try {
    let historialInicial = [];
    if (app.currentCharacter.saludo) {
      historialInicial = [{ id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substr(2, 5), rol: "assistant", contenido: app.currentCharacter.saludo }];
    }
    const modoAnterior = leerModoChat();
    const chat = await crearNuevoChat(personajeId);
    guardarModoChat(chat.id, modoAnterior);
    const [, notasHeredadas] = await Promise.all([
      historialInicial.length ? ejecutarConRefresh(() => reemplazarHistorialNormalizado(chat.id, historialInicial)) : null,
      heredarNotasRol(personajeId, chat.id)
    ]);
    if (app.currentCharacter?.id !== personajeId) return;
    app.chatsCache = [chat, ...app.chatsCache.filter((c) => c.id !== chat.id)];
    pintarListaChats();
    document.querySelector(`#chat-list .lat-chat[data-id="${chat.id}"]`)?.classList.add("recien");
    if (window.innerWidth <= 768) document.getElementById("chat-sidebar").classList.remove("open");
    await seleccionarChat(chat.id, { historialConocido: historialInicial });
    showToast(notasHeredadas ? "Nuevo chat creado · 📝 Notas para Rol heredadas del chat anterior" : "Nuevo chat creado");
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    delete chatNewBtn.dataset.creando;
    chatNewBtn.disabled = false;
  }
});
document.getElementById("chat-back-btn").addEventListener("click", () => {
  guardarBorradorAhora();
  detenerLectura();
  detenerDictado();
  const chatViewEl = document.getElementById("chat-view");
  chatViewEl.style.removeProperty("--pink");
  chatViewEl.style.removeProperty("--pink-glow");
  chatViewEl.style.removeProperty("--grad-main");
  chatViewEl.style.removeProperty("--grad-main-hover");
  document.getElementById("chat-view").classList.remove("visible");
  document.getElementById("dashboard").style.display = "block";
  document.body.style.overflow = "";
  dejarVistaChat();
  app.currentCharacter = null;
  app.currentChatId = null;
  salirModoGrupo();
  renderCharacters();
});
document.getElementById("btn-immersive").addEventListener("click", () => {
  const chatView = document.getElementById("chat-view"), btn = document.getElementById("btn-immersive");
  chatView.classList.toggle("immersive");
  if (chatView.classList.contains("immersive")) {
    btn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>`;
    btn.title = "Salir del modo inmersivo";
    showToast("🎯 Modo inmersivo activado");
  } else {
    btn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>`;
    btn.title = "Modo inmersivo";
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "F11" && document.getElementById("chat-view").classList.contains("visible")) {
    e.preventDefault();
    document.getElementById("btn-immersive").click();
  }
});
document.getElementById("chat-export-btn").addEventListener("click", async () => {
  if (!app.currentChatId) {
    showToast("Selecciona un chat primero", "error");
    return;
  }
  try {
    const { mensajes } = await cargarHistorialCompleto(app.currentChatId), fecha = (/* @__PURE__ */ new Date()).toISOString().split("T")[0], nombreChar = app.currentCharacter?.nombre || "chat", nombreArchivo = `${nombreChar}_${app.currentChatId.substring(0, 8)}_${fecha}`;
    const data = { format_version: 4, character: { id: app.currentCharacter.id, name: app.currentCharacter.nombre, system_prompt: app.currentCharacter.system_prompt }, export_date: (/* @__PURE__ */ new Date()).toISOString(), notes: obtenerNotasRolActual(), diary: obtenerDiarioActual(), messages: mensajes.map((m) => {
      const item = { id: m.id || null, role: m.rol, content: m.contenido, timestamp: m.creado_en || null, summary_version: m.summary_version || null };
      if (m.rol === "summary" && m.hasta) item.covers_until = m.hasta;
      if (Array.isArray(m.variantes) && m.variantes.length) {
        item.variants = m.variantes;
        item.active_variant = Number(m.variante_activa) || 0;
      }
      return item;
    }) };
    const contenido = JSON.stringify(data, null, 2), blob = new Blob([contenido], { type: "application/json" }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url;
    a.download = `${nombreArchivo}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("✅ Chat exportado como JSON");
  } catch (err) {
    console.error("Error al exportar:", err);
    showToast("❌ Error al exportar", "error");
  }
});
if (chatSearchInput) {
  chatSearchInput.addEventListener("input", () => {
    app.filtroChats = chatSearchInput.value.trim();
    pintarListaChats();
  });
}
chatInput.addEventListener("input", () => {
  chatInput.style.height = "auto";
  chatInput.style.height = Math.min(chatInput.scrollHeight, 150) + "px";
  actualizarEstadoBotonEnviar();
});
chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !tecladoTactil.matches) {
    e.preventDefault();
    if (!chatSendBtn.disabled && chatInput.value.trim()) enviarMensaje();
  }
});
chatSendBtn.addEventListener("click", () => {
  if (!chatInput.value.trim() && chatSendBtn.classList.contains("modo-seguir")) seguirEscena();
  else enviarMensaje();
});
document.getElementById("chat-import-btn").addEventListener("click", () => {
  document.getElementById("chat-import-file").click();
});
document.getElementById("chat-import-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.name.endsWith(".json")) {
    showToast("❌ Solo se permiten archivos JSON", "error");
    e.target.value = "";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    showToast("❌ Archivo demasiado grande (máx. 5MB)", "error");
    e.target.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!data.character || !data.messages || !Array.isArray(data.messages)) {
        throw new Error("Estructura JSON inválida");
      }
      if (data.messages.length > 5e3) {
        throw new Error("Demasiados mensajes (máx. 5000)");
      }
      if (!app.currentCharacter) {
        showToast("❌ Selecciona un personaje primero", "error");
        return;
      }
      if (data.character.id !== app.currentCharacter.id) {
        if (!await confirmarSAIR("¿Importar de todos modos?", `Este chat es de «${data.character.name}», pero estás en «${app.currentCharacter.nombre}».`, { aceptar: "Importar" })) {
          return;
        }
      }
      const rolesPermitidos = ["user", "assistant", "summary"];
      const nuevoId = () => crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
      const mapaIds = /* @__PURE__ */ new Map();
      const historial = data.messages.filter((m) => m && typeof m.content === "string" && rolesPermitidos.includes(m.role)).slice(0, 5e3).map((m) => {
        const id = nuevoId();
        if (typeof m.id === "string" && m.id) mapaIds.set(m.id, id);
        const item = { id, rol: m.role, contenido: String(m.content).slice(0, m.role === "summary" ? 2e4 : 8e3), creado_en: m.timestamp || null };
        if (m.role === "summary") {
          item.summary_version = Number(m.summary_version) || 1;
          if (typeof m.covers_until === "string") item.hastaOriginal = m.covers_until;
        } else if (Array.isArray(m.variants)) {
          const v = m.variants.filter((x) => typeof x === "string").slice(0, 10).map((x) => x.slice(0, 8e3));
          if (v.length) {
            item.variantes = v;
            item.variante_activa = Math.min(Math.max(0, Number(m.active_variant) || 0), v.length - 1);
          }
        }
        return item;
      });
      historial.forEach((m) => {
        if (m.hastaOriginal) {
          m.hasta = mapaIds.get(m.hastaOriginal) || null;
          delete m.hastaOriginal;
        }
      });
      if (!historial.some((m) => m.rol === "user" || m.rol === "assistant")) {
        throw new Error("No hay mensajes válidos para importar");
      }
      const nuevoChat = await crearNuevoChat(app.currentCharacter.id);
      await actualizarHistorialChat(nuevoChat.id, historial);
      if (typeof data.notes === "string" && data.notes.trim()) await guardarNotasRol(nuevoChat.id, data.notes.slice(0, 8e3));
      const diarioImportado = normalizarDiario(data.diary);
      if (diarioImportado) await guardarDiario(nuevoChat.id, diarioImportado);
      await renderChatList();
      await seleccionarChat(nuevoChat.id);
      showToast(`✅ Chat importado (${historial.filter((m) => m.rol !== "summary").length} mensajes${historial.some((m) => m.rol === "summary") ? " + resumen" : ""})`);
    } catch (err) {
      console.error("Error al importar:", err);
      showToast(`❌ Error al importar: ${err.message}`, "error");
    }
  };
  reader.readAsText(file);
  e.target.value = "";
});
}
