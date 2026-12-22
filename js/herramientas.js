const POLITICAS_ACEPTADAS_KEY = "sair1_politicas_aceptadas";
const POLITICAS_VERSION = "2026-11-27b";
const politicasModal = document.getElementById("politicas-modal");
function verificarPoliticas() {
  if (!currentUser) return;
  const aceptadas = localStorage.getItem(POLITICAS_ACEPTADAS_KEY) === POLITICAS_VERSION;
  politicasModal.querySelector(".politicas-modal").classList.remove("solo-lectura");
  if (!aceptadas) {
    politicasModal.classList.add("visible");
    politicasModal._preventClose = true;
    document.querySelectorAll(".modal-overlay").forEach((m) => {
      if (m.id !== "politicas-modal") {
        m.style.pointerEvents = "none";
        m.style.opacity = "0.3";
      }
    });
    console.log("🔒 Políticas no aceptadas - modal mostrado");
  } else {
    politicasModal.classList.remove("visible");
    document.querySelectorAll(".modal-overlay").forEach((m) => {
      if (m.id !== "politicas-modal") {
        m.style.pointerEvents = "";
        m.style.opacity = "";
      }
    });
    console.log("✅ Políticas ya aceptadas");
  }
}
document.getElementById("btn-aceptar-politicas").addEventListener("click", function() {
  localStorage.setItem(POLITICAS_ACEPTADAS_KEY, POLITICAS_VERSION);
  politicasModal._preventClose = false;
  politicasModal.classList.remove("visible");
  document.querySelectorAll(".modal-overlay").forEach((m) => {
    if (m.id !== "politicas-modal") {
      m.style.pointerEvents = "";
      m.style.opacity = "";
    }
  });
  showToast("✅ Privacidad y Términos aceptados", "success");
  setTimeout(mostrarNovedadesSiToca, 800);
  console.log("✅ Políticas aceptadas por el usuario");
});
document.getElementById("btn-rechazar-politicas")?.addEventListener("click", async function() {
  if (await confirmarSAIR("¿Rechazar y cerrar sesión?", "Sin aceptar la Privacidad y los Términos no puedes usar SAIR. Se cerrará tu sesión.", { aceptar: "Rechazar y salir", cancelar: "Volver", peligro: true })) {
    if (sbClient) {
      sbClient.auth.signOut().then(() => {
        localStorage.removeItem(POLITICAS_ACEPTADAS_KEY);
        currentUser = null;
        userRole = null;
        userUsername = null;
        userRoleName = null;
        limpiarCacheUsuario();
        document.querySelectorAll(".modal-overlay.visible").forEach((m) => m.classList.remove("visible"));
        document.getElementById("chat-view").classList.remove("visible");
        document.getElementById("dashboard").classList.remove("visible");
        document.getElementById("auth-screen").classList.remove("visible");
        settingsBtn.classList.add("hidden");
        showAuth();
        showToast("👋 Has rechazado las políticas", "error");
      }).catch((err) => {
        showToast("Error al cerrar sesión", "error");
      });
    } else {
      window.location.reload();
    }
  }
});
politicasModal.addEventListener("click", function(e) {
  if (e.target === politicasModal && politicasModal._preventClose) {
    e.stopPropagation();
  }
});
function mostrarPestanaPoliticas(cual) {
  document.querySelectorAll(".politicas-tab").forEach((t) => {
    const activa = t.dataset.politica === cual;
    t.classList.toggle("active", activa);
    t.setAttribute("aria-selected", activa ? "true" : "false");
  });
  document.getElementById("politicas-privacidad").hidden = cual !== "privacidad";
  document.getElementById("politicas-terminos").hidden = cual !== "terminos";
  const panel = document.getElementById(cual === "terminos" ? "politicas-terminos" : "politicas-privacidad");
  panel.scrollTop = 0;
  const overlay = document.getElementById("politicas-modal");
  if (overlay.scrollTop > 0) overlay.scrollTop = 0;
}
document.querySelectorAll(".politicas-tab").forEach((t) => t.addEventListener("click", () => mostrarPestanaPoliticas(t.dataset.politica)));
function abrirPoliticas(cual = "privacidad") {
  mostrarPestanaPoliticas(cual);
  const modal = document.getElementById("politicas-modal");
  modal.querySelector(".politicas-modal").classList.toggle("solo-lectura", !currentUser || localStorage.getItem(POLITICAS_ACEPTADAS_KEY) === POLITICAS_VERSION);
  modal._preventClose = false;
  modal.classList.add("visible");
  modal.addEventListener("click", function handler(e) {
    if (e.target === modal) {
      modal.classList.remove("visible");
      modal._preventClose = true;
      modal.removeEventListener("click", handler);
    }
  }, { once: true });
}
document.getElementById("btn-ver-politicas").addEventListener("click", () => abrirPoliticas());
document.getElementById("btn-cerrar-politicas")?.addEventListener("click", () => politicasModal.classList.remove("visible"));
function prosaHtml(texto) {
  return String(texto || "").trim().split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${renderMarkdown(p)}</p>`).join("");
}
function contarPalabras(texto) {
  return (String(texto || "").match(/\S+/g) || []).length;
}
function htmlCargaHerramienta({ tema = "recap", titulo, sub = "", pasos = [], idSub = "" }) {
  const spin = tema === "historiador" ? "historiador-spinner" : "recap-spinner";
  return `<div class="herr-carga tema-${tema}" role="status" aria-live="polite">
<div class="${spin}"><div class="${spin}-core"></div></div>
<div class="herr-carga-titulo">${escapeHtml(titulo)}</div>
<div class="herr-carga-sub recap-loading-sub"${idSub ? ` id="${idSub}"` : ""}>${escapeHtml(sub)}</div>
${pasos.length ? `<ol class="herr-pasos">${pasos.map((p, i) => `<li class="${i === 0 ? "activo" : ""}"><span class="herr-paso-marca" aria-hidden="true"></span><span>${escapeHtml(p)}</span></li>`).join("")}</ol>` : ""}
<div class="herr-carga-pie"><div class="recap-progress"><div class="recap-progress-bar"></div></div><span class="herr-tiempo" aria-hidden="true">0:00</span></div>
</div>`;
}
function iniciarCargaHerramienta(contenedor, msPorPaso = 6e3) {
  if (!contenedor) return;
  if (contenedor._cargaTimer) clearInterval(contenedor._cargaTimer);
  const t0 = Date.now();
  contenedor._cargaTimer = setInterval(() => {
    const carga = contenedor.querySelector(".herr-carga");
    if (!carga || !contenedor.isConnected) {
      clearInterval(contenedor._cargaTimer);
      contenedor._cargaTimer = null;
      return;
    }
    const ms = Date.now() - t0, s = Math.floor(ms / 1e3);
    const tiempo = carga.querySelector(".herr-tiempo");
    if (tiempo) tiempo.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    const pasos = [...carga.querySelectorAll(".herr-pasos li")];
    const idx = Math.min(pasos.length - 1, Math.floor(ms / msPorPaso));
    pasos.forEach((li, i) => {
      li.classList.toggle("hecho", i < idx);
      li.classList.toggle("activo", i === idx);
    });
  }, 500);
}
function descargarTexto(nombre, texto) {
  try {
    const url = URL.createObjectURL(new Blob([texto], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2e3);
  } catch {
    showToast("❌ No se pudo descargar", "error");
  }
}
function nombreArchivo(base) {
  return `${String(base || "SAIR").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "sair"}.txt`;
}
const OBRAS_PREFIX = "sair1_obras_";
function leerObras(chatId) {
  try {
    const lista = JSON.parse(localStorage.getItem(OBRAS_PREFIX + chatId) || "[]");
    return Array.isArray(lista) ? lista.filter((o) => o && o.id && o.tipo) : [];
  } catch {
    return [];
  }
}
function escribirObras(chatId, lista) {
  try {
    if (lista.length) localStorage.setItem(OBRAS_PREFIX + chatId, JSON.stringify(lista));
    else localStorage.removeItem(OBRAS_PREFIX + chatId);
    return true;
  } catch {
    return false;
  }
}
function guardarObra(chatId, obra) {
  if (!chatId) return false;
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return escribirObras(chatId, [{ ...obra, id, fecha: Date.now() }, ...leerObras(chatId)]) ? id : false;
}
const recapContent = document.getElementById("recap-content");
function mostrarRecapProgreso(i, n) {
  const sub = recapContent?.querySelector(".recap-loading-sub");
  if (!sub) return;
  sub.textContent = String(i && n ? `Resumiendo la historia por partes… (${i}/${n})` : "Resumiendo la historia por partes…");
}
async function ejecutarRecapitulacion() {
  const nombre = currentCharacter?.nombre || "el personaje", chatId = empezarObra("recap");
  if (!chatId) return;
  try {
    const systemPrompt = `${RECAP_PROMPT_SISTEMA}

CONTEXTO DE LA CONVERSACIÓN: participan ${userRoleName || "el usuario"} (turnos del rol "user") y ${currentCharacter?.nombre || "el personaje"} (turnos del rol "model").`;
    const parsedRecap = parsearSystemPrompt(currentCharacter?.system_prompt);
    const intensidadRecap = currentCharacter?.intensidad || parsedRecap.intensidad || "maxima";
    const { mensajes } = await cargarHistorialCompleto(chatId);
    const mensajesUtiles = mensajes.filter((m) => m.rol === "user" || m.rol === "assistant");
    if (mensajesUtiles.length < 2) {
      fallarObra("recap", chatId, "Todavía hay muy pocos mensajes para resumir. Habla un poco más y vuelve");
      return;
    }
    const MAX_TEXT_LENGTH = 5e4;
    const mensajesLimitados = limitarMensajesPorLongitud(mensajesUtiles, MAX_TEXT_LENGTH);
    let textoCompleto = "", omitidosRecap = 0;
    try {
      const respuesta = await generarConGeminiResiliente({
        systemPrompt,
        sistemaNeutro: SISTEMA_NEUTRO,
        mensajes: mensajesLimitados,
        instruccion: RECAP_INSTRUCCION,
        instruccionNeutra: RECAP_INSTRUCCION,
        maxOutputTokens: 6048,
        temperature: 0.4,
        nivelInicial: intensidadRecap,
        accionCR: "recap"
      });
      textoCompleto = respuesta.texto;
    } catch (err) {
      if (!esErrorDeBloqueo(err)) throw err;
      console.warn("🛡️ Recapitulación bloqueada; leyendo la historia por tramos…");
      const respuesta = await recapitularPorTramos(mensajesLimitados, { nivelInicial: intensidadRecap, onProgreso: (i, n) => mostrarRecapProgreso(i, n) });
      textoCompleto = respuesta.texto;
      omitidosRecap = respuesta.omitidos;
    }
    let partes = textoCompleto.split(/===\s*ACTUALMENTE\s*===/i);
    let historia, actualmente;
    if (partes.length >= 2) {
      historia = partes[0].replace(/^(?:PARTE 1[-:\s]*|La Historia[-:\s]*|##\s*La Historia\s*|📜\s*)/i, "").trim();
      actualmente = partes.slice(1).join("\n\n").replace(/^(?:PARTE 2[-:\s]*|Actualmente[-:\s]*|##\s*Actualmente\s*|⚡\s*)/i, "").trim();
    } else {
      const match = textoCompleto.match(/\n\s*(?:PARTE 2|Actualmente:|⚡)\s*/i);
      if (match) {
        const index = match.index;
        historia = textoCompleto.substring(0, index).replace(/^(?:PARTE 1[-:\s]*|La Historia[-:\s]*|##\s*La Historia\s*|📜\s*)/i, "").trim();
        actualmente = textoCompleto.substring(index).replace(/^(?:PARTE 2[-:\s]*|Actualmente[-:\s]*|##\s*Actualmente\s*|⚡\s*)/i, "").trim();
      } else {
        const lines = textoCompleto.split("\n\n");
        if (lines.length > 1) {
          const mid = Math.floor(lines.length / 2);
          historia = lines.slice(0, mid).join("\n\n").trim();
          actualmente = lines.slice(mid).join("\n\n").trim();
        } else {
          historia = textoCompleto.trim();
          actualmente = "No se pudo determinar el estado actual.";
        }
      }
    }
    historia = historia.replace(/^(?:PARTE 1|La Historia|📜)\s*[:.-]?\s*/i, "").trim();
    actualmente = actualmente.replace(/^(?:PARTE 2|Actualmente|⚡)\s*[:.-]?\s*/i, "").trim();
    terminarObra("recap", chatId, { nombre, historia, actualmente });
    if (omitidosRecap > 0) showToast(`Resumen hecho sin ${omitidosRecap} fragmento${omitidosRecap !== 1 ? "s" : ""} (bloqueados por los filtros)`, "error");
    else if (!historiaEnPantalla("resumen") || currentChatId !== chatId) showToast(currentChatId === chatId ? "Resumen listo" : "Listo el resumen del otro chat", "success");
  } catch (err) {
    console.error("Error en recapitulación:", err);
    fallarObra("recap", chatId, esErrorDeBloqueo(err) ? mensajeBloqueoConAyuda(err) : err.message || "Error desconocido");
  }
}
document.getElementById("chat-recap-btn").addEventListener("click", () => abrirObras("recap"));
const HISTORIADOR_PROMPT_SISTEMA = `Eres el Historiador oficial de una saga de ficción. Tu única tarea es leer la ficha del rol y la conversación completa entre el usuario y el personaje, y escribir UN CAPÍTULO de la historia en prosa narrativa.

REGLAS DEL CAPÍTULO:
- Narrativa en tercera persona, como un capítulo de novela. Sin saludos, introducciones, despedidas ni comentarios sobre ti mismo.
- FIDELIDAD ABSOLUTA: narra SOLO lo que ocurrió en la conversación. No inventes eventos, diálogos, lugares, objetos ni decisiones que no aparezcan. No añadas escenas nuevas ni "mejoras" la historia.
- Respeta el rol: el mundo, el escenario, el tono y la personalidad de la ficha definen el estilo de la prosa. Si el rol es épico, la prosa es épica; si es íntimo, la prosa es íntima.
- Integra los diálogos tal como ocurrieron, entre comillas, sin alterar las palabras de los personajes.
- Describe acciones, gestos y pensamientos con *un asterisco a cada lado*, igual que en el chat.
- Mantén los nombres propios exactamente como aparecen en la conversación.
- Es prosa corrida: párrafos separados por líneas en blanco. NO uses encabezados (##), listas ni viñetas.
- El capítulo cubre toda la conversación, del primer mensaje al último, como un arco completo. Extensión generosa: un capítulo, no un resumen.

FORMATO DE SALIDA OBLIGATORIO (dos marcadores en mayúsculas, tres guiones a cada lado, cada uno en su propia línea):
===TITULO===
Capítulo: "Título evocador del capítulo"
===CAPITULO===
Aquí va la prosa del capítulo.`;
const HISTORIADOR_INSTRUCCION = "Escribe el capítulo completo: el título tras el marcador ===TITULO=== y la prosa tras el marcador ===CAPITULO===.";
function mostrarCargaObra(tipo) {
  const cont = contenidoObras(tipo);
  cont.innerHTML = tipo === "recap" ? htmlCargaHerramienta({ titulo: "Resumiendo la historia…", sub: "Esto puede tardar unos segundos según el largo del chat.", pasos: ["Leyendo toda la conversación", "Ordenando lo que pasó", "Escribiendo la historia", "Describiendo cómo están ahora"] }) : htmlCargaHerramienta({ titulo: "Escribiendo el capítulo…", sub: "Convierte toda la conversación en una novela. Puede tardar un minuto.", idSub: "historiador-loading-sub", pasos: ["Leyendo la conversación y la ficha", "Buscando los momentos clave", "Escribiendo el capítulo", "Puliendo la prosa"] });
  iniciarCargaHerramienta(cont, tipo === "recap" ? 6e3 : 8e3);
}
function mostrarHistoriadorProgreso(i, n) {
  const sub = document.getElementById("historiador-loading-sub");
  if (!sub) return;
  sub.textContent = String(i && n ? `Leyendo la historia por partes… (${i}/${n})` : "Escribiendo el capítulo…");
}
function parsearCapitulo(textoCompleto, nombre) {
  const fallbackTitulo = `Capítulo de ${nombre || "la historia"}`;
  const texto = String(textoCompleto || "");
  let titulo = "", capitulo = texto.trim();
  const match = texto.match(/===\s*TITULO\s*===\s*([\s\S]*?)\s*===\s*CAPITULO\s*===/i);
  if (match) {
    titulo = match[1].trim();
    capitulo = texto.slice(match.index + match[0].length).trim();
  } else {
    const lineas = texto.split("\n");
    if (lineas.length > 1 && /^cap[ií]tulo\b/i.test(lineas[0].trim())) {
      titulo = lineas[0].trim();
      capitulo = lineas.slice(1).join("\n").trim();
    }
  }
  const comillas = titulo.match(/^(["'“”‘’])([\s\S]*)(["'“”‘’])$/);
  if (comillas && ({ "“": "”", "‘": "’" }[comillas[1]] || comillas[1]) === comillas[3]) titulo = comillas[2].trim();
  if (!titulo) titulo = fallbackTitulo;
  capitulo = capitulo.replace(/^(?:cap[ií]tulo\s*\d*\s*[:\-.]?\s*)/i, "").trim();
  if (!capitulo) capitulo = texto.trim() || fallbackTitulo;
  return { titulo, capitulo };
}
async function escribirCapituloPorTramos(mensajes, { nivelInicial = "bloqueo_minimo", onProgreso = null } = {}) {
  const { partes, omitidos, total } = await digestoTramos(mensajes, { nivelInicial, onProgreso, maxIntentosPorTramo: 3 });
  if (!partes.length) throw crearErrorBloqueo("Los filtros de seguridad de Gemini bloquearon toda la conversación.", null, { tipo: "bloqueo" });
  const digest = unirDigestoTramos(partes);
  let textoFinal = "";
  try {
    const { texto } = await generarConGeminiResiliente({
      systemPrompt: `${HISTORIADOR_PROMPT_SISTEMA}

NOTA: en lugar de la conversación completa recibes notas cronológicas por tramos. Escribe el capítulo a partir de esas notas con la misma fidelidad, sin inventar hechos que no estén en las notas.`,
      sistemaNeutro: SISTEMA_NEUTRO,
      contenido: `NOTAS CRONOLÓGICAS DE LA HISTORIA (en orden):

${digest}`,
      instruccion: HISTORIADOR_INSTRUCCION,
      instruccionNeutra: HISTORIADOR_INSTRUCCION,
      maxOutputTokens: HISTORIADOR_MAX_TOKENS,
      temperature: 0.7,
      nivelInicial: "bloqueo_minimo"
    });
    textoFinal = String(texto || "").trim();
  } catch (err) {
    if (!esErrorDeBloqueo(err)) throw err;
    console.warn("🛡️ No se pudo redactar el capítulo final; se entrega la crónica por tramos.");
    textoFinal = `===TITULO===
Capítulo: "Crónica de la historia"
===CAPITULO===
${partes.join("\n\n")}`;
  }
  if (omitidos > 0) textoFinal += `

(Nota: ${omitidos} de ${total} fragmentos de la conversación no se pudieron leer por los filtros de Gemini.)`;
  return { texto: textoFinal, omitidos, total };
}
const HISTORIADOR_MAX_TOKENS = 24576, HISTORIADOR_MAX_CONTINUACIONES = 4;
async function continuarCapituloSiSeCorto(respuesta, base) {
  let texto = String(respuesta.texto || ""), cortado = !!respuesta.cortado, n = 0;
  const maxContinuaciones = usaCR() ? 2 : HISTORIADOR_MAX_CONTINUACIONES;
  while (cortado && n < maxContinuaciones) {
    n++;
    mostrarHistoriadorContinuando(n);
    const cola = texto.slice(-4e3);
    const instruccion = `El capítulo que estabas escribiendo se cortó por longitud. Este es el final exacto de lo que ya escribiste:
"""
${cola}
"""
Continúa EXACTAMENTE desde la última palabra, sin repetir nada de lo anterior, sin marcadores ni título, con el mismo estilo, hasta terminar el capítulo.`;
    try {
      const sig = await generarConGeminiResiliente({ ...base, instruccion, instruccionNeutra: instruccion, maxIntentos: 3, accionCR: "historiador_sigue" });
      const extra = String(sig.texto || "").replace(/^\s*===\s*CAPITULO\s*===\s*/i, "");
      if (!extra.trim()) break;
      const pegado = /[\s\n]$/.test(texto) || /^[\s,.;:!?…»”)]/.test(extra) ? "" : " ";
      texto += pegado + extra;
      cortado = !!sig.cortado;
    } catch (err) {
      console.warn("⚠️ No se pudo continuar el capítulo:", err);
      break;
    }
  }
  return { texto, incompleto: cortado };
}
function mostrarHistoriadorContinuando(n) {
  const sub = document.getElementById("historiador-loading-sub");
  if (sub) sub.textContent = `El capítulo es largo: sigue escribiéndose… (parte ${n + 1})`;
}
async function ejecutarHistoriador() {
  const nombre = currentCharacter?.nombre || "el personaje", chatId = empezarObra("capitulo");
  if (!chatId) return;
  try {
    const parsedHist = parsearSystemPrompt(currentCharacter?.system_prompt);
    const fichaRol = [
      currentCharacter?.nombre ? `Personaje: ${currentCharacter.nombre}` : null,
      parsedHist.personalidad ? `[Personalidad]
${parsedHist.personalidad}` : null,
      parsedHist.escenario ? `[Escenario]
${parsedHist.escenario}` : null,
      parsedHist.ejemplos ? `[Estilo de diálogo]
${parsedHist.ejemplos}` : null
    ].filter(Boolean).join("\n\n");
    const systemPrompt = anexarNotasRolAlPrompt(`${HISTORIADOR_PROMPT_SISTEMA}

FICHA DEL ROL:
${fichaRol}

CONTEXTO DE LA CONVERSACIÓN: participan ${userRoleName || "el usuario"} (turnos "user") y ${currentCharacter?.nombre || "el personaje"} (turnos "model"). Los turnos aparecen en orden cronológico, del inicio al final de la historia.`);
    const intensidadHist = currentCharacter?.intensidad || parsedHist.intensidad || "maxima";
    const { mensajes } = await cargarHistorialCompleto(chatId);
    const mensajesUtiles = mensajes.filter((m) => m.rol === "user" || m.rol === "assistant");
    if (mensajesUtiles.length < 2) {
      fallarObra("capitulo", chatId, "Todavía hay muy pocos mensajes para un capítulo. Habla un poco más y vuelve");
      return;
    }
    const MAX_TEXT_LENGTH = 5e4;
    const mensajesLimitados = limitarMensajesPorLongitud(mensajesUtiles, MAX_TEXT_LENGTH);
    let textoCompleto = "", omitidosHist = 0, incompletoHist = false;
    try {
      const baseHist = { systemPrompt, sistemaNeutro: SISTEMA_NEUTRO, mensajes: mensajesLimitados, maxOutputTokens: HISTORIADOR_MAX_TOKENS, temperature: 0.7, nivelInicial: intensidadHist };
      const respuesta = await generarConGeminiResiliente({ ...baseHist, instruccion: HISTORIADOR_INSTRUCCION, instruccionNeutra: HISTORIADOR_INSTRUCCION, accionCR: "historiador" });
      const completo = await continuarCapituloSiSeCorto(respuesta, baseHist);
      textoCompleto = completo.texto;
      incompletoHist = completo.incompleto;
    } catch (err) {
      if (!esErrorDeBloqueo(err)) throw err;
      console.warn("🛡️ Capítulo bloqueado; leyendo la historia por tramos…");
      const respuesta = await escribirCapituloPorTramos(mensajesLimitados, { nivelInicial: intensidadHist, onProgreso: (i, n) => mostrarHistoriadorProgreso(i, n) });
      textoCompleto = respuesta.texto;
      omitidosHist = respuesta.omitidos;
    }
    const { titulo, capitulo } = parsearCapitulo(textoCompleto, nombre);
    if (!capitulo) {
      fallarObra("capitulo", chatId, "La IA no escribió nada. Vuelve a intentarlo.");
      return;
    }
    terminarObra("capitulo", chatId, { nombre, titulo, capitulo });
    if (omitidosHist > 0) showToast(`Capítulo escrito sin ${omitidosHist} fragmento${omitidosHist !== 1 ? "s" : ""} (bloqueados por los filtros)`, "error");
    else if (incompletoHist) showToast("El capítulo es muy largo y quedó sin terminar. Prueba de nuevo o con un chat más corto.", "error");
    else if (!historiaEnPantalla("capitulos") || currentChatId !== chatId) showToast(currentChatId === chatId ? "Capítulo listo" : "Listo el capítulo del otro chat", "success");
  } catch (err) {
    console.error("Error en el Historiador:", err);
    fallarObra("capitulo", chatId, esErrorDeBloqueo(err) ? mensajeBloqueoConAyuda(err) : err.message || "Error desconocido");
  }
}
document.getElementById("chat-historiador-btn").addEventListener("click", () => abrirObras("capitulo"));
const chatMoreBtn = document.getElementById("chat-more-btn");
const chatExtraPopover = document.getElementById("chat-extra-popover");
const chatExtraFondo = document.getElementById("chat-extra-fondo");
if (chatExtraPopover) document.body.appendChild(chatExtraPopover);
if (chatExtraFondo) document.body.appendChild(chatExtraFondo);
let chatExtraCierre = 0;
function setExtraPopoverOpen(v) {
  if (!chatMoreBtn || !chatExtraPopover) return;
  const abierto = chatExtraPopover.classList.contains("open") && !chatExtraPopover.classList.contains("cerrando");
  if (v === abierto) return;
  clearTimeout(chatExtraCierre);
  chatMoreBtn.setAttribute("aria-expanded", v ? "true" : "false");
  chatExtraPopover.setAttribute("aria-hidden", v ? "false" : "true");
  if (v) {
    chatExtraPopover.classList.remove("cerrando", "arrastrado");
    chatExtraPopover.style.transform = "";
    chatExtraPopover.style.transition = "";
    chatExtraPopover.classList.add("open");
    if (chatExtraFondo) {
      chatExtraFondo.hidden = false;
      chatExtraFondo.classList.remove("cerrando");
    }
    requestAnimationFrame(() => chatExtraPopover.querySelector(".chat-extra-popover-item")?.focus({ preventScroll: true }));
    return;
  }
  chatExtraPopover.classList.add("cerrando");
  chatExtraFondo?.classList.add("cerrando");
  chatExtraCierre = setTimeout(() => {
    chatExtraPopover.classList.remove("open", "cerrando", "arrastrado");
    chatExtraPopover.style.transform = "";
    chatExtraPopover.style.transition = "";
    if (chatExtraFondo) {
      chatExtraFondo.hidden = true;
      chatExtraFondo.classList.remove("cerrando");
    }
  }, 220);
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && chatExtraPopover?.classList.contains("open") && !chatExtraPopover.classList.contains("cerrando")) {
    e.stopPropagation();
    setExtraPopoverOpen(false);
    chatMoreBtn?.focus({ preventScroll: true });
  }
}, true);
if (chatMoreBtn && chatExtraPopover) {
  chatMoreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setExtraPopoverOpen(!chatExtraPopover.classList.contains("open"));
  });
  chatExtraPopover.querySelectorAll(".chat-extra-popover-item").forEach((item) => {
    item.addEventListener("click", () => {
      const targetId = item.getAttribute("data-target");
      const target = document.getElementById(targetId);
      setExtraPopoverOpen(false);
      if (target) target.click();
    });
  });
  document.addEventListener("click", (e) => {
    if (!chatExtraPopover.contains(e.target) && e.target !== chatMoreBtn && !chatMoreBtn.contains(e.target)) setExtraPopoverOpen(false);
  });
  chatExtraPopover.addEventListener("click", (e) => e.stopPropagation());
  document.getElementById("chat-extra-cerrar")?.addEventListener("click", () => {
    setExtraPopoverOpen(false);
    chatMoreBtn.focus({ preventScroll: true });
  });
  const cabezaHoja = document.getElementById("chat-extra-cabeza");
  let hojaY0 = null, hojaDy = 0, hojaT0 = 0;
  cabezaHoja?.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button") || !chatExtraPopover.classList.contains("open") || chatExtraPopover.classList.contains("cerrando") || !window.matchMedia("(max-width: 768px)").matches) return;
    hojaY0 = e.clientY;
    hojaDy = 0;
    hojaT0 = performance.now();
    try {
      cabezaHoja.setPointerCapture(e.pointerId);
    } catch {
    }
    chatExtraPopover.style.transition = "none";
  });
  cabezaHoja?.addEventListener("pointermove", (e) => {
    if (hojaY0 === null) return;
    hojaDy = Math.max(0, e.clientY - hojaY0);
    chatExtraPopover.style.transform = hojaDy ? `translateY(${hojaDy}px)` : "";
  });
  const soltarHoja = () => {
    if (hojaY0 === null) return;
    const velocidad = hojaDy / Math.max(1, performance.now() - hojaT0);
    hojaY0 = null;
    chatExtraPopover.style.transition = "transform .22s cubic-bezier(.16, 1, .3, 1)";
    if (hojaDy > 90 || hojaDy > 24 && velocidad > .5) {
      chatExtraPopover.classList.add("arrastrado");
      chatExtraPopover.style.transform = "translateY(105%)";
      setExtraPopoverOpen(false);
    } else chatExtraPopover.style.transform = "";
  };
  cabezaHoja?.addEventListener("pointerup", soltarHoja);
  cabezaHoja?.addEventListener("pointercancel", soltarHoja);
  chatExtraPopover.querySelectorAll("[data-espejo]").forEach((item) => {
    const origen = document.getElementById(item.dataset.target), clase = item.dataset.espejo;
    if (!origen) return;
    const copiar = () => item.classList.toggle("activo", origen.classList.contains(clase));
    copiar();
    new MutationObserver(copiar).observe(origen, { attributes: true, attributeFilter: ["class"] });
  });
}
document.getElementById("btn-ajustes-rol")?.addEventListener("click", () => abrirAjustesRol());
document.getElementById("btn-cambiar-clave")?.addEventListener("click", () => {
  closeModal("settings-modal");
  if (typeof abrirModalClave === "function") abrirModalClave("cambiar");
});
document.getElementById("btn-borrar-cuenta")?.addEventListener("click", () => borrarMiCuenta());
async function borrarMiCuenta() {
  if (!currentUser?.email) return;
  if (isOwner()) {
    showToast("La cuenta Owner no se puede eliminar desde la app", "error");
    return;
  }
  const saldo = (Number(crSaldo?.flash) || 0) + (Number(crSaldo?.pro) || 0);
  const avisoCR = saldo > 0 ? ` También pierdes tus ${saldo} CR sin usar.` : "";
  const seguro = await confirmarSAIR("¿Eliminar tu cuenta?", `Se borran tu perfil, tus personajes, tus chats, tus grupos y tus notas. Quien ya chateaba con tus personajes públicos conserva una copia privada, para no perder sus chats.${avisoCR} No se puede deshacer.`, { aceptar: "Continuar", peligro: true });
  if (!seguro) return;
  const ok = await dialogoSAIR({ titulo: "Confirma con tu contraseña", texto: "Escribe tu contraseña para eliminar la cuenta.", campo: "", tipoCampo: "password", placeholder: "Tu contraseña", aceptar: "Eliminar mi cuenta", peligro: true });
  const input = document.getElementById("sair-dialogo-campo");
  const clave = input?.value || "";
  if (input) {
    input.value = "";
    input.type = "text";
  }
  if (!ok) return;
  if (!clave) {
    showToast("Escribe tu contraseña para eliminar la cuenta", "error");
    return;
  }
  try {
    const { error: errClave } = await sbClient.auth.signInWithPassword({ email: currentUser.email, password: clave });
    if (errClave) throw new Error(/invalid/i.test(errClave.message) ? "La contraseña no es correcta" : errClave.message);
    const res = await llamarFuncionCR("borrar-cuenta", { confirmar: "BORRAR" });
    if (!res.ok) throw await errorRespuestaCR(res);
    closeModal("settings-modal");
    try {
      Object.keys(localStorage).filter((k) => k.startsWith("sair1_")).forEach((k) => localStorage.removeItem(k));
    } catch {
    }
    await sbClient.auth.signOut().catch(() => {
    });
    showToast("Tu cuenta fue eliminada");
    setTimeout(() => location.reload(), 1200);
  } catch (err) {
    showToast(`❌ ${err.message || "No se pudo eliminar la cuenta"}`, "error");
  }
}
let channelNotificaciones = null;
const banner = document.getElementById("update-banner");
const btnReload = document.getElementById("btn-reload-page");
function mostrarBanner(show) {
  banner.classList.toggle("visible", show);
}
async function consultarEstadoApp() {
  if (!sbClient) return;
  try {
    const { data, error } = await sbClient.from("estado_app").select("actualizacion_pendiente").eq("id", 1).single();
    if (error) {
      console.warn("⚠️ Error consultando estado_app:", error.message);
      return;
    }
    mostrarBanner(!!data?.actualizacion_pendiente);
  } catch (err) {
    console.warn("⚠️ Error en consulta inicial:", err);
  }
}
function suscribirActualizaciones() {
  if (channelNotificaciones) {
    sbClient.removeChannel(channelNotificaciones);
    channelNotificaciones = null;
  }
  if (!sbClient) return;
  channelNotificaciones = sbClient.channel("estado_app_changes").on("postgres_changes", { event: "UPDATE", schema: "public", table: "estado_app", filter: "id=eq.1" }, (payload) => {
    const nuevoValor = payload.new?.actualizacion_pendiente;
    if (typeof nuevoValor === "boolean") mostrarBanner(nuevoValor);
  }).subscribe((status) => {
    if (status === "SUBSCRIBED") console.log("🔔 Suscrito a cambios de estado_app");
    else if (status === "CHANNEL_ERROR") console.warn("⚠️ Error en canal de estado_app");
  });
}
function iniciarNotificaciones() {
  if (!sbClient) return;
  consultarEstadoApp();
  suscribirActualizaciones();
}
btnReload.addEventListener("click", () => {
  window.location.reload();
});
document.getElementById("update-banner-close")?.addEventListener("click", () => mostrarBanner(false));
hacerDeslizable(banner, () => mostrarBanner(false));
let deferredPrompt = null;
const installSection = document.getElementById("pwa-install-section");
const installBtn = document.getElementById("btn-install-pwa");
const installModal = document.getElementById("pwa-install-modal");
const installBody = document.getElementById("pwa-install-body");
const installBanner = document.getElementById("pwa-install-banner");
const bannerInstall = document.getElementById("pwa-banner-install");
const bannerClose = document.getElementById("pwa-banner-close");
function estaInstaladaComoPWA() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}
function plataformaInstalacion() {
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua) && !window.MSStream) return "ios";
  if (/android/i.test(ua)) return "android";
  return "desktop";
}
function ocultarBannerInstalacion() {
  if (installBanner) installBanner.classList.add("hidden");
  sessionStorage.setItem("sair1_pwa_banner_cerrado", "1");
}
function mostrarBannerInstalacion() {
  if (estaInstaladaComoPWA() || !installBanner) return;
  if (sessionStorage.getItem("sair1_pwa_banner_cerrado")) return;
  installBanner.classList.remove("hidden");
}
function navegadorInstalacion() {
  const ua = navigator.userAgent;
  if (/brave/i.test(ua)) return "brave";
  if (/edg\//i.test(ua)) return "edge";
  if (/firefox/i.test(ua)) return "firefox";
  if (/chrome|chromium|crios|opr\//i.test(ua)) return "chrome";
  if (/safari/i.test(ua)) return "safari";
  return "other";
}
function abrirModalInstalacion() {
  if (!installModal || !installBody) return;
  const plat = plataformaInstalacion();
  let html = "";
  if (plat === "ios") {
    html = `<p style="color:var(--text-3);font-size:.9rem;line-height:1.6;margin-bottom:1.2rem;">iOS no permite instalación automática desde el navegador (restricción de Apple), pero son solo <strong>3 toques</strong>:</p>
    <ol class="pwa-steps">
    <li><span class="pwa-step-num">1</span><span>Toca el botón <strong>Compartir</strong> (cuadrado con flecha ↗) en la barra inferior de Safari.</span></li>
    <li><span class="pwa-step-num">2</span><span>Desliza hacia abajo y toca <strong>“Añadir a pantalla de inicio”</strong>.</span></li>
    <li><span class="pwa-step-num">3</span><span>Confirma tocando <strong>“Añadir”</strong>. SAIR quedará como una app en tu pantalla.</span></li>
    </ol>`;
  } else if (plat === "android" && navegadorInstalacion() === "brave") {
    html = `<p style="color:var(--text-3);font-size:.9rem;line-height:1.6;margin-bottom:1.2rem;">En Brave para Android son <strong>2 toques</strong>:</p>
    <ol class="pwa-steps">
    <li><span class="pwa-step-num">1</span><span>Toca el menú <strong>⋮</strong> (arriba a la derecha).</span></li>
    <li><span class="pwa-step-num">2</span><span>Toca <strong>“Instalar aplicación”</strong> (o “Añadir a pantalla de inicio”) y confirma. Se verá la barra de progreso de instalación de SAIR.</span></li>
    </ol>`;
  } else if (navegadorInstalacion() === "brave") {
    html = `<p style="color:var(--text-3);font-size:.9rem;line-height:1.6;margin-bottom:1.2rem;">En Brave (escritorio) no aparece el ícono en la barra de direcciones; se instala desde el menú:</p>
    <ol class="pwa-steps">
    <li><span class="pwa-step-num">1</span><span>Toca el menú <strong>⋮</strong> (arriba a la derecha) → <strong>“Guardar y compartir”</strong> → <strong>“Instalar página como app”</strong> → <strong>“Instalar”</strong>.</span></li>
    </ol>
    <p style="font-size:.75rem;color:var(--text-4);margin-top:.8rem;">¿Solo aparece <strong>“Crear acceso directo”</strong>? Brave solo muestra “Instalar página como app” cuando reconoce la PWA. Escribe <code>:> install pwa</code> en la barra de direcciones y Enter (Quick Commands de Brave), o activa <code>brave://flags/#web-app-universal-install</code> → Reiniciar → vuelve a ⋮ → “Guardar y compartir”.</p>`;
  } else if (navegadorInstalacion() === "chrome" || navegadorInstalacion() === "edge") {
    html = `<p style="color:var(--text-3);font-size:.9rem;line-height:1.6;margin-bottom:1.2rem;">Son <strong>2 toques</strong>:</p>
    <ol class="pwa-steps">
    <li><span class="pwa-step-num">1</span><span>En la <strong>barra de direcciones</strong>, a la derecha, toca el ícono de instalar: un <strong>monitor con una flecha hacia abajo (⬇)</strong>.</span></li>
    <li><span class="pwa-step-num">2</span><span>Toca <strong>“Instalar”</strong> en el diálogo que aparece.</span></li>
    </ol>
    <p style="font-size:.75rem;color:var(--text-4);margin-top:.8rem;">Si el ícono no aparece, usa el menú ⋮ → “Instalar aplicación” o “Guardar y compartir” → “Instalar página como app”.</p>`;
  } else if (navegadorInstalacion() === "firefox") {
    html = `<p style="color:var(--text-3);font-size:.9rem;line-height:1.6;margin-bottom:1.2rem;">En Firefox son <strong>2 toques</strong>:</p>
    <ol class="pwa-steps">
    <li><span class="pwa-step-num">1</span><span>Toca el menú <strong>☰</strong> (arriba a la derecha).</span></li>
    <li><span class="pwa-step-num">2</span><span>Toca <strong>“Instalar aplicación”</strong> y confirma. En Android: menú ⋮ → “Añadir a pantalla de inicio”.</span></li>
    </ol>`;
  } else {
    html = `<p style="color:var(--text-3);font-size:.9rem;line-height:1.6;margin-bottom:1.2rem;">Son <strong>2 toques</strong>:</p>
    <ol class="pwa-steps">
    <li><span class="pwa-step-num">1</span><span>Busca el botón de instalar en la barra del navegador (ícono de <strong>monitor con flecha ⬇</strong>) o en el menú <strong>(⋮ o ☰)</strong>.</span></li>
    <li><span class="pwa-step-num">2</span><span>Toca <strong>“Instalar aplicación”</strong> o <strong>“Añadir al escritorio / pantalla de inicio”</strong>.</span></li>
    </ol>`;
  }
  installBody.innerHTML = html;
  openModal("pwa-install-modal");
}
async function instalarPwa() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`User response to install prompt: ${outcome}`);
    if (outcome === "accepted") {
      deferredPrompt = null;
      ocultarBannerInstalacion();
      showToast("✅ ¡SAIR instalada con éxito!");
    }
  } else {
    abrirModalInstalacion();
  }
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  mostrarBannerInstalacion();
});
window.addEventListener("appinstalled", () => {
  deferredPrompt = null;
  if (installSection) installSection.classList.add("installed");
  ocultarBannerInstalacion();
  closeModal("pwa-install-modal");
  showToast("✅ ¡SAIR instalada con éxito!");
});
if (estaInstaladaComoPWA() && installSection) installSection.classList.add("installed");
if (installBtn) installBtn.addEventListener("click", instalarPwa);
if (bannerInstall) bannerInstall.addEventListener("click", instalarPwa);
if (bannerClose) bannerClose.addEventListener("click", ocultarBannerInstalacion);
hacerDeslizable(installBanner, ocultarBannerInstalacion);
if (!estaInstaladaComoPWA()) {
  const plat = plataformaInstalacion();
  if (plat === "ios" || plat === "android") {
    setTimeout(() => {
      if (!deferredPrompt) mostrarBannerInstalacion();
    }, 4e3);
  }
}
const NOTAS_ROL_PREFIX = "sair1_notas_rol_";
const NOTAS_ROL_MAX = 8e3;
let notasRolCache = { chatId: null, texto: "" };
function leerNotasRolLocal(chatId) {
  try {
    return String(localStorage.getItem(NOTAS_ROL_PREFIX + chatId) || "").trim();
  } catch {
    return "";
  }
}
function guardarNotasRolLocal(chatId, texto) {
  try {
    const limpio = String(texto || "").trim();
    if (limpio) localStorage.setItem(NOTAS_ROL_PREFIX + chatId, limpio);
    else localStorage.removeItem(NOTAS_ROL_PREFIX + chatId);
  } catch {
  }
}
function obtenerNotasRolActual() {
  if (!currentChatId) return "";
  if (notasRolCache.chatId === currentChatId) return notasRolCache.texto || "";
  const local = leerNotasRolLocal(currentChatId);
  notasRolCache = { chatId: currentChatId, texto: local };
  return local;
}
function anexarNotasRolAlPrompt(systemPrompt) {
  const notas = obtenerNotasRolActual();
  if (!notas) return systemPrompt;
  const recorte = notas.length > NOTAS_ROL_MAX ? notas.slice(0, NOTAS_ROL_MAX) : notas;
  return `${systemPrompt}

[NOTAS PARA ROL DEL USUARIO · CONTEXTO OBLIGATORIO]
El usuario dejó estas notas canónicas para este chat. Son hechos verdaderos de la historia y tienen prioridad sobre cualquier improvisación previa. Úsalas de forma natural, sin mencionar que existen "notas":
${recorte}
[FIN DE LAS NOTAS PARA ROL]`;
}
function bloqueNotasRolTrasfondo() {
  const notas = obtenerNotasRolActual();
  if (!notas) return "";
  const recorte = notas.length > NOTAS_ROL_MAX ? notas.slice(0, NOTAS_ROL_MAX) : notas;
  return `[TRASFONDO DE ESTE CHAT · hechos verdaderos que dejó el usuario]
${recorte}
[FIN DEL TRASFONDO]
Esto es verdad en esta historia y manda sobre lo que improvises: no lo contradigas. Pero es trasfondo, no un guion: no hace falta usarlo en cada respuesta ni sacarlo pronto. Cada cosa aparece cuando la escena la pida de forma natural; mientras tanto, sigue lo que está pasando ahora. Si nombra a alguien que no está en la escena, no lo hagas aparecer sin un motivo en lo que está pasando. Lo que un personaje siente u oculta en secreto sigue oculto: apenas se nota en detalles pequeños dentro de su forma de ser, nunca de golpe ni con nervios evidentes, salvo que la escena lo empuje de verdad. No menciones que existe este trasfondo.`;
}
function actualizarIndicadorNotasRol() {
  const btn = document.getElementById("chat-notas-btn");
  if (!btn) return;
  const activo = notasRolCache.chatId === currentChatId && !!String(notasRolCache.texto || "").trim();
  btn.classList.toggle("notas-rol-active", activo);
  btn.title = activo ? "Notas: activas en este chat" : "Notas: datos de esta historia que la IA conoce";
  pintarIndiceHistoria();
}
async function cargarNotasRol(chatId) {
  if (!chatId) {
    notasRolCache = { chatId: null, texto: "" };
    actualizarIndicadorNotasRol();
    return "";
  }
  const local = leerNotasRolLocal(chatId);
  notasRolCache = { chatId, texto: local };
  actualizarIndicadorNotasRol();
  return local;
}
async function guardarNotasRol(chatId, texto) {
  if (!chatId) return false;
  const limpio = String(texto || "").trim().slice(0, NOTAS_ROL_MAX);
  guardarNotasRolLocal(chatId, limpio);
  notasRolCache = { chatId, texto: limpio };
  actualizarIndicadorNotasRol();
  return true;
}
async function heredarNotasRol(personajeId, nuevoChatId, chats = chatsCache) {
  const origen = (chats || []).filter((c) => c && c.id !== nuevoChatId && (!personajeId || !c.personaje_id || c.personaje_id === personajeId)).sort((x, y) => String(y.actualizado_en || "").localeCompare(String(x.actualizado_en || ""))).map((c) => leerNotasRolLocal(c.id)).find(Boolean);
  if (!origen) return false;
  return guardarNotasRol(nuevoChatId, origen);
}
function actualizarContadorNotasRol() {
  const input = document.getElementById("notas-rol-input"), contador = document.getElementById("notas-rol-counter");
  if (!input || !contador) return;
  contador.textContent = `${input.value.length.toLocaleString("es")} de ${NOTAS_ROL_MAX.toLocaleString("es")}.`;
  document.getElementById("notas-rol-save").disabled = input.value.trim() === obtenerNotasRolActual().trim();
  pintarIndiceHistoria();
}
function estatusNotasRol(texto) {
  const el = document.getElementById("notas-rol-status");
  if (!el) return;
  el.textContent = texto || "";
}
function notasRolSinGuardar() {
  const input = document.getElementById("notas-rol-input");
  return !!input?.dataset.tocado && input.dataset.chat === currentChatId && historiaEnPantalla() && input.value.trim() !== obtenerNotasRolActual().trim();
}
async function confirmarCerrarNotasRol() {
  if (document.getElementById("sair-dialogo").classList.contains("visible")) return;
  if (!await confirmarSAIR("¿Cerrar sin guardar?", "Lo que escribiste en las notas se perderá.", { aceptar: "Cerrar sin guardar", cancelar: "Seguir escribiendo", peligro: true })) return;
  delete document.getElementById("notas-rol-input").dataset.tocado;
  closeModal("historia-modal");
}
function abrirNotasRol() {
  if (!currentChatId) {
    showToast("⚠️ Selecciona un chat primero", "error");
    return;
  }
  const input = document.getElementById("notas-rol-input");
  if (!input) return;
  if (!notasRolSinGuardar()) {
    delete input.dataset.tocado;
    input.dataset.chat = currentChatId;
    input.value = obtenerNotasRolActual();
    estatusNotasRol("Se guardan en este dispositivo.");
  }
  mostrarSeccionHistoria("notas");
  actualizarContadorNotasRol();
}
document.getElementById("chat-notas-btn")?.addEventListener("click", abrirNotasRol);
document.getElementById("chat-notas-btn")?.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  abrirNotasRol();
});
document.getElementById("notas-rol-input")?.addEventListener("input", (e) => {
  e.target.dataset.tocado = "1";
  actualizarContadorNotasRol();
  estatusNotasRol("Sin guardar.");
});
document.getElementById("notas-rol-clear")?.addEventListener("click", () => {
  const input = document.getElementById("notas-rol-input");
  if (!input) return;
  input.value = "";
  input.dataset.tocado = "1";
  actualizarContadorNotasRol();
  estatusNotasRol("Sin guardar.");
  try {
    input.focus();
  } catch {
  }
});
document.getElementById("notas-rol-save")?.addEventListener("click", async () => {
  if (!currentChatId) {
    showToast("⚠️ Selecciona un chat primero", "error");
    return;
  }
  const input = document.getElementById("notas-rol-input"), btn = document.getElementById("notas-rol-save");
  const original = btn ? btn.textContent : "Guardar notas";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Guardando…";
  }
  try {
    const texto = String(input?.value || "").trim();
    await guardarNotasRol(currentChatId, texto);
    estatusNotasRol("Guardadas.");
    if (input) delete input.dataset.tocado;
    showToast(texto ? "Notas guardadas" : "Notas vaciadas", "success");
  } finally {
    if (btn) {
      btn.textContent = original;
      actualizarContadorNotasRol();
    }
  }
});
const MOTIVOS_RESPUESTA_INCOMPLETA = {
  MAX_TOKENS: "⚠️ La respuesta se cortó: se alcanzó el límite de tokens del personaje.",
  BLOQUEO: "⚠️ La respuesta se interrumpió por los filtros de seguridad de Gemini.",
  FILTRO: "⚠️ La respuesta se interrumpió por el filtro de contenido de la IA.",
  SIN_FINAL: "⚠️ La respuesta quedó incompleta (el stream terminó antes de tiempo).",
  DETENIDA: "⏹️ Respuesta detenida por ti. Puedes continuarla cuando quieras."
};
function renderAvisoRespuestaIncompleta(bubble, motivo) {
  if (!bubble) return;
  const previo = bubble.querySelector(".respuesta-incompleta");
  if (previo) previo.remove();
  const aviso = document.createElement("div");
  aviso.className = "respuesta-incompleta" + (motivo === "BLOQUEO" ? " bloqueo" : "");
  aviso.innerHTML = `<span class="respuesta-incompleta-texto">${escapeHtml(MOTIVOS_RESPUESTA_INCOMPLETA[motivo] || MOTIVOS_RESPUESTA_INCOMPLETA.SIN_FINAL)}</span><button type="button" class="btn-continuar-respuesta">✂️ Continuar respuesta</button>`;
  bubble.appendChild(aviso);
}
function aplicarAvisoRespuestaIncompleta(bubble) {
  if (!bubble) return;
  const id = bubble.dataset?.mensajeId;
  if (id && respuestasIncompletas.has(String(id))) renderAvisoRespuestaIncompleta(bubble, respuestasIncompletas.get(String(id)));
}
function marcarRespuestaIncompleta(mensajeId) {
  const motivo = motivoIncompletaUltimaGeneracion;
  motivoIncompletaUltimaGeneracion = null;
  const id = mensajeId ? String(mensajeId) : "";
  if (!id) return false;
  if (!motivo) {
    respuestasIncompletas.delete(id);
    return false;
  }
  respuestasIncompletas.set(id, motivo);
  renderAvisoRespuestaIncompleta(document.querySelector(`.message-bubble[data-mensaje-id="${id}"]`), motivo);
  return true;
}
async function continuarRespuesta(bubble) {
  if (isStreaming) {
    showToast("Espera a que termine la respuesta actual", "error");
    return;
  }
  if (!currentChatId || !currentCharacter) return;
  if (!exigirIA()) return;
  const mensajeId = bubble?.dataset?.mensajeId;
  if (!mensajeId) {
    showToast("No se puede continuar esta respuesta", "error");
    return;
  }
  const origen = empezarGeneracion();
  origen.bubble = bubble;
  chatSendBtn.disabled = true;
  const btn = bubble.querySelector(".btn-continuar-respuesta");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Continuando...";
  }
  try {
    const { mensajes } = await cargarHistorialCompleto(origen.chatId);
    const idx = mensajes.findIndex((m) => m.id === mensajeId);
    if (idx < 0 || mensajes[idx].rol !== "assistant") throw new Error("Respuesta no encontrada");
    if (idx !== mensajes.length - 1) throw new Error("Solo puedes continuar la última respuesta del chat");
    const parcial = String(mensajes[idx].contenido || "");
    const procesado = await procesarHistorialSiEsNecesario(mensajes.slice(0, idx + 1), { origen });
    const historialProcesado = procesado.historialProcesado;
    const historialFinal = (procesado.necesitaActualizacion ? procesado.historialGuardar || historialProcesado : mensajes.slice(0, idx + 1)).slice();
    let objetivo = historialFinal.findIndex((m) => m.id === mensajeId);
    if (objetivo < 0) objetivo = historialFinal.length - 1;
    prepararAccionCR("continuar");
    const generator = enviarAGeminiStream(origen.contexto.personaje.system_prompt, historialProcesado, INSTRUCCION_CONTINUACION, origen);
    const extra = await transmitirStream(bubble, generator, parcial, origen);
    const completo = parcial + extra;
    if (!extra.trim()) throw new Error("La IA no añadió contenido nuevo. Intenta de nuevo.");
    historialFinal[objetivo] = { ...historialFinal[objetivo], id: mensajeId, rol: "assistant", contenido: completo };
    await actualizarHistorialChat(origen.chatId, historialFinal);
    respuestasIncompletas.delete(String(mensajeId));
    if (!origenEnVista(origen)) {
      marcarRespuestaIncompleta(mensajeId);
      await cerrarFueraDeVista(origen, "✅ Respuesta completada en el otro chat");
      return;
    }
    origen.bubble = null;
    establecerHistorialChat(historialFinal);
    if (marcarRespuestaIncompleta(mensajeId)) showToast("⚠️ La respuesta sigue incompleta", "error");
    else showToast("✅ Respuesta completada", "success");
  } catch (err) {
    if (generacionCancelada) {
      generacionCancelada = false;
      if (bubble) {
        bubble.innerHTML = renderMarkdown(bubble.dataset.originalText || "");
        agregarBotones(bubble, "assistant");
        aplicarAvisoRespuestaIncompleta(bubble);
      }
      showToast(textoDetenido("⏹️ Generación detenida."));
      return;
    }
    console.error("Error al continuar la respuesta:", err);
    if (bubble) {
      bubble.innerHTML = renderMarkdown(bubble.dataset.originalText || "");
      agregarBotones(bubble, "assistant");
      aplicarAvisoRespuestaIncompleta(bubble);
    }
    showToast(`❌ ${err.message}`, "error");
  } finally {
    finalizarGeneracionUI(origen);
  }
}
const enviarAGeminiStreamOriginal = enviarAGeminiStream;
function esCorteRecuperable(mensaje) {
  return /PROHIBITED_CONTENT|SAFETY|BLOCKLIST|SPII|RECITATION|MAX_TOKENS|Respuesta bloqueada por filtros|Gemini detuvo la respuesta/i.test(String(mensaje || ""));
}
function combinarContinuacion(previo, extra) {
  let limpio = String(extra || "").replace(/^\s+/, "");
  limpio = limpio.replace(/^\s*\[(?:SISTEMA|CONTINUACI[ÓO]N)[^\]]{0,120}\]\s*:?\s*/i, "");
  const base = String(previo || "");
  const max = Math.min(base.length, limpio.length, 2400);
  for (let n = max; n >= 12; n--) {
    if (base.slice(-n) === limpio.slice(0, n)) return limpio.slice(n);
  }
  return limpio;
}
enviarAGeminiStream = async function* (systemPrompt, mensajes, nuevoMensaje, origen = null) {
  motivoIncompletaUltimaGeneracion = null;
  let historial = Array.isArray(mensajes) ? mensajes.slice() : [];
  let pendiente = nuevoMensaje;
  let acumulado = "";
  let ultimaGeneracion = "";
  for (let vuelta = 0; vuelta <= MAX_CONTINUACIONES_AUTO; vuelta++) {
    if (generacionCancelada) return;
    if (vuelta > 0) historial = historial.concat([{ id: `continuacion-${vuelta}`, rol: "assistant", contenido: ultimaGeneracion }]);
    lastGeminiFinishReason = "";
    let textoVuelta = "", emitidoVuelta = "", bufferPrefijo = "", corte = null;
    let prefijoListo = vuelta === 0;
    try {
      for await (const chunk of enviarAGeminiStreamOriginal(systemPrompt, historial, pendiente, origen)) {
        textoVuelta += chunk;
        if (prefijoListo) {
          emitidoVuelta += chunk;
          yield chunk;
          continue;
        }
        bufferPrefijo += chunk;
        if (bufferPrefijo.length >= PREFIJO_BUFFER_CONTINUACION) {
          const limpio = combinarContinuacion(acumulado, bufferPrefijo);
          prefijoListo = true;
          emitidoVuelta += limpio;
          if (limpio) yield limpio;
        }
      }
    } catch (err) {
      const mensaje = String(err?.message || "");
      if (textoVuelta.trim() && esCorteRecuperable(mensaje)) corte = "bloqueo";
      else if (usaCR() && textoVuelta.trim() && !generacionCancelada) corte = "sin_final";
      else if (vuelta > 0 && acumulado.trim() && /no generó ninguna respuesta|no devolvió una respuesta válida|Tiempo de espera agotado/i.test(mensaje)) corte = "nada";
      else throw err;
    }
    if (!prefijoListo) {
      const limpio = combinarContinuacion(acumulado, bufferPrefijo);
      emitidoVuelta += limpio;
      if (limpio) yield limpio;
    }
    acumulado += emitidoVuelta;
    ultimaGeneracion = textoVuelta;
    if (corte === "nada") return;
    if (corte === "bloqueo") {
      motivoIncompletaUltimaGeneracion = "BLOQUEO";
      return;
    }
    if (corte === "sin_final") {
      motivoIncompletaUltimaGeneracion = "SIN_FINAL";
      return;
    }
    const finish = String(lastGeminiFinishReason || "").toUpperCase();
    if (finish === "SIN_FINAL" || finish === "FILTRO") {
      motivoIncompletaUltimaGeneracion = finish;
      return;
    }
    const bloqueado = !!finish && finish !== "STOP" && finish !== "MAX_TOKENS";
    if (bloqueado) {
      motivoIncompletaUltimaGeneracion = "BLOQUEO";
      return;
    }
    if (finish !== "MAX_TOKENS") {
      motivoIncompletaUltimaGeneracion = null;
      return;
    }
    motivoIncompletaUltimaGeneracion = "MAX_TOKENS";
    if (usaCR()) return;
    if (vuelta >= MAX_CONTINUACIONES_AUTO) return;
    if (!textoVuelta.trim()) return;
    if (acumulado.length >= LIMITE_CARACTERES_AUTO) return;
    pendiente = INSTRUCCION_CONTINUACION;
  }
};

const NOVEDADES_VISTA_KEY = "sair1_novedades_vista2";
let changelogSAIR = null;
async function cargarChangelogSAIR() {
  if (changelogSAIR) return changelogSAIR;
  const r = await fetch(`./Changelog.txt?v=${encodeURIComponent(window.SAIR_VERSION?.numero || Date.now())}`, { cache: "no-cache" });
  if (!r.ok) throw new Error("No se pudo cargar el historial de cambios");
  const versiones = [];
  let v = null, s = null;
  for (const bruta of (await r.text()).split(/\r?\n/)) {
    const linea = bruta.trim();
    if (!linea) continue;
    const cab = linea.match(/^\[([^\]]+)\]\s*[—-]?\s*(.*)$/);
    if (cab) {
      v = { version: cab[1].replace(/\s*Oficial A$/i, "").trim(), fecha: cab[2].trim(), secciones: [] };
      versiones.push(v);
      s = null;
    } else if (!v) {
      continue;
    } else if (linea.startsWith("- ")) {
      if (!s) {
        s = { titulo: "", items: [] };
        v.secciones.push(s);
      }
      s.items.push(linea.slice(2));
    } else {
      s = { titulo: linea, items: [] };
      v.secciones.push(s);
    }
  }
  changelogSAIR = versiones;
  return versiones;
}
function fechaNovedad(f) {
  const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return f || "";
  try {
    return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return f;
  }
}
function cuerpoVersionNovedad(v) {
  return v.secciones.map((s) => `${s.titulo ? `<h4 class="nov-seccion">${escapeHtml(s.titulo.replace(/^[^\p{L}\p{N}«¿¡]+/u, ""))}</h4>` : ""}<ul class="nov-items">${s.items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`).join("");
}
function htmlVersionNovedad(v, abierta, desplegada) {
  return abierta ? `<div class="nov-version">${cuerpoVersionNovedad(v)}</div>` : `<details class="nov-version nov-plegada"${desplegada ? " open" : ""}><summary><strong>SAIR ${escapeHtml(v.version)}</strong><span>${escapeHtml(fechaNovedad(v.fecha))}</span></summary>${cuerpoVersionNovedad(v)}</details>`;
}
function cerrarNovedades() {
  const m = document.getElementById("novedades-modal");
  if (!m) return;
  m.classList.remove("visible");
  setTimeout(() => m.remove(), 200);
}
async function abrirNovedades(historial = false) {
  let versiones;
  try {
    versiones = await cargarChangelogSAIR();
  } catch (err) {
    if (historial) showToast(err.message, "error");
    return false;
  }
  if (!versiones.length) return false;
  document.getElementById("novedades-modal")?.remove();
  const actual = window.SAIR_VERSION?.numero || versiones[0].version;
  const ultima = versiones.find((v) => v.version === actual) || (historial ? versiones[0] : null);
  if (!ultima) return false;
  const m = document.createElement("div");
  m.id = "novedades-modal";
  m.className = "nov-overlay";
  m.setAttribute("role", "dialog");
  m.setAttribute("aria-modal", "true");
  m.setAttribute("aria-labelledby", "nov-titulo");
  m.innerHTML = `<div class="nov-modal"><header class="nov-cabeza"><span class="nov-chip">✨ ${historial ? "Historial de cambios" : "Novedades"}</span><button type="button" class="modal-close nov-cerrar" aria-label="Cerrar">✕</button><h2 id="nov-titulo">${historial ? "Todo lo que ha cambiado" : `SAIR ${escapeHtml(ultima.version)} ya está aquí`}</h2><p>${historial ? `Estás usando SAIR ${escapeHtml(actual)}.` : `Esto es lo nuevo de la actualización del ${escapeHtml(fechaNovedad(ultima.fecha))}.`}</p></header><div class="nov-cuerpo">${historial ? versiones.map((v, i) => htmlVersionNovedad(v, false, i === 0)).join("") : htmlVersionNovedad(ultima, true)}</div><footer class="nov-pie">${historial ? "" : '<button type="button" class="btn btn-ghost btn-small" id="nov-historial">Ver historial completo</button>'}<button type="button" class="btn btn-primary btn-small" id="nov-ok">${historial ? "Cerrar" : "¡Entendido!"}</button></footer></div>`;
  document.body.appendChild(m);
  m.addEventListener("click", (e) => {
    if (e.target === m || e.target.closest(".nov-cerrar, #nov-ok")) cerrarNovedades();
    else if (e.target.closest("#nov-historial")) abrirNovedades(true);
  });
  requestAnimationFrame(() => m.classList.add("visible"));
  m.querySelector("#nov-ok")?.focus({ preventScroll: true });
  return true;
}
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.getElementById("novedades-modal")) {
    e.stopPropagation();
    cerrarNovedades();
  }
}, true);
let novedadesRevisando = false;
async function mostrarNovedadesSiToca(intento = 0) {
  const actual = window.SAIR_VERSION?.numero;
  if (!actual || !currentUser || novedadesRevisando) return;
  if ((!userUsername || document.getElementById("intro-veil")) && intento < 8) {
    setTimeout(() => mostrarNovedadesSiToca(intento + 1), 1500);
    return;
  }
  if (politicasModal?.classList.contains("visible") || document.getElementById("novedades-modal") || document.getElementById("bienvenida-modal")) return;
  novedadesRevisando = true;
  try {
    if (localStorage.getItem(POLITICAS_ACEPTADAS_KEY) !== POLITICAS_VERSION) return;
    if (debeMostrarBienvenida()) {
      await abrirBienvenida();
      return;
    }
    if (localStorage.getItem(NOVEDADES_VISTA_KEY) === actual) return;
    if (await abrirNovedades(false)) localStorage.setItem(NOVEDADES_VISTA_KEY, actual);
  } catch {
  } finally {
    novedadesRevisando = false;
  }
}
document.getElementById("btn-ver-novedades")?.addEventListener("click", () => {
  closeModal("settings-modal");
  abrirNovedades(true);
});
setTimeout(mostrarNovedadesSiToca, (typeof INTRO_LIMPIEZA_MS === "number" ? INTRO_LIMPIEZA_MS : 2600) + 600);
function bienvenidaClave() {
  return `sair1_bienvenida_${currentUser?.id || ""}`;
}
function debeMostrarBienvenida() {
  if (!currentUser || currentUser.user_metadata?.bienvenida_vista) return false;
  try {
    if (localStorage.getItem(bienvenidaClave())) return false;
  } catch {
    return false;
  }
  return /^user_[a-z0-9]{6,}$/i.test(userUsername || "");
}
function marcarBienvenidaVista() {
  try {
    localStorage.setItem(bienvenidaClave(), "1");
    if (window.SAIR_VERSION?.numero) localStorage.setItem(NOVEDADES_VISTA_KEY, window.SAIR_VERSION.numero);
  } catch {
  }
  sbClient?.auth.updateUser({ data: { bienvenida_vista: true } }).catch(() => {
  });
}
function cerrarBienvenida() {
  const m = document.getElementById("bienvenida-modal");
  if (!m) return;
  marcarBienvenidaVista();
  m.classList.remove("visible");
  setTimeout(() => m.remove(), 220);
}
function avatarBienvenidaHtml(url, nombre) {
  const img = sanitizeImageUrl(url || "");
  return img ? `<img src="${escapeHtml(img)}" alt="">` : `<span>${escapeHtml((nombre || "?").trim().charAt(0).toUpperCase() || "?")}</span>`;
}
async function abrirBienvenida() {
  document.getElementById("bienvenida-modal")?.remove();
  const estado = { paso: 1, avatar: userAvatarUrl || null, guardando: false, regalo: null };
  try {
    const { data } = await sbClient.from("cr_regalos").select("creditos,creado_en").eq("user_id", currentUser.id).maybeSingle();
    if (data?.creditos) estado.regalo = data;
  } catch {
  }
  const m = document.createElement("div");
  m.id = "bienvenida-modal";
  m.className = "nov-overlay bienv-overlay";
  m.setAttribute("role", "dialog");
  m.setAttribute("aria-modal", "true");
  m.setAttribute("aria-labelledby", "bienv-titulo");
  document.body.appendChild(m);
  const puntos = () => `<div class="bienv-puntos" aria-hidden="true">${[1, 2, 3].map((n) => `<span class="${n === estado.paso ? "activo" : n < estado.paso ? "hecho" : ""}"></span>`).join("")}</div>`;
  const pintar = () => {
    let cabeza = "", cuerpo = "", pie = "";
    if (estado.paso === 1) {
      const sugerido = /^user_/i.test(userUsername || "") ? "" : userUsername || "";
      cabeza = `<h2 id="bienv-titulo">¡Bienvenido a SAIR!</h2><p>Antes de empezar, ¿cómo quieres que te vean los demás?</p>`;
      cuerpo = `<div class="bienv-perfil"><button type="button" class="bienv-avatar" id="bienv-avatar" aria-label="Elegir foto de perfil">${avatarBienvenidaHtml(estado.avatar, sugerido || "?")}<span class="bienv-avatar-editar">${estado.avatar ? "Cambiar foto" : "Elegir foto"}</span></button><label class="form-label" for="bienv-nombre">Tu nombre de usuario</label><input type="text" id="bienv-nombre" class="form-input" maxlength="20" autocomplete="off" spellcheck="false" placeholder="Ej: luna_rolera" value="${escapeHtml(sugerido)}"><p class="username-hint" id="bienv-hint">3-20 caracteres: letras, números y _.</p></div>`;
      pie = `<button type="button" class="btn btn-ghost btn-small" data-bienv="saltar">Ahora no</button><button type="button" class="btn btn-primary btn-small" data-bienv="guardar">Siguiente</button>`;
    } else if (estado.paso === 2) {
      const tieneKey = typeof getGeminiKey === "function" && !!getGeminiKey();
      cabeza = `<h2 id="bienv-titulo">¿Quién le da vida a tus personajes?</h2><p>Elige cómo responde la IA. Puedes cambiarlo cuando quieras en Ajustes de Rol.</p>`;
      const regalo = estado.regalo ? `<div class="bienv-regalo"><span class="bienv-regalo-ico" aria-hidden="true">🎁</span><div><strong>¡Eres de las primeras 10 personas!</strong><p>Te regalamos ${Number(estado.regalo.creditos) || 20} Créditos de Rol para que pruebes SAIR ya mismo. Vencen ${typeof textoVenceCR === "function" ? textoVenceCR(new Date(new Date(estado.regalo.creado_en).getTime() + 14 * 864e5).toISOString()) : "en 14 días"}.</p></div></div>` : "";
      cuerpo = `${regalo}<div class="bienv-motores"><div class="bienv-motor"><span class="bienv-motor-ico" aria-hidden="true">🔑</span><div><strong>Gratis con tu API Key de Gemini</strong><p>Sacas una clave gratis de Google en 3 pasos y no le pagas nada a SAIR. Google pone un límite diario de uso.</p><button type="button" class="btn btn-ghost btn-small" data-bienv="gemini">${tieneKey ? "Ya tienes una clave ✓" : "Ver cómo sacarla"}</button></div></div><div class="bienv-motor bienv-motor-cr"><span class="bienv-motor-ico" aria-hidden="true">⚡</span><div><strong>Créditos de Rol</strong><p>Sin configurar nada: compras un paquete y chateas con nuestra IA. Cada mensaje gasta 1 CR.</p>${estado.regalo ? `<button type="button" class="btn btn-primary btn-small" data-bienv="usar-regalo">${usaCR() ? "Usando tus CR ✓" : "Usar mis CR de regalo"}</button>` : `<button type="button" class="btn btn-ghost btn-small" data-bienv="cr">Ver paquetes</button>`}</div></div></div>`;
      pie = `<button type="button" class="btn btn-ghost btn-small" data-bienv="atras">Atrás</button><button type="button" class="btn btn-primary btn-small" data-bienv="siguiente">Siguiente</button>`;
    } else {
      const enChat = document.getElementById("chat-view")?.classList.contains("visible") && currentCharacter;
      cabeza = `<h2 id="bienv-titulo">Tu primera historia</h2><p>${enChat ? "Todo listo para empezar." : "Elige un personaje de la Comunidad y salúdalo."}</p>`;
      if (enChat) {
        cuerpo = `<div class="bienv-listo"><div class="bienv-sug-avatar">${avatarBienvenidaHtml(currentCharacter.avatar_url, currentCharacter.nombre)}</div><p><strong>${escapeHtml(currentCharacter.nombre)}</strong> ya te está esperando en el chat.</p></div>`;
        pie = `<button type="button" class="btn btn-primary btn-small" data-bienv="fin">¡A rolear!</button>`;
      } else {
        cuerpo = `<div class="bienv-sugeridos" id="bienv-sugeridos"><p class="bienv-vacio">Buscando personajes…</p></div>`;
        pie = `<button type="button" class="btn btn-ghost btn-small" data-bienv="comunidad">Ver toda la Comunidad</button><button type="button" class="btn btn-primary btn-small" data-bienv="fin">Terminar</button>`;
      }
    }
    m.innerHTML = `<div class="nov-modal bienv-modal"><header class="nov-cabeza"><span class="nov-chip">✨ Paso ${estado.paso} de 3</span><button type="button" class="modal-close nov-cerrar" data-bienv="saltar" aria-label="Cerrar">✕</button>${cabeza}${puntos()}</header><div class="nov-cuerpo">${cuerpo}</div><footer class="nov-pie">${pie}</footer></div>`;
    if (estado.paso === 1) requestAnimationFrame(() => m.querySelector("#bienv-nombre")?.focus({ preventScroll: true }));
    else m.querySelector('[data-bienv="siguiente"], [data-bienv="fin"]')?.focus({ preventScroll: true });
    if (estado.paso === 3 && m.querySelector("#bienv-sugeridos")) cargarSugeridosBienvenida(m.querySelector("#bienv-sugeridos"));
  };
  const guardarPerfil = async () => {
    if (estado.guardando) return;
    const input = m.querySelector("#bienv-nombre"), hint = m.querySelector("#bienv-hint"), btn = m.querySelector('[data-bienv="guardar"]');
    const nombre = input.value.trim(), avatar = sanitizeImageUrl(estado.avatar || "") || null;
    const cambiaNombre = nombre !== userUsername, cambiaAvatar = avatar !== (sanitizeImageUrl(userAvatarUrl || "") || null);
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(nombre)) {
      hint.textContent = nombre ? "❌ Usa 3-20 caracteres: letras, números y _." : "Escribe un nombre, o pulsa «Ahora no» para elegirlo después.";
      hint.className = "username-hint error";
      shakeElement(input);
      return;
    }
    if (!cambiaNombre && !cambiaAvatar) {
      estado.paso = 2;
      return pintar();
    }
    estado.guardando = true;
    btn.disabled = true;
    btn.textContent = "Guardando…";
    try {
      const cambios = {};
      if (cambiaNombre) cambios.username = nombre;
      if (cambiaAvatar) cambios.avatar_url = avatar;
      const { error } = await sbClient.from("perfiles").update(cambios).eq("user_id", currentUser.id);
      if (error) {
        if (error.code === "23505" || /duplicate|unique/i.test(error.message || "")) throw new Error("Ese nombre ya lo tiene alguien. Prueba con otro.");
        throw new Error(mensajeErrorImagen(error.message));
      }
      if (cambiaNombre) userUsername = nombre;
      if (cambiaAvatar) userAvatarUrl = avatar;
      guardarInfoUsuarioLocal();
      actualizarUIPerfil();
      estado.paso = 2;
      pintar();
    } catch (err) {
      playErrorSound();
      hint.textContent = `❌ ${err.message}`;
      hint.className = "username-hint error";
      btn.disabled = false;
      btn.textContent = "Siguiente";
    } finally {
      estado.guardando = false;
    }
  };
  m.addEventListener("click", async (e) => {
    if (e.target === m) return;
    if (e.target.closest("#bienv-avatar")) {
      const elegida = await elegirDeBiblioteca("avatar", estado.avatar);
      if (elegida) {
        estado.avatar = elegida;
        const btn = m.querySelector("#bienv-avatar");
        if (btn) btn.innerHTML = `${avatarBienvenidaHtml(elegida, "?")}<span class="bienv-avatar-editar">Cambiar foto</span>`;
      }
      return;
    }
    const chatear = e.target.closest("[data-bienv-chatear]");
    if (chatear) {
      cerrarBienvenida();
      try {
        await abrirChatConPersonaje(chatear.dataset.bienvChatear);
      } catch (err) {
        showToast(`❌ ${err.message}`, "error");
      }
      return;
    }
    const accion = e.target.closest("[data-bienv]")?.dataset.bienv;
    if (!accion) return;
    if (accion === "saltar") {
      if (estado.paso < 3 && !await confirmarSAIR("¿Saltar la bienvenida?", "Puedes cambiar tu nombre y tu foto cuando quieras tocando tu perfil arriba.", { aceptar: "Saltar", cancelar: "Seguir" })) return;
      cerrarBienvenida();
    } else if (accion === "guardar") guardarPerfil();
    else if (accion === "siguiente") {
      estado.paso = 3;
      pintar();
    } else if (accion === "atras") {
      estado.paso = 1;
      pintar();
    } else if (accion === "gemini") {
      cerrarBienvenida();
      fijarMotorIA("gemini");
      prepararModalRol();
      openModal("role-modal");
      const tutorial = document.getElementById("api-tutorial");
      if (tutorial) tutorial.open = true;
      setTimeout(() => tutorial?.scrollIntoView({ block: "center", behavior: "smooth" }), 250);
    } else if (accion === "cr") {
      cerrarBienvenida();
      irATiendaCR();
    } else if (accion === "usar-regalo") {
      fijarMotorIA("cr", "flash");
      if (typeof cargarLotesCR === "function") cargarLotesCR().catch(() => {
      });
      showToast("⚡ Listo: tu IA usa tus Créditos de Rol de regalo");
      estado.paso = 3;
      pintar();
    } else if (accion === "comunidad") {
      cerrarBienvenida();
      document.querySelector('.dashboard-tab[data-view="community"]')?.click();
    } else if (accion === "fin") cerrarBienvenida();
  });
  m.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.id === "bienv-nombre") {
      e.preventDefault();
      guardarPerfil();
    }
  });
  pintar();
  requestAnimationFrame(() => m.classList.add("visible"));
  return true;
}
async function cargarSugeridosBienvenida(zona) {
  try {
    const { filas } = await listarPersonajesComunidad({ orden: "populares" });
    const lista = filas.filter((p) => p.user_id !== currentUser?.id).slice(0, 3);
    if (!zona.isConnected) return;
    if (!lista.length) {
      zona.innerHTML = `<p class="bienv-vacio">Todavía no hay personajes públicos. ¡Crea el primero con «Crear personaje»!</p>`;
      return;
    }
    zona.innerHTML = lista.map((p) => `<div class="bienv-sug"><div class="bienv-sug-avatar">${avatarBienvenidaHtml(p.avatar_url, p.nombre)}</div><div class="bienv-sug-cuerpo"><strong>${escapeHtml(p.nombre)}</strong><p>${escapeHtml((p.descripcion_corta || "").slice(0, 140))}</p></div><button type="button" class="btn btn-primary btn-small" data-bienv-chatear="${escapeHtml(p.id)}">Chatear</button></div>`).join("");
  } catch {
    if (zona.isConnected) zona.innerHTML = `<p class="bienv-vacio">No pude cargar los personajes. Míralos en la pestaña Comunidad.</p>`;
  }
}
