let abortarGeneracion = null;
let generacionCancelada = false;
function textoDetenido(base) {
  return typeof usaCR === "function" && usaCR() ? `${base} Los CR de esta respuesta ya se usaron.` : base;
}
let rateLimitRetryHandler = null;
let streamTextoActual = "";
let streamUltimoPintado = 0;
const STREAM_PINTADO_MS = 60;
const chatStopBtn = document.getElementById("chat-stop-btn");
let generacionEnCurso = null, vistaChat = 0;
function fotoContextoChat() {
  return { chatId: currentChatId, personaje: currentCharacter, grupo: currentGrupo, mentes: mentesGrupo, notas: notasRolCache, fijados: fijadosCache, excluidos: fijadosExcluidos, loreId: lore.personajeId, loreEntradas: lore.entradas, historial: historialCompleto };
}
function ponerContextoChat(c) {
  currentChatId = c.chatId;
  currentCharacter = c.personaje;
  currentGrupo = c.grupo;
  mentesGrupo = c.mentes;
  notasRolCache = c.notas;
  fijadosCache = c.fijados;
  fijadosExcluidos = c.excluidos;
  lore.personajeId = c.loreId;
  lore.entradas = c.loreEntradas;
  historialCompleto = c.historial;
}
function origenEnVista(origen) {
  return currentChatId === origen.chatId && vistaChat === origen.vista;
}
function conOrigen(origen, fn) {
  if (!origen || origenEnVista(origen)) return fn();
  const ahora = fotoContextoChat();
  ponerContextoChat(origen.contexto);
  try {
    return fn();
  } finally {
    ponerContextoChat(ahora);
  }
}
function dejarVistaChat() {
  if (generacionEnCurso && origenEnVista(generacionEnCurso)) generacionEnCurso.contexto = fotoContextoChat();
  return ++vistaChat;
}
function excluirFijadosDe(origen, ids) {
  const excluidos = new Set(ids);
  if (origenEnVista(origen)) fijadosExcluidos = excluidos;
  origen.contexto.excluidos = excluidos;
}
function nuevaBurbujaRespuesta(origen) {
  const aqui = currentChatId === origen.chatId;
  origen.bubble = agregarBubble("", "assistant", true, null, aqui, aqui ? null : document.createDocumentFragment());
  return origen.bubble;
}
function reponerBurbujaEnCurso() {
  const bubble = generacionEnCurso?.bubble;
  if (!bubble || generacionEnCurso.chatId !== currentChatId || bubble.isConnected) return;
  const id = bubble.dataset.mensajeId, igual = id && document.querySelector(`#chat-messages .message-bubble[data-mensaje-id="${CSS.escape(id)}"]`);
  if (igual) igual.replaceWith(bubble);
  else document.getElementById("chat-messages").appendChild(bubble);
}
async function cerrarFueraDeVista(origen, aviso, tipo) {
  origen.bubble = null;
  if (currentChatId !== origen.chatId) {
    showToast(aviso, tipo);
    if (currentCharacter && currentCharacter.id === origen.contexto.personaje?.id) renderChatList();
    return;
  }
  const vista = dejarVistaChat();
  if (currentGrupo) cargarMentesGrupo(origen.chatId);
  try {
    const { mensajes } = await cargarHistorialCompleto(origen.chatId);
    if (vista !== vistaChat) return;
    establecerHistorialChat(mensajes);
    refrescarMedidorContexto(origen.chatId, mensajes);
  } catch (err) {
    console.warn("⚠️ No se pudo recargar el chat:", err?.message || err);
  }
}
function nombreOrigen(origen) {
  return String(origen.contexto.personaje?.nombre || "").trim() || "El personaje";
}
function empezarGeneracion() {
  detenerLectura();
  generacionEnCurso = { chatId: currentChatId, vista: vistaChat, contexto: fotoContextoChat(), bubble: null };
  isStreaming = true;
  generacionCancelada = false;
  streamTextoActual = "";
  streamUltimoPintado = 0;
  pintarSugerencias();
  mostrarBotonDetener(true);
  return generacionEnCurso;
}
let detenerSalidaTimer = 0;
function mostrarBotonDetener(v) {
  document.querySelector("#chat-view .chat-main")?.classList.toggle("generando", !!v);
  if (!chatStopBtn) return;
  clearTimeout(detenerSalidaTimer);
  if (v) {
    chatStopBtn.classList.remove("saliendo");
    chatStopBtn.hidden = false;
    if (typeof setExtraPopoverOpen === "function") setExtraPopoverOpen(false);
    return;
  }
  if (chatStopBtn.hidden) return;
  chatStopBtn.classList.add("saliendo");
  detenerSalidaTimer = setTimeout(() => {
    chatStopBtn.hidden = true;
    chatStopBtn.classList.remove("saliendo");
  }, 260);
}
function terminarGeneracion() {
  isStreaming = false;
  generacionEnCurso = null;
  prepararAccionCR("mensaje");
  abortarGeneracion = null;
  mostrarBotonDetener(false);
}
function detenerGeneracion() {
  if (abortarGeneracion && !abortarGeneracion.signal.aborted) abortarGeneracion.abort("usuario");
}
function pintarStreaming(bubble, texto) {
  streamTextoActual = texto;
  const ahora = performance.now();
  if (ahora - streamUltimoPintado < STREAM_PINTADO_MS) return;
  streamUltimoPintado = ahora;
  if (/^\s*\[\[?[a-z]{0,6}$/i.test(texto)) return;
  bubble.innerHTML = renderMarkdown(texto) + '<span class="streaming-cursor"></span>';
  if (bubble.isConnected) scrollChatToBottom();
}
async function guardarRespuestaParcial(origen, bubble) {
  const parcial = String(streamTextoActual || "").trim();
  if (!parcial) {
    origen.bubble = null;
    if (bubble) bubble.remove();
    showToast(textoDetenido("⏹️ Generación detenida."));
    return;
  }
  try {
    const mensaje = await guardarMensaje(origen.chatId, "assistant", parcial);
    if (bubble) {
      bubble.dataset.mensajeId = mensaje.id;
      bubble.dataset.originalText = parcial;
      bubble.innerHTML = renderMarkdown(parcial);
      agregarBotones(bubble, "assistant");
    }
    motivoIncompletaUltimaGeneracion = "DETENIDA";
    marcarRespuestaIncompleta(mensaje.id);
    const aviso = textoDetenido("⏹️ Generación detenida. Se guardó lo que se alcanzó a escribir.");
    if (!origenEnVista(origen)) {
      await cerrarFueraDeVista(origen, aviso);
      return;
    }
    origen.bubble = null;
    if (!historialCompleto.some((m) => m.id === mensaje.id)) historialCompleto.push(mensaje);
    historialTotalMensajes = Math.max(historialTotalMensajes + 1, historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant").length);
    chatOffset = historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant").length;
    renderizarChatPaginado();
    showToast(aviso);
  } catch (err) {
    if (bubble) bubble.innerHTML = renderMarkdown(parcial);
    showToast(textoDetenido("⏹️ Generación detenida."));
  }
}
if (chatStopBtn) chatStopBtn.addEventListener("click", detenerGeneracion);
function nuevoIdMensaje() {
  return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}
function variantesDe(mensaje) {
  if (!mensaje) return [];
  const lista = Array.isArray(mensaje.variantes) ? mensaje.variantes.filter((v) => typeof v === "string" && v.length) : [];
  if (lista.length) return lista;
  return typeof mensaje.contenido === "string" && mensaje.contenido.length ? [mensaje.contenido] : [];
}
function indiceVariante(mensaje) {
  const lista = variantesDe(mensaje);
  if (!lista.length) return 0;
  const i = Number(mensaje && mensaje.variante_activa);
  return Number.isFinite(i) ? Math.min(Math.max(i, 0), lista.length - 1) : 0;
}
function contenidoVariante(mensaje) {
  const lista = variantesDe(mensaje);
  return lista.length ? lista[indiceVariante(mensaje)] : String(mensaje && mensaje.contenido || "");
}
function copiarHistorial(lista) {
  return (Array.isArray(lista) ? lista : []).map((m) => ({ ...m, variantes: Array.isArray(m.variantes) ? m.variantes.slice() : m.variantes }));
}
function aplicarVariantesUI(bubble, mensaje) {
  if (!bubble) return;
  const previo = bubble.querySelector(".msg-variantes");
  if (previo) previo.remove();
  const lista = variantesDe(mensaje);
  if (lista.length < 2) return;
  const i = indiceVariante(mensaje);
  const cont = document.createElement("div");
  cont.className = "msg-variantes";
  cont.setAttribute("role", "group");
  cont.setAttribute("aria-label", "Versiones de esta respuesta");
  cont.innerHTML = `<button type="button" class="btn-variante" data-dir="-1" title="Versión anterior" aria-label="Ver la versión anterior de la respuesta"${i === 0 ? " disabled" : ""}>‹</button><span class="variante-contador" aria-live="polite">${i + 1}/${lista.length}</span><button type="button" class="btn-variante" data-dir="1" title="Versión siguiente" aria-label="Ver la versión siguiente de la respuesta"${i === lista.length - 1 ? " disabled" : ""}>›</button>`;
  bubble.appendChild(cont);
}
function actualizarBubbleVariante(bubble, mensaje) {
  const texto = contenidoVariante(mensaje);
  bubble.dataset.originalText = texto;
  bubble.innerHTML = currentGrupo ? htmlBurbujaGrupo(bubble, texto) : renderMarkdown(texto);
  agregarBotones(bubble, "assistant");
  aplicarAvisoRespuestaIncompleta(bubble);
  aplicarVariantesUI(bubble, mensaje);
  pintarFijados(true);
}
async function persistirVariantes(mensaje) {
  if (!mensaje || !mensaje.id) return;
  const variantes = variantesDe(mensaje), activa = indiceVariante(mensaje);
  if (!variantes.length) return;
  try {
    const { error } = await sbClient.rpc("guardar_variantes_mensaje", { p_mensaje_id: mensaje.id, p_variantes: variantes, p_variante_activa: activa });
    if (error) throw new Error(error.message);
  } catch (err) {
    console.warn("⚠️ No se pudieron guardar las variantes:", err && err.message);
  }
}
async function cambiarVariante(bubble, dir) {
  const mensajeId = bubble && bubble.dataset ? bubble.dataset.mensajeId : "";
  if (!mensajeId || isStreaming || !dir) return;
  const mensaje = historialCompleto.find((m) => String(m.id) === String(mensajeId));
  if (!mensaje) return;
  const lista = variantesDe(mensaje);
  if (lista.length < 2) return;
  const nuevo = Math.min(Math.max(indiceVariante(mensaje) + dir, 0), lista.length - 1);
  if (nuevo === indiceVariante(mensaje)) return;
  mensaje.variante_activa = nuevo;
  mensaje.contenido = lista[nuevo];
  actualizarBubbleVariante(bubble, mensaje);
  anunciarEstado(`Versión ${nuevo + 1} de ${lista.length}`);
  await persistirVariantes(mensaje);
}
async function fijarVariantesElegidas(historial = historialCompleto) {
  const pendientes = historial.filter((m) => m && m.rol === "assistant" && variantesDe(m).length > 1);
  if (!pendientes.length) return 0;
  for (const mensaje of pendientes) {
    const elegida = contenidoVariante(mensaje);
    mensaje.variantes = [elegida];
    mensaje.variante_activa = 0;
    mensaje.contenido = elegida;
    await persistirVariantes(mensaje);
    const bubble = document.querySelector(`.message-bubble[data-mensaje-id="${mensaje.id}"]`);
    if (bubble) aplicarVariantesUI(bubble, mensaje);
  }
  return pendientes.length;
}
async function transmitirStream(bubble, generator, prefijo = "", origen = null) {
  let texto = "";
  for await (const chunk of generator) {
    texto += chunk;
    if (!bubble) continue;
    const typing = bubble.querySelector(".typing-indicator");
    if (typing) typing.remove();
    pintarStreaming(bubble, prefijo + texto);
  }
  if (bubble) bubble.innerHTML = renderMarkdown(prefijo + texto);
  const razonNormas = razonAvisoNormas(texto);
  if (razonNormas !== null && !avisoNormasEsDelPedido(texto)) conOrigen(origen, () => registrarAvisoNormas(razonNormas));
  anunciarEstado("Respuesta lista");
  return texto;
}
function esErrorRateLimit(err) {
  const msg = err?.message || "";
  return msg.includes("429") || /rate limit|quota|too many requests|resource_exhausted/i.test(msg);
}
function contarMensajesVisibles() {
  return historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant").length;
}
function puedeSeguirEscena() {
  if (currentGrupo && !historialCompleto.some((m) => m.rol === "user" || m.rol === "assistant")) return true;
  for (let i = historialCompleto.length - 1; i >= 0; i--) {
    const m = historialCompleto[i];
    if (m?.rol === "user") return false;
    if (m?.rol === "assistant") return !!String(m.contenido || "").trim() && !razonAvisoNormas(m.contenido);
  }
  return false;
}
function actualizarEstadoBotonEnviar() {
  const hayTexto = !!chatInput.value.trim();
  const seguir = !hayTexto && !!currentChatId && !!currentCharacter && !isStreaming && puedeSeguirEscena();
  chatSendBtn.disabled = !currentChatId || isStreaming || !hayTexto && !seguir;
  chatSendBtn.classList.toggle("modo-seguir", seguir);
  chatSendBtn.setAttribute("aria-label", seguir ? "Seguir la historia sin escribir nada" : "Enviar mensaje");
  chatSendBtn.title = seguir ? "Seguir: el personaje continúa la escena sin que escribas nada" : "";
  pintarSugerencias();
}
async function seguirEscena() {
  if (currentGrupo) {
    if (!currentChatId || isStreaming || chatInput.value.trim() || !puedeSeguirEscena()) return;
    if (!exigirCRGrupo()) return;
    detenerDictado();
    await ejecutarTurnoGrupo({ textoUsuario: null });
    return;
  }
  if (!currentChatId || isStreaming || !currentCharacter || chatInput.value.trim() || !puedeSeguirEscena()) return;
  if (!exigirIA()) return;
  detenerDictado();
  const origen = empezarGeneracion();
  actualizarEstadoBotonEnviar();
  const bubbleIA = nuevaBurbujaRespuesta(origen);
  try {
    await fijarVariantesElegidas(origen.contexto.historial);
    await responderAlUltimoMensaje(origen, bubbleIA, INSTRUCCION_SEGUIR);
  } catch (err) {
    if (generacionCancelada) {
      generacionCancelada = false;
      await guardarRespuestaParcial(origen, bubbleIA);
      return;
    }
    origen.bubble = null;
    bubbleIA.remove();
    showToast(`❌ ${esErrorRateLimit(err) ? "Vas muy rápido. Espera unos segundos e inténtalo de nuevo." : err.message}`, "error");
  } finally {
    finalizarGeneracionUI(origen);
  }
}
function finalizarGeneracionUI(origen) {
  if (generacionEnCurso === origen) {
    fijadosExcluidos = new Set();
    terminarGeneracion();
  }
  actualizarEstadoBotonEnviar();
  if (currentChatId === origen.chatId) refrescarPreviaChat(true);
}
const ICONO_REINTENTAR = '<svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.63 4.36a9 9 0 0 0 14.85-3.36L23 14"></path></svg>';
function mostrarErrorEnBurbuja(origen, bubbleIA, err, textoUsuario) {
  origen.bubble = null;
  if (currentChatId !== origen.chatId || !bubbleIA.isConnected) {
    showToast(`❌ ${nombreOrigen(origen)} no pudo responder${currentChatId === origen.chatId ? "" : " en el otro chat"}: ${err.message}`, "error");
    return;
  }
  bubbleIA.querySelector(".typing-indicator")?.remove();
  ultimoMensajeEnviado = textoUsuario;
  if (esErrorRateLimit(err)) {
    mostrarErrorRateLimit(bubbleIA, err.message, "send", { text: textoUsuario, bubbleIA });
    return;
  }
  bubbleIA.className = "message-bubble error";
  bubbleIA.innerHTML = `⚠️ ${escapeHtml(err.message)}`;
  const actionsDiv = document.createElement("div");
  actionsDiv.className = "message-actions";
  actionsDiv.innerHTML = `<button type="button" class="btn-message btn-retry-send" style="background:rgba(255,77,143,.15);border-color:var(--pink);color:var(--pink);">${ICONO_REINTENTAR}Reintentar</button>`;
  bubbleIA.appendChild(actionsDiv);
}
async function generarEnBurbuja(origen, bubbleIA, historialProcesado, textoUsuario) {
  const generator = enviarAGeminiStream(origen.contexto.personaje.system_prompt, historialProcesado, textoUsuario, origen);
  return transmitirStream(bubbleIA, generator, "", origen);
}
async function responderAlUltimoMensaje(origen, bubbleIA, textoUsuario) {
  const { mensajes } = await cargarHistorialCompleto(origen.chatId);
  const { historialProcesado, historialGuardar, necesitaActualizacion } = await procesarHistorialSiEsNecesario(mensajes, { origen });
  if (necesitaActualizacion) await actualizarHistorialChat(origen.chatId, historialGuardar || historialProcesado);
  const textoCompleto = await generarEnBurbuja(origen, bubbleIA, historialProcesado, textoUsuario);
  if (!textoCompleto.trim()) bubbleIA.innerHTML = '<em style="color:var(--text-3)">Respuesta vacía</em>';
  const mensajeAssistant = await guardarMensaje(origen.chatId, "assistant", textoCompleto);
  bubbleIA.dataset.mensajeId = mensajeAssistant.id;
  bubbleIA.dataset.originalText = textoCompleto;
  bubbleIA.innerHTML = renderMarkdown(textoCompleto);
  agregarBotones(bubbleIA, "assistant");
  if (!origenEnVista(origen)) {
    marcarRespuestaIncompleta(mensajeAssistant.id);
    await cerrarFueraDeVista(origen, `💬 ${nombreOrigen(origen)} te respondió en el otro chat`);
    return;
  }
  origen.bubble = null;
  if (!historialCompleto.some((m) => m.id === mensajeAssistant.id)) historialCompleto.push(mensajeAssistant);
  historialTotalMensajes = Math.max(historialTotalMensajes + 1, contarMensajesVisibles());
  chatOffset = contarMensajesVisibles();
  renderizarChatPaginado();
  marcarRespuestaIncompleta(mensajeAssistant.id);
  leerRespuestaNueva(mensajeAssistant.id, mensajeAssistant.contenido);
  refrescarMedidorContexto();
}
async function restaurarTrasFallo(origen, err, historialOriginal, contexto) {
  origen.bubble = null;
  if (historialOriginal) {
    await actualizarHistorialChat(origen.chatId, historialOriginal).catch(() => {
    });
    if (origenEnVista(origen)) establecerHistorialChat(historialOriginal);
    else if (currentChatId === origen.chatId) await cerrarFueraDeVista(origen);
  }
  if (generacionCancelada) {
    generacionCancelada = false;
    showToast(textoDetenido("⏹️ Generación detenida. La conversación quedó como estaba."));
    return true;
  }
  console.error(`Error al ${contexto}:`, err);
  return false;
}
async function reintentarRespuestaAsistente(bubbleIA, textoUsuario) {
  if (currentGrupo) {
    if (!currentChatId || isStreaming || !exigirCRGrupo()) return;
    bubbleIA?.remove();
    await ejecutarTurnoGrupo({ textoUsuario: textoUsuario || null });
    return;
  }
  if (!currentChatId || isStreaming || !textoUsuario) return;
  if (!exigirIA()) return;
  const origen = empezarGeneracion();
  origen.bubble = bubbleIA;
  bubbleIA.className = "message-bubble assistant";
  bubbleIA.innerHTML = '<div class="typing-indicator"><span></span><span></span><span></span></div>';
  try {
    await responderAlUltimoMensaje(origen, bubbleIA, textoUsuario);
  } catch (err) {
    if (generacionCancelada) {
      generacionCancelada = false;
      await guardarRespuestaParcial(origen, bubbleIA);
      return;
    }
    mostrarErrorEnBurbuja(origen, bubbleIA, err, textoUsuario);
  } finally {
    finalizarGeneracionUI(origen);
  }
}
async function enviarMensaje() {
  if (!currentChatId || isStreaming) return;
  const texto = chatInput.value.trim();
  if (!texto) return;
  ultimoMensajeEnviado = texto;
  const MAX_MSG_LENGTH = 8e3;
  if (texto.length > MAX_MSG_LENGTH) {
    showToast(`Mensaje demasiado largo (máx. ${MAX_MSG_LENGTH} caracteres)`, "error");
    return;
  }
  if (currentGrupo ? !exigirCRGrupo() : !exigirIA()) return;
  detenerDictado();
  document.getElementById("chat-empty")?.remove();
  document.querySelector("#chat-messages .grupo-inicio")?.remove();
  const userBubble = agregarBubble(texto, "user");
  chatInput.value = "";
  chatInput.style.height = "auto";
  const origen = empezarGeneracion();
  chatSendBtn.disabled = true;
  try {
    const mensajeUser = await guardarMensaje(origen.chatId, "user", texto);
    userBubble.dataset.mensajeId = mensajeUser.id;
    agregarBotones(userBubble, "user");
    if (origenEnVista(origen)) {
      borrarBorrador(origen.chatId);
      if (!historialCompleto.some((m) => m.id === mensajeUser.id)) historialCompleto.push(mensajeUser);
      historialTotalMensajes = Math.max(historialTotalMensajes + 1, contarMensajesVisibles());
    }
  } catch (err) {
    showToast("Error al guardar mensaje: " + err.message, "error");
    userBubble.remove();
    if (origenEnVista(origen) && !chatInput.value.trim()) {
      chatInput.value = texto;
      chatInput.style.height = "auto";
      chatInput.style.height = Math.min(chatInput.scrollHeight, 150) + "px";
    } else if (currentChatId !== origen.chatId) guardarBorradorDe(origen.chatId, texto);
    finalizarGeneracionUI(origen);
    return;
  }
  if (origen.contexto.grupo) {
    await ejecutarTurnoGrupo({ textoUsuario: texto, origen });
    return;
  }
  const bubbleIA = nuevaBurbujaRespuesta(origen);
  try {
    await fijarVariantesElegidas(origen.contexto.historial);
    await responderAlUltimoMensaje(origen, bubbleIA, texto);
  } catch (err) {
    if (generacionCancelada) {
      generacionCancelada = false;
      await guardarRespuestaParcial(origen, bubbleIA);
      return;
    }
    mostrarErrorEnBurbuja(origen, bubbleIA, err, texto);
  } finally {
    finalizarGeneracionUI(origen);
  }
}
function iniciarEdicionMensaje(bubble) {
  if (isStreaming) {
    showToast("Espera a que termine la respuesta actual", "error");
    return;
  }
  const textoOriginal = bubble.dataset.originalText || "", mensajeId = bubble.dataset.mensajeId;
  bubble.dataset.backupHTML = bubble.innerHTML;
  bubble.classList.add("editing");
  bubble.innerHTML = `<textarea class="edit-textarea">${escapeHtml(textoOriginal)}</textarea><div class="edit-actions"><button type="button" class="edit-cancel">Cancelar</button><button type="button" class="edit-save">Guardar y regenerar</button></div>`;
  const textarea = bubble.querySelector(".edit-textarea");
  textarea.focus();
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  textarea.style.height = "auto";
  textarea.style.height = Math.min(textarea.scrollHeight, 200) + "px";
  textarea.addEventListener("input", () => {
    textarea.style.height = "auto";
    textarea.style.height = Math.min(textarea.scrollHeight, 200) + "px";
  });
}
function cancelarEdicionMensaje(bubble) {
  bubble.classList.remove("editing");
  bubble.innerHTML = bubble.dataset.backupHTML || "";
  delete bubble.dataset.backupHTML;
}
document.getElementById("chat-messages").addEventListener("click", async (e) => {
  const btnPin = e.target.closest(".btn-pin");
  if (btnPin) {
    const bubble = btnPin.closest(".message-bubble");
    if (bubble && !isStreaming) alternarFijado(bubble);
    return;
  }
  const btnDelMensaje = e.target.closest(".btn-delete-msg");
  if (btnDelMensaje) {
    const bubble = btnDelMensaje.closest(".message-bubble"), id = bubble && bubble.dataset ? bubble.dataset.mensajeId : "";
    const chatId = currentChatId, avisoFijado = estaFijado(id) ? " También se quita de los mensajes fijados." : "";
    if (id && !isStreaming && await confirmarSAIR("¿Eliminar este mensaje?", `Se borra de este chat y no se puede deshacer.${avisoFijado}`, { aceptar: "Eliminar", peligro: true })) {
      try {
        await eliminarMensajeDeChat(chatId, id);
        ajustarFijadosTrasCorte([id], {}, chatId);
        showToast("🗑️ Mensaje eliminado");
        if (currentChatId !== chatId) return;
        refrescarMedidorContexto();
        const { mensajes } = await cargarHistorialCompleto(chatId);
        if (currentChatId === chatId) establecerHistorialChat(mensajes);
      } catch (err) {
        showToast(`❌ ${err.message}`, "error");
      }
    }
    return;
  }
  const btnVariante = e.target.closest(".btn-variante");
  if (btnVariante) {
    const b = btnVariante.closest(".message-bubble");
    if (b && !btnVariante.disabled) cambiarVariante(b, parseInt(btnVariante.dataset.dir, 10) || 0);
    return;
  }
  const btnContinuar = e.target.closest(".btn-continuar-respuesta");
  if (btnContinuar) {
    const b = btnContinuar.closest(".message-bubble");
    if (b) continuarRespuesta(b);
    return;
  }
  const btnRetrySend = e.target.closest(".btn-retry-send");
  if (btnRetrySend) {
    const bubble = btnRetrySend.closest(".message-bubble");
    if (bubble) reintentarRespuestaAsistente(bubble, ultimoMensajeEnviado);
    return;
  }
  const btnRegen = e.target.closest(".btn-regenerate");
  if (btnRegen) {
    const mensajeId = btnRegen.dataset.mensajeId, bubble = btnRegen.closest(".message-bubble");
    if (mensajeId && bubble) alternarCuadroGiro(bubble, mensajeId);
    return;
  }
  const btnCopy = e.target.closest(".btn-copy");
  if (btnCopy) {
    const bubble = btnCopy.closest(".message-bubble"), texto = bubble.dataset.originalText || bubble.innerText.replace(/Copiar|Editar|Regenerar|Eliminar|Leer|Detener/g, "").trim();
    try {
      await navigator.clipboard.writeText(texto);
      showToast("📋 Mensaje copiado");
    } catch (err) {
      showToast("❌ No se pudo copiar", "error");
    }
    return;
  }
  const btnEdit = e.target.closest(".btn-edit-msg");
  if (btnEdit) {
    const bubble = btnEdit.closest(".message-bubble");
    iniciarEdicionMensaje(bubble);
    return;
  }
  const btnSave = e.target.closest(".edit-save");
  if (btnSave) {
    const bubble = btnSave.closest(".message-bubble");
    await guardarEdicionMensaje(bubble);
    return;
  }
  const btnCancel = e.target.closest(".edit-cancel");
  if (btnCancel) {
    const bubble = btnCancel.closest(".message-bubble");
    cancelarEdicionMensaje(bubble);
  }
});
function establecerHistorialChat(historial, opciones = {}) {
  historialCompleto = Array.isArray(historial) ? historial.slice() : [];
  historialTotalMensajes = historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant").length;
  historialTieneMas = false;
  chatOffset = historialTotalMensajes;
  renderizarChatPaginado({ scrollToBottom: opciones.scrollToBottom !== false });
}
async function confirmarCorteChat(origen, titulo, cuantos, aceptar) {
  terminarGeneracion();
  if (currentChatId !== origen.chatId) return null;
  const texto = cuantos === 1 ? "El mensaje que viene después se borra, porque la historia cambia desde aquí." : `Los ${cuantos} mensajes que vienen después se borran, porque la historia cambia desde aquí.`;
  if (!await confirmarSAIR(titulo, texto, { aceptar, peligro: true }) || currentChatId !== origen.chatId || isStreaming) return null;
  return empezarGeneracion();
}
async function regenerarRespuesta(mensajeId, bubbleElement, { giro = "", cortes = 0 } = {}) {
  if (currentGrupo) return regenerarMensajeGrupo(mensajeId, bubbleElement, { giro, cortes });
  if (isStreaming) {
    showToast("Espera a que termine la respuesta actual", "error");
    return;
  }
  if (!exigirIA()) return;
  let origen = empezarGeneracion();
  let historialOriginal = null;
  let modoVariante = false;
  try {
    const { mensajes } = await cargarHistorialCompleto(origen.chatId);
    const idx = mensajes.findIndex((m) => m.id === mensajeId);
    if (idx < 0 || mensajes[idx].rol !== "assistant") throw new Error("Mensaje no encontrado o inválido");
    const objetivo = mensajes[idx];
    const historialBase = mensajes.slice(0, idx);
    const anterior = historialBase.filter((m) => m.rol === "user" || m.rol === "assistant").at(-1);
    if (!anterior) throw new Error("El saludo no se puede regenerar");
    const textoTurno = anterior.rol === "user" ? anterior.contenido : INSTRUCCION_SEGUIR;
    modoVariante = idx === mensajes.length - 1;
    if (modoVariante && variantesDe(objetivo).length >= MAX_VARIANTES) {
      showToast(`Esta respuesta ya tiene ${MAX_VARIANTES} versiones. Elige una o edita tu mensaje`, "error");
      return;
    }
    if (!modoVariante && cortes !== mensajes.length - idx - 1) {
      const sigue = await confirmarCorteChat(origen, "¿Regenerar esta respuesta?", mensajes.length - idx - 1, "Regenerar");
      if (!sigue) return;
      origen = sigue;
    }
    if (giro) origen.giro = { texto: giro, descartada: contenidoVariante(objetivo) };
    historialOriginal = copiarHistorial(mensajes);
    const cortados = mensajes.slice(idx).map((m) => String(m.id));
    excluirFijadosDe(origen, modoVariante ? [String(mensajeId)] : cortados);
    if (!modoVariante) {
      if (currentChatId === origen.chatId) establecerHistorialChat(historialBase);
      await actualizarHistorialChat(origen.chatId, historialBase);
    }
    const { historialProcesado, historialGuardar, necesitaActualizacion } = await procesarHistorialSiEsNecesario(historialBase, { origen });
    if (necesitaActualizacion) {
      const conResumen = [...historialGuardar || historialProcesado, ...modoVariante ? [objetivo] : []];
      await actualizarHistorialChat(origen.chatId, conResumen);
      if (!modoVariante && currentChatId === origen.chatId) establecerHistorialChat(conResumen);
    }
    const bubbleIA = modoVariante ? bubbleElement || document.querySelector(`.message-bubble[data-mensaje-id="${mensajeId}"]`) : nuevaBurbujaRespuesta(origen);
    if (!bubbleIA) throw new Error("No se encontró la respuesta en pantalla");
    origen.bubble = bubbleIA;
    reponerBurbujaEnCurso();
    bubbleIA.className = "message-bubble assistant";
    prepararAccionCR("regenerar");
    const textoCompleto = await generarEnBurbuja(origen, bubbleIA, historialProcesado, textoTurno);
    if (!textoCompleto.trim()) throw new Error("La IA no generó ninguna respuesta");
    if (modoVariante) {
      const enMemoria = origenEnVista(origen) && historialCompleto.find((m) => String(m.id) === String(mensajeId)) || objetivo;
      const lista = variantesDe(enMemoria).slice();
      lista.push(textoCompleto);
      enMemoria.variantes = lista;
      enMemoria.variante_activa = lista.length - 1;
      enMemoria.contenido = textoCompleto;
      await persistirVariantes(enMemoria);
      if (!origenEnVista(origen)) {
        marcarRespuestaIncompleta(mensajeId);
        await cerrarFueraDeVista(origen, `✅ Versión ${lista.length} generada en el otro chat`);
        return;
      }
      origen.bubble = null;
      actualizarBubbleVariante(bubbleIA, enMemoria);
      marcarRespuestaIncompleta(mensajeId);
      leerRespuestaNueva(mensajeId, textoCompleto);
      showToast(`✅ Versión ${lista.length} generada · usa ‹ › para comparar`);
    } else {
      const nuevoMensaje = { id: nuevoIdMensaje(), rol: "assistant", contenido: textoCompleto };
      const historialFinal = [...necesitaActualizacion ? historialGuardar || historialProcesado : historialBase, nuevoMensaje];
      await actualizarHistorialChat(origen.chatId, historialFinal);
      ajustarFijadosTrasCorte(cortados, { [String(mensajeId)]: { id: nuevoMensaje.id, texto: textoCompleto.trim() } }, origen.chatId);
      recordarGiro(nuevoMensaje.id, giro);
      if (!origenEnVista(origen)) {
        marcarRespuestaIncompleta(nuevoMensaje.id);
        await cerrarFueraDeVista(origen, "✅ Respuesta regenerada en el otro chat");
        return;
      }
      origen.bubble = null;
      establecerHistorialChat(historialFinal);
      marcarRespuestaIncompleta(nuevoMensaje.id);
      leerRespuestaNueva(nuevoMensaje.id, textoCompleto);
      showToast("✅ Respuesta regenerada");
    }
  } catch (err) {
    if (await restaurarTrasFallo(origen, err, historialOriginal, "regenerar")) return;
    if (esErrorRateLimit(err) && currentChatId === origen.chatId) mostrarErrorRateLimit(null, err.message, "regenerate", { mensajeId, giro, cortes, bubbleElement: document.querySelector(`[data-mensaje-id="${mensajeId}"]`) });
    else showToast(`❌ ${err.message}`, "error");
  } finally {
    finalizarGeneracionUI(origen);
  }
}
async function guardarEdicionMensaje(bubble) {
  if (currentGrupo) return guardarEdicionGrupo(bubble);
  if (isStreaming) return;
  const textarea = bubble.querySelector(".edit-textarea");
  const nuevoTexto = textarea?.value.trim();
  const mensajeId = bubble.dataset.mensajeId;
  if (!nuevoTexto) {
    showToast("El mensaje no puede estar vacío", "error");
    return;
  }
  if (!exigirIA()) return;
  let origen = empezarGeneracion();
  let historialOriginal = null;
  try {
    const { mensajes } = await cargarHistorialCompleto(origen.chatId);
    const idx = mensajes.findIndex((m) => m.id === mensajeId);
    if (idx < 0 || mensajes[idx].rol !== "user") throw new Error("Mensaje no encontrado o inválido");
    const despues = mensajes.length - idx - 1;
    if (despues > 1) {
      const sigue = await confirmarCorteChat(origen, "¿Editar y seguir desde aquí?", despues, "Editar");
      if (!sigue) return;
      origen = sigue;
    }
    historialOriginal = copiarHistorial(mensajes);
    const cortados = mensajes.slice(idx).map((m) => String(m.id));
    excluirFijadosDe(origen, cortados);
    const nuevoMsg = { id: nuevoIdMensaje(), rol: "user", contenido: nuevoTexto };
    const historialBase = [...mensajes.slice(0, idx), nuevoMsg];
    if (currentChatId === origen.chatId) establecerHistorialChat(historialBase);
    await actualizarHistorialChat(origen.chatId, historialBase);
    const { historialProcesado, historialGuardar, necesitaActualizacion } = await procesarHistorialSiEsNecesario(historialBase, { origen });
    if (necesitaActualizacion) {
      await actualizarHistorialChat(origen.chatId, historialGuardar || historialProcesado);
      if (currentChatId === origen.chatId) establecerHistorialChat(historialGuardar || historialProcesado);
    }
    const bubbleIA = nuevaBurbujaRespuesta(origen);
    prepararAccionCR("editar");
    const textoCompleto = await generarEnBurbuja(origen, bubbleIA, historialProcesado, nuevoTexto);
    if (!textoCompleto.trim()) throw new Error("La IA no generó ninguna respuesta");
    const mensajeAssistant = { id: nuevoIdMensaje(), rol: "assistant", contenido: textoCompleto };
    const historialFinal = [...necesitaActualizacion ? historialGuardar || historialProcesado : historialBase, mensajeAssistant];
    await actualizarHistorialChat(origen.chatId, historialFinal);
    ajustarFijadosTrasCorte(cortados, { [String(mensajeId)]: { id: nuevoMsg.id, texto: nuevoTexto } }, origen.chatId);
    if (!origenEnVista(origen)) {
      marcarRespuestaIncompleta(mensajeAssistant.id);
      await cerrarFueraDeVista(origen, `💬 ${nombreOrigen(origen)} te respondió en el otro chat`);
      return;
    }
    origen.bubble = null;
    establecerHistorialChat(historialFinal);
    marcarRespuestaIncompleta(mensajeAssistant.id);
    leerRespuestaNueva(mensajeAssistant.id, textoCompleto);
    showToast("✅ Mensaje editado y respuesta regenerada");
  } catch (err) {
    if (await restaurarTrasFallo(origen, err, historialOriginal, "editar")) return;
    showToast(`❌ ${err.message}`, "error");
  } finally {
    finalizarGeneracionUI(origen);
  }
}
const authScreen = document.getElementById("auth-screen"), dashboard = document.getElementById("dashboard");
window.addEventListener("DOMContentLoaded", () => {
  initApp();
});
const MAX_FIJADOS = 5, MAX_TEXTO_FIJADO = 3000;
let fijadosCache = { chatId: null, lista: [] }, fijadosEnNube = true, fijadosExcluidos = new Set();
function claveFijados(chatId) {
  return `sair1_fijados_${chatId}`;
}
function normalizarFijados(valor) {
  return (Array.isArray(valor) ? valor : []).filter((f) => f && typeof f.id === "string" && f.id && typeof f.texto === "string" && f.texto.trim() && (f.rol === "user" || f.rol === "assistant")).slice(0, MAX_FIJADOS).map((f) => ({ id: f.id, rol: f.rol, texto: f.texto.slice(0, MAX_TEXTO_FIJADO), creado_en: typeof f.creado_en === "string" ? f.creado_en : null, fijado_en: typeof f.fijado_en === "string" ? f.fijado_en : null }));
}
function leerFijadosLocal(chatId) {
  try {
    return normalizarFijados(JSON.parse(localStorage.getItem(claveFijados(chatId)) || "[]"));
  } catch {
    return [];
  }
}
function guardarFijadosLocal(chatId, lista) {
  try {
    if (lista.length) localStorage.setItem(claveFijados(chatId), JSON.stringify(lista));
    else localStorage.removeItem(claveFijados(chatId));
  } catch {
  }
}
function fijadosActuales() {
  return currentChatId && fijadosCache.chatId === currentChatId ? fijadosCache.lista : [];
}
function estaFijado(id) {
  return !!id && fijadosActuales().some((f) => f.id === String(id));
}
function ordenarFijados(lista) {
  return lista.slice().sort((a, b) => String(a.creado_en || a.fijado_en || "").localeCompare(String(b.creado_en || b.fijado_en || "")));
}
async function subirFijados(chatId, lista) {
  if (!fijadosEnNube || !chatId || !currentUser) return false;
  const { error } = await sbClient.from("chats").update({ fijados: lista }).eq("id", chatId).eq("user_id", currentUser.id);
  if (!error) return true;
  if (esErrorColumnaInexistente(error)) fijadosEnNube = false;
  console.warn("📌 Fijados guardados solo en este dispositivo:", error.message);
  return false;
}
async function cargarFijados(chatId) {
  fijadosExcluidos = new Set();
  const local = chatId ? leerFijadosLocal(chatId) : [];
  fijadosCache = { chatId, lista: local };
  pintarFijados();
  if (!chatId || !fijadosEnNube || !currentUser) return;
  try {
    const { data, error } = await sbClient.from("chats").select("fijados").eq("id", chatId).eq("user_id", currentUser.id).single();
    if (error) throw error;
    if (fijadosCache.chatId !== chatId) return;
    const nube = normalizarFijados(data?.fijados);
    if (nube.length || !local.length) {
      fijadosCache = { chatId, lista: nube };
      guardarFijadosLocal(chatId, nube);
    } else await subirFijados(chatId, local);
  } catch (err) {
    if (esErrorColumnaInexistente(err)) fijadosEnNube = false;
    console.warn("📌 Fijados sin sincronización en la nube:", err.message);
  }
  pintarFijados();
}
async function guardarFijados(lista, chatId = currentChatId) {
  if (!chatId) return;
  const limpio = ordenarFijados(normalizarFijados(lista));
  guardarFijadosLocal(chatId, limpio);
  if (fijadosCache.chatId === chatId) fijadosCache = { chatId, lista: limpio };
  pintarFijados();
  await subirFijados(chatId, limpio);
}
function textoActualFijado(f) {
  const m = historialCompleto.find((x) => String(x.id) === f.id);
  const texto = m ? String(contenidoVariante(m) || "").trim() : "";
  return texto && texto.length <= MAX_TEXTO_FIJADO ? texto : f.texto;
}
function pintarFijados(sincronizar = false) {
  const lista = fijadosActuales(), ids = new Set(lista.map((f) => f.id));
  document.querySelectorAll("#chat-messages .message-bubble[data-mensaje-id]").forEach((b) => {
    const fijado = ids.has(b.dataset.mensajeId);
    b.classList.toggle("fijado", fijado);
    const btn = b.querySelector(".btn-pin");
    if (btn) {
      btn.setAttribute("aria-pressed", fijado ? "true" : "false");
      btn.title = fijado ? "Quitar de los mensajes fijados" : "Fijar: la IA lo recordará siempre, tal cual";
      const t = btn.querySelector(".btn-pin-texto");
      if (t) t.textContent = fijado ? "Fijado" : "Fijar";
    }
  });
  const n = lista.length, boton = document.getElementById("chat-fijados-btn");
  if (boton) {
    boton.classList.toggle("fijados-activo", n > 0);
    const c = boton.querySelector(".fijados-cuenta");
    if (c) c.textContent = n ? String(n) : "";
  }
  const sub = document.getElementById("chat-extra-fijados-sub");
  if (sub) sub.textContent = n ? `${n} de ${MAX_FIJADOS} · la IA los recuerda siempre` : "Mensajes que la IA nunca olvida";
  if (historiaEnPantalla("fijados")) pintarListaFijados();
  pintarIndiceHistoria();
  if (sincronizar && n) {
    let cambio = false;
    const nueva = lista.map((f) => {
      const texto = textoActualFijado(f);
      if (texto === f.texto) return f;
      cambio = true;
      return { ...f, texto };
    });
    if (cambio) guardarFijados(nueva);
  }
}
async function alternarFijado(bubble) {
  const id = bubble?.dataset?.mensajeId;
  if (!id || !currentChatId) return;
  const lista = fijadosActuales().slice(), i = lista.findIndex((f) => f.id === id);
  if (i >= 0) {
    lista.splice(i, 1);
    await guardarFijados(lista);
    showToast("📌 Mensaje desfijado");
    return;
  }
  const texto = String(bubble.dataset.originalText || "").trim();
  if (!texto) return;
  if (texto.length > MAX_TEXTO_FIJADO) {
    showToast(`Ese mensaje es muy largo para fijarlo (máximo ${MAX_TEXTO_FIJADO.toLocaleString("es")} caracteres)`, "error");
    return;
  }
  if (lista.length >= MAX_FIJADOS) {
    showToast(`Ya tienes ${MAX_FIJADOS} mensajes fijados. Quita uno para fijar otro`, "error");
    abrirFijados();
    return;
  }
  const m = historialCompleto.find((x) => String(x.id) === id);
  lista.push({ id, rol: bubble.classList.contains("user") ? "user" : "assistant", texto, creado_en: m?.creado_en || new Date().toISOString(), fijado_en: new Date().toISOString() });
  await guardarFijados(lista);
  showToast("📌 Mensaje fijado: la IA lo recordará siempre");
}
function ajustarFijadosTrasCorte(cortados, reemplazos = {}, chatId = currentChatId) {
  const lista = fijadosCache.chatId === chatId ? fijadosCache.lista : leerFijadosLocal(chatId);
  if (!lista.length || !cortados.length) return;
  const fuera = new Set(cortados.map(String));
  const nueva = [];
  for (const f of lista) {
    if (!fuera.has(f.id)) nueva.push(f);
    else if (reemplazos[f.id]) {
      const r = reemplazos[f.id];
      if (r.texto && r.texto.length <= MAX_TEXTO_FIJADO) nueva.push({ ...f, id: r.id, texto: r.texto });
    }
  }
  if (nueva.length !== lista.length || nueva.some((f, i) => f !== lista[i])) guardarFijados(nueva, chatId);
}
function bloqueFijadosParaIA(nombre) {
  const lista = fijadosActuales().filter((f) => !fijadosExcluidos.has(f.id));
  if (!lista.length) return "";
  return `[MENSAJES FIJADOS · {{user}} los fijó para que nunca los olvides. Pasaron así, palabra por palabra, y siguen siendo parte de la historia aunque ya no aparezcan en la conversación]
${lista.map((f) => `— ${f.rol === "user" ? "{{user}}" : nombre}:\n${textoActualFijado(f)}`).join("\n\n")}
[FIN DE LOS MENSAJES FIJADOS]`;
}
function pintarListaFijados() {
  const cont = document.getElementById("fijados-lista"), lista = fijadosActuales(), nombre = currentCharacter?.nombre || "Personaje";
  cont.innerHTML = lista.length ? lista.map((f) => {
    const suyo = f.rol === "assistant" && currentGrupo ? autorMensajeGrupo(textoActualFijado(f)) : null, texto = suyo ? suyo.texto : textoActualFijado(f);
    const autor = f.rol === "user" ? userRoleName || "Tú" : suyo?.miembro ? nombreMiembro(suyo.miembro) : nombre;
    const visible = !!document.querySelector(`#chat-messages .message-bubble[data-mensaje-id="${CSS.escape(f.id)}"]`);
    return `<article class="hi-cita ${f.rol}" data-id="${escapeHtml(f.id)}"><blockquote>${f.rol === "assistant" ? renderMarkdown(texto) : renderTextoUsuario(texto)}</blockquote><footer><span>${escapeHtml(autor)}</span>${visible ? '<button type="button" class="s6-enlace fijado-ir">Ver en el chat</button>' : "<span>Ya no está en pantalla</span>"}<button type="button" class="s6-enlace fijado-quitar">Quitar</button></footer></article>`;
  }).join("") : htmlVacioHistoria("Todavía no hay mensajes fijados", "Fija una promesa, una confesión o un dato que no se pueda perder: toca «Fijar» debajo de cualquier mensaje.");
  pieHistoria("fijados", lista.length >= MAX_FIJADOS ? `Ya hay ${MAX_FIJADOS}, el máximo. Quita uno para fijar otro.` : lista.length ? "Para fijar otro, toca «Fijar» debajo de cualquier mensaje." : "");
}
function abrirFijados() {
  if (!currentChatId) {
    showToast("Abre un chat primero", "error");
    return;
  }
  pintarListaFijados();
  mostrarSeccionHistoria("fijados");
}
document.getElementById("chat-fijados-btn")?.addEventListener("click", abrirFijados);
document.getElementById("fijados-lista")?.addEventListener("click", async (e) => {
  const item = e.target.closest(".hi-cita");
  if (!item) return;
  const id = item.dataset.id;
  if (e.target.closest(".fijado-quitar")) {
    await guardarFijados(fijadosActuales().filter((f) => f.id !== id));
    showToast("📌 Mensaje desfijado");
    return;
  }
  if (e.target.closest(".fijado-ir")) {
    const b = document.querySelector(`#chat-messages .message-bubble[data-mensaje-id="${CSS.escape(id)}"]`);
    closeModal("historia-modal");
    if (b && !historiaEnPantalla()) {
      b.scrollIntoView({ block: "center", behavior: "smooth" });
      b.classList.remove("fijado-destello");
      void b.offsetWidth;
      b.classList.add("fijado-destello");
    }
  }
});
const GIRO_MAX_PALABRAS = 40;
const GIRO_IDEAS = [["Más corta", "Más corta y directa."], ["Menos drama", "Menos dramático, más natural."], ["Otro rumbo", "Que pase algo inesperado que cambie la escena."]];
const girosRecordados = new Map();
function recordarGiro(mensajeId, texto) {
  if (texto) girosRecordados.set(String(mensajeId), texto);
  else girosRecordados.delete(String(mensajeId));
}
function cerrarCuadroGiro() {
  const cuadro = document.querySelector("#chat-messages .giro");
  if (!cuadro) return;
  cuadro.closest(".message-bubble")?.classList.remove("con-giro");
  cuadro.remove();
}
function alternarCuadroGiro(bubble, mensajeId) {
  if (bubble.querySelector(".giro")) {
    cerrarCuadroGiro();
    return;
  }
  if (isStreaming) {
    showToast("Espera a que termine la respuesta actual", "error");
    return;
  }
  if (!(currentGrupo ? exigirCRGrupo() : exigirIA())) return;
  const visibles = historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant");
  const idx = visibles.findIndex((m) => String(m.id) === String(mensajeId));
  if (idx === 0 && !currentGrupo) {
    showToast("El saludo no se puede regenerar", "error");
    return;
  }
  const cortes = idx < 0 ? 0 : visibles.length - idx - 1;
  if (idx >= 0 && !cortes && variantesDe(visibles[idx]).length >= MAX_VARIANTES) {
    showToast(`Esta respuesta ya tiene ${MAX_VARIANTES} versiones. Elige una o edita tu mensaje`, "error");
    return;
  }
  cerrarCuadroGiro();
  const cuadro = document.createElement("form");
  cuadro.className = "giro";
  cuadro.dataset.mensajeId = mensajeId;
  cuadro.dataset.cortes = cortes;
  const aviso = cortes ? `<p class="giro-aviso">${cortes === 1 ? "El mensaje que viene después se borra" : `Los ${cortes} mensajes que vienen después se borran`}, porque la historia cambia desde aquí.</p>` : "";
  cuadro.innerHTML = `<label class="giro-titulo" for="giro-texto">¿Cómo quieres que responda?</label><textarea id="giro-texto" class="giro-texto" rows="2" maxlength="400" placeholder="Opcional. Déjalo vacío para solo regenerar." aria-describedby="giro-cuenta"></textarea><div class="giro-ideas">${GIRO_IDEAS.map(([nombre], i) => `<button type="button" class="giro-idea" data-idea="${i}">${nombre}</button>`).join("")}</div>${aviso}<div class="giro-pie"><span class="giro-cuenta" id="giro-cuenta"></span><button type="button" class="giro-cancelar">Cancelar</button><button type="submit" class="giro-enviar">Regenerar</button></div>`;
  bubble.appendChild(cuadro);
  bubble.classList.add("con-giro");
  const campo = cuadro.querySelector(".giro-texto");
  campo.value = girosRecordados.get(String(mensajeId)) || "";
  pintarCuadroGiro(cuadro);
  if (!tecladoTactil.matches) campo.focus({ preventScroll: true });
  cuadro.scrollIntoView({ block: "nearest" });
}
function pintarCuadroGiro(cuadro) {
  const campo = cuadro.querySelector(".giro-texto"), palabras = contarPalabrasTurno(campo.value), pasado = palabras > GIRO_MAX_PALABRAS;
  const cuenta = cuadro.querySelector(".giro-cuenta");
  cuenta.textContent = `${palabras}/${GIRO_MAX_PALABRAS} palabras`;
  cuenta.classList.toggle("pasado", pasado);
  campo.setAttribute("aria-invalid", String(pasado));
  cuadro.querySelector(".giro-enviar").disabled = pasado;
  campo.style.height = "auto";
  campo.style.height = `${Math.min(campo.scrollHeight + 2, 160)}px`;
}
function enviarCuadroGiro(cuadro) {
  const campo = cuadro.querySelector(".giro-texto"), giro = campo.value.replace(/\s+/g, " ").trim();
  if (isStreaming || contarPalabrasTurno(giro) > GIRO_MAX_PALABRAS) return;
  const mensajeId = cuadro.dataset.mensajeId, cortes = Number(cuadro.dataset.cortes) || 0, bubble = cuadro.closest(".message-bubble");
  recordarGiro(mensajeId, giro);
  cerrarCuadroGiro();
  regenerarRespuesta(mensajeId, bubble, { giro, cortes });
}
document.getElementById("chat-messages").addEventListener("input", (e) => {
  const cuadro = e.target.closest(".giro");
  if (cuadro) pintarCuadroGiro(cuadro);
});
document.getElementById("chat-messages").addEventListener("submit", (e) => {
  const cuadro = e.target.closest(".giro");
  if (!cuadro) return;
  e.preventDefault();
  enviarCuadroGiro(cuadro);
});
document.getElementById("chat-messages").addEventListener("keydown", (e) => {
  const cuadro = e.target.closest(".giro");
  if (!cuadro || e.isComposing) return;
  if (e.key === "Escape") {
    e.stopPropagation();
    const bubble = cuadro.closest(".message-bubble");
    cerrarCuadroGiro();
    bubble?.querySelector(".btn-regenerate")?.focus({ preventScroll: true });
  } else if (e.key === "Enter" && !e.shiftKey && !tecladoTactil.matches && e.target.matches(".giro-texto")) {
    e.preventDefault();
    enviarCuadroGiro(cuadro);
  }
});
document.getElementById("chat-messages").addEventListener("click", (e) => {
  const cuadro = e.target.closest(".giro");
  if (!cuadro) return;
  if (e.target.closest(".giro-cancelar")) {
    cerrarCuadroGiro();
    return;
  }
  const idea = e.target.closest(".giro-idea");
  if (!idea) return;
  const campo = cuadro.querySelector(".giro-texto"), texto = GIRO_IDEAS[idea.dataset.idea][1];
  if (!campo.value.includes(texto)) campo.value = `${campo.value.trim()} ${texto}`.trim();
  pintarCuadroGiro(cuadro);
  if (!tecladoTactil.matches) campo.focus({ preventScroll: true });
});
