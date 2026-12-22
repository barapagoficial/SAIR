const HISTORIA_ABRIR = {
  notas: () => abrirNotasRol(),
  fijados: () => abrirFijados(),
  mundo: () => abrirLorebook(),
  diario: () => currentGrupo ? abrirMentesGrupo() : abrirDiario(),
  resumen: () => abrirObras("recap"),
  capitulos: () => abrirObras("capitulo")
};
const historiaEstado = { seccion: "notas" };
const HISTORIA_ICONOS = {
  copiar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
  descargar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 11l5 5 5-5M4 21h16"/></svg>',
  borrar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>'
};
function botonIconoHistoria(icono, texto, atributos) {
  return `<button type="button" class="hi-ico" ${atributos} title="${texto}" aria-label="${texto}">${HISTORIA_ICONOS[icono]}</button>`;
}
function historiaEnPantalla(seccion) {
  return document.getElementById("historia-modal").classList.contains("visible") && (!seccion || historiaEstado.seccion === seccion);
}
function mensajesDeHistoria() {
  return historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant");
}
function pintarPortadaHistoria() {
  const foto = document.getElementById("hi-foto"), nombre = currentCharacter?.nombre || "Tu historia", n = mensajesDeHistoria().length;
  const img = sanitizeImageUrl(currentCharacter?.avatar_url);
  foto.innerHTML = currentGrupo ? htmlMosaicoGrupo(miembrosGrupo().map((m) => m.pj)) : img ? `<img src="${escapeHtml(img)}" alt="">` : `<i aria-hidden="true">${escapeHtml(nombre.charAt(0).toUpperCase())}</i>`;
  foto.style.setProperty("--c", colorAuraDe(currentCharacter));
  document.getElementById("hi-nombre").textContent = currentGrupo || !currentCharacter ? nombre : `${nombre} y tú`;
  document.getElementById("hi-datos").textContent = n === 1 ? "1 mensaje" : `${n.toLocaleString("es")} mensajes`;
}
function pintarIndiceHistoria() {
  if (!historiaEnPantalla()) return;
  const cuantos = (n, uno, varios, nada) => n ? `${n} ${n === 1 ? uno : varios}` : nada;
  const datos = obtenerNotasRolActual().split(/\n+/).filter((l) => l.trim()).length, resumen = obrasDeChat("recap")[0];
  const diarios = currentGrupo ? Object.values(mentesGrupo.datos || {}).filter((d) => d && (d.diario?.length || d.animo || d.quiere)).length : obtenerDiarioActual()?.personajes.length || 0;
  const cuentas = {
    notas: notasRolSinGuardar() ? "Sin guardar" : cuantos(datos, "dato", "datos", "Vacías"),
    fijados: `${fijadosActuales().length} de ${MAX_FIJADOS}`,
    mundo: cuantos(lore.personajeId === currentCharacter?.id ? lore.entradas.length : 0, "entrada", "entradas", "Vacío"),
    diario: diarioGenerando && diarioGenerando === currentChatId ? "Escribiendo…" : cuantos(diarios, "personaje", "personajes", "Sin escribir"),
    resumen: obrasEstado.recap.generando === currentChatId ? "Escribiendo…" : resumen ? fechaObra(resumen) : "Sin hacer",
    capitulos: obrasEstado.capitulo.generando === currentChatId ? "Escribiendo…" : cuantos(obrasDeChat("capitulo").length, "escrito", "escritos", "Ninguno")
  };
  document.querySelectorAll("#hi-indice [data-hi]").forEach((b) => {
    b.querySelector("small").textContent = cuentas[b.dataset.hi];
    b.setAttribute("aria-current", String(b.dataset.hi === historiaEstado.seccion));
  });
}
function mostrarSeccionHistoria(seccion) {
  const nueva = !historiaEnPantalla(seccion), hoja = document.querySelector("#historia-modal .hi");
  historiaEstado.seccion = seccion;
  hoja.querySelectorAll(".hi-pag").forEach((p) => p.hidden = p.dataset.hi !== seccion);
  hoja.classList.add("dentro");
  if (!historiaEnPantalla()) {
    pintarPortadaHistoria();
    openModal("historia-modal");
  }
  pintarIndiceHistoria();
  if (nueva) hoja.querySelector(".hi-pag:not([hidden]) .hi-cu").scrollTop = 0;
}
function pieHistoria(seccion, info, botones = "") {
  document.querySelector(`#historia-modal .hi-pag[data-hi="${seccion}"] .hi-pie`).innerHTML = `<span>${info}</span>${botones ? `<div>${botones}</div>` : ""}`;
}
function htmlVacioHistoria(titulo, texto) {
  return `<div class="hi-vacio"><h3>${titulo}</h3><p>${texto}</p></div>`;
}
function costoHistoria(accion) {
  return usaCR() ? ` por ${CR_COSTOS[accion]} CR` : "";
}
function abrirTuHistoria() {
  if (!currentChatId) {
    showToast("Abre un chat primero", "error");
    return;
  }
  const indice = window.matchMedia("(max-width: 720px)").matches;
  HISTORIA_ABRIR[indice ? "notas" : historiaEstado.seccion]();
  if (indice) document.querySelector("#historia-modal .hi").classList.remove("dentro");
}
document.getElementById("chat-historia-btn").addEventListener("click", abrirTuHistoria);
document.getElementById("historia-modal").addEventListener("click", (e) => {
  if (e.target.closest("[data-hi-volver]")) {
    document.querySelector("#historia-modal .hi").classList.remove("dentro");
    document.querySelector(`#hi-indice [data-hi="${historiaEstado.seccion}"]`).focus({ preventScroll: true });
    return;
  }
  const b = e.target.closest("#hi-indice [data-hi]");
  if (b) HISTORIA_ABRIR[b.dataset.hi]();
});
const OBRAS_TIPO = {
  recap: { seccion: "resumen", accion: "recap", primero: "Hacer el resumen", otro: "Hacer otro", crear: () => ejecutarRecapitulacion(), vacio: ["Todavía no hay ningún resumen", "Lee todo el chat y te cuenta qué ha pasado y en qué quedaron. Sirve para volver después de unos días."] },
  capitulo: { seccion: "capitulos", accion: "historiador", primero: "Escribir el primero", otro: "Escribir otro", crear: () => ejecutarHistoriador(), vacio: ["Todavía no hay capítulos", "Convierte todo lo que han vivido hasta ahora en un capítulo de novela, con sus diálogos y sin inventar nada."] }
};
const obrasEstado = { recap: { generando: null, errores: new Map(), elegida: null }, capitulo: { generando: null, errores: new Map(), elegida: null } };
let obrasSueltas = [];
function obrasDeChat(tipo, chatId = currentChatId) {
  return [...obrasSueltas.filter((o) => o.chatId === chatId), ...leerObras(chatId)].filter((o) => o.tipo === tipo);
}
function fechaObra(o) {
  const d = new Date(o.fecha), hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const dias = Math.ceil((hoy - d) / 864e5);
  if (dias <= 0) return "De hoy";
  if (dias === 1) return "De ayer";
  return `Del ${d.toLocaleDateString("es", { day: "numeric", month: "short" })}`;
}
function tituloObra(o) {
  if (o.tipo === "recap") return new Date(o.fecha).toLocaleString("es", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  let nombre = String(o.titulo || "").trim();
  const m = nombre.match(/^cap[ií]tulo[^:]{0,20}:\s*(.+)$/i);
  if (m) nombre = m[1].trim();
  const q = nombre.match(/^["'“”‘’«]([\s\S]*)["'“”‘’»]$/);
  return (q ? q[1] : nombre).trim() || "Capítulo";
}
function textoObra(o) {
  const nombre = o.nombre || currentCharacter?.nombre || "el personaje";
  return o.tipo === "recap" ? `LA HISTORIA CON ${nombre.toUpperCase()}\n\n${String(o.historia || "").trim()}\n\nAHORA MISMO\n${String(o.actualmente || "").trim()}` : `${o.titulo}\n\n${o.capitulo}`;
}
function obraElegida(tipo) {
  const lista = obrasDeChat(tipo);
  return lista.find((o) => o.id === obrasEstado[tipo].elegida) || lista[0] || null;
}
function contenidoObras(tipo) {
  return document.getElementById(tipo === "recap" ? "recap-content" : "historiador-content");
}
function abrirObras(tipo) {
  if (!currentChatId) {
    showToast("Selecciona un chat primero", "error");
    return;
  }
  pintarObras(tipo);
  mostrarSeccionHistoria(OBRAS_TIPO[tipo].seccion);
}
function pintarObras(tipo) {
  const def = OBRAS_TIPO[tipo], est = obrasEstado[tipo], cont = contenidoObras(tipo), obra = obraElegida(tipo), error = est.errores.get(currentChatId);
  pintarIndiceHistoria();
  if (est.generando && est.generando === currentChatId) {
    pieHistoria(def.seccion, "Puedes cerrar esta ventana: se guarda solo al terminar.");
    if (!cont.querySelector(".herr-carga")) mostrarCargaObra(tipo);
    return;
  }
  const crear = (texto) => `<button type="button" class="s6-bot" data-obra-crear>${texto}${costoHistoria(def.accion)}</button>`;
  if (error) {
    cont.innerHTML = htmlVacioHistoria(tipo === "recap" ? "No se pudo hacer el resumen" : "No se pudo escribir el capítulo", escapeHtml(error));
    pieHistoria(def.seccion, obra ? '<button type="button" class="s6-enlace" data-obra-volver>Ver lo guardado</button>' : "", crear("Reintentar"));
    return;
  }
  if (!obra) {
    cont.innerHTML = htmlVacioHistoria(...def.vacio);
    pieHistoria(def.seccion, `Responde ${escapeHtml(usaCR() ? CR_MODELOS[modeloCR()] : etiquetaModelo(getSummaryModel()))}.`, crear(def.primero));
    return;
  }
  const lista = obrasDeChat(tipo), orden = tipo === "capitulo" ? lista.slice().reverse() : lista;
  const nav = lista.length > 1 ? `<nav aria-label="${tipo === "recap" ? "Resúmenes guardados" : "Capítulos"}">${orden.map((o) => `<button type="button" data-obra="${escapeHtml(o.id)}" aria-current="${o.id === obra.id}">${escapeHtml(tituloObra(o))}${tipo === "capitulo" ? `<small>${escapeHtml(new Date(o.fecha).toLocaleDateString("es", { day: "numeric", month: "long" }))}</small>` : ""}</button>`).join("")}</nav>` : "";
  const cuerpo = tipo === "recap" ? `<article class="hi-libro">${prosaHtml(obra.historia)}<aside class="hi-ahora"><b>Ahora mismo</b>${prosaHtml(obra.actualmente)}</aside></article>` : `<article class="hi-libro"><h3>${escapeHtml(tituloObra(obra))}</h3>${prosaHtml(obra.capitulo)}</article>`;
  cont.innerHTML = nav ? `<div class="hi-obras">${nav}${cuerpo}</div>` : cuerpo;
  const minutos = Math.max(1, Math.round(contarPalabras(textoObra(obra)) / 220));
  pieHistoria(def.seccion, `${obra.chatId ? "Sin guardar: no queda espacio en este dispositivo. Cópialo o descárgalo." : "Guardado en este dispositivo."} ${minutos} min de lectura.`, `${botonIconoHistoria("copiar", "Copiar", 'data-obra-accion="copiar"')}${botonIconoHistoria("descargar", "Descargar", 'data-obra-accion="descargar"')}${botonIconoHistoria("borrar", "Borrar", 'data-obra-accion="borrar"')}${crear(def.otro)}`);
}
function terminarObra(tipo, chatId, obra) {
  const est = obrasEstado[tipo];
  est.generando = null;
  est.errores.delete(chatId);
  const id = guardarObra(chatId, { ...obra, tipo });
  if (id) est.elegida = id;
  else {
    const suelta = { ...obra, tipo, chatId, id: `suelta-${Date.now()}`, fecha: Date.now() };
    obrasSueltas.unshift(suelta);
    est.elegida = suelta.id;
  }
  if (currentChatId === chatId) pintarObras(tipo);
}
function fallarObra(tipo, chatId, mensaje) {
  obrasEstado[tipo].generando = null;
  obrasEstado[tipo].errores.set(chatId, mensaje);
  if (currentChatId === chatId) pintarObras(tipo);
  if (!historiaEnPantalla(OBRAS_TIPO[tipo].seccion) || currentChatId !== chatId) showToast(tipo === "recap" ? "No se pudo hacer el resumen" : "No se pudo escribir el capítulo", "error");
}
function empezarObra(tipo) {
  const est = obrasEstado[tipo];
  if (!currentChatId) return null;
  if (est.generando) {
    showToast("Todavía se está escribiendo el de otro chat. Espera a que termine", "error");
    return null;
  }
  if (!exigirIA((m) => showToast(m, "error"))) return null;
  est.generando = currentChatId;
  est.errores.delete(currentChatId);
  contenidoObras(tipo).innerHTML = "";
  pintarObras(tipo);
  return currentChatId;
}
["recap", "capitulo"].forEach((tipo) => document.querySelector(`#historia-modal .hi-pag[data-hi="${OBRAS_TIPO[tipo].seccion}"]`).addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if ("obraCrear" in b.dataset) OBRAS_TIPO[tipo].crear();
  else if ("obraVolver" in b.dataset) {
    obrasEstado[tipo].errores.delete(currentChatId);
    pintarObras(tipo);
  } else if (b.dataset.obra) {
    obrasEstado[tipo].elegida = b.dataset.obra;
    pintarObras(tipo);
    contenidoObras(tipo).scrollTop = 0;
  } else if (b.dataset.obraAccion) {
    const obra = obraElegida(tipo), chatId = currentChatId;
    if (!obra) return;
    if (b.dataset.obraAccion === "copiar") {
      try {
        await navigator.clipboard.writeText(textoObra(obra));
        showToast("Copiado");
      } catch {
        showToast("No se pudo copiar", "error");
      }
    } else if (b.dataset.obraAccion === "descargar") descargarTexto(nombreArchivo(tipo === "recap" ? `resumen-${obra.nombre || currentCharacter?.nombre || "sair"}` : tituloObra(obra)), textoObra(obra));
    else if (await confirmarSAIR(tipo === "recap" ? "¿Borrar este resumen?" : `¿Borrar «${tituloObra(obra)}»?`, "Se quita de este dispositivo y no se puede recuperar.", { aceptar: "Borrar", peligro: true })) {
      obrasSueltas = obrasSueltas.filter((o) => o.id !== obra.id);
      if (!escribirObras(chatId, leerObras(chatId).filter((o) => o.id !== obra.id))) showToast("No se pudo borrar", "error");
      if (currentChatId === chatId) pintarObras(tipo);
    }
  }
}));
