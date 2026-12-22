import { PERSONAJE_COMPARTIDO_KEY, RESPUESTA_PORTADA_KEY, abrirPersonajeCompartidoPendiente, mostrarInvitacionCompartida, personajeCompartidoPendiente, renderCharacters } from "./personajes.js";
import { cargarLotesCR, iaDisponible, iniciarCreditosRol, pintarMotorCR, pintarSaldoCR, usaCR } from "./creditos.js";
import { miembrosGrupo } from "./grupos.js";
import { mensajeErrorImagen, rutasBiblioteca } from "./biblioteca.js";
import { CACHE, CONFIG, SAIR_RECUPERACION, actualizarIndicadoresChat, actualizarUIPerfil, animacionesCompletas, cargarInfoUsuarioLocal, cargarNombreRol, cargarPerfilYRol, closeModal, escapeHtml, getGeminiKey, guardarInfoUsuarioLocal, guardarNombreRol, isGeminiApiKey, isOwner, limpiarCacheUsuario, openModal, pintarLuz, playErrorSound, sanitizeImageUrl, saveGeminiKey, shakeElement, showToast, updateApiKeyUI } from "./nucleo.js";
import { app } from "./estado.js";
import { authScreen, dashboard, dejarVistaChat } from "./chat.js";
import { animarLateral, cargarHistoriasMenu, historiasMenu, tecladoTactil } from "./comunidad.js";
import { forzarRepintado } from "./extras.js";
import { iniciarNotificaciones, mostrarNovedadesSiToca, verificarPoliticas } from "./herramientas.js";
import { SUGERENCIAS_INICIO } from "./sugerencias.js";
const ARRANQUE_TIMEOUT_MS = 8e3;
function conTimeout(promesa, ms, etiqueta) {
  let timer;
  const limite = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Tiempo agotado: ${etiqueta}`)), ms);
  });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(timer));
}
function hayPantallaVisible() {
  return ["auth-screen", "dashboard", "chat-view"].some((id) => document.getElementById(id)?.classList.contains("visible"));
}
function mostrarPantallaDeRespaldo() {
  if (hayPantallaVisible()) return;
  if (app.currentUser && cargarInfoUsuarioLocal()) {
    actualizarUIPerfil();
    showDashboard();
  } else showAuth();
}
export async function initApp() {
  setTimeout(() => {
    if (!hayPantallaVisible()) {
      console.warn("⚠️ Arranque lento: mostrando pantalla de respaldo");
      mostrarPantallaDeRespaldo();
    }
  }, ARRANQUE_TIMEOUT_MS + 2e3);
  try {
    if (!app.sbClient) {
      if (!window.supabase?.createClient) {
        console.error("❌ Supabase no cargó");
        showAuth();
        return;
      }
      app.sbClient = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: window.localStorage }
      });
      console.log("✅ Supabase client creado en initApp (fallback)");
    }
    app.sbClient.auth.onAuthStateChange((event, session2) => {
      if (event === "PASSWORD_RECOVERY") {
        SAIR_RECUPERACION.activa = true;
        if (session2) app.currentUser = session2.user;
        if (dashboard.classList.contains("visible")) revisarRecuperacionClave();
      }
      if (event === "SIGNED_OUT") {
        app.currentUser = null;
        app.userRole = null;
        app.userUsername = null;
        app.userDescription = "";
        app.userAvatarUrl = null;
        app.userBackgroundUrl = null;
        app.userAvatarPos = { x: 50, y: 50 };
        app.userBackgroundPos = { x: 50, y: 50 };
        app.userRoleName = null;
        limpiarCacheUsuario();
        try {
          localStorage.removeItem("sair_cached_user_info");
        } catch (e) {
        }
        showAuth();
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        if (session2) {
          app.currentUser = session2.user;
          if (document.getElementById("auth-screen").classList.contains("visible")) {
            cargarPerfilYRol().then(() => cargarNombreRol()).then(() => showDashboard());
          }
        }
      }
    });
    let session = null;
    try {
      const { data, error: sessionError } = await conTimeout(app.sbClient.auth.getSession(), ARRANQUE_TIMEOUT_MS, "getSession");
      if (sessionError) {
        console.warn("⚠️ Error obteniendo sesión:", sessionError.message);
      }
      session = data?.session || null;
    } catch (err) {
      console.warn("⚠️ No se pudo comprobar la sesión a tiempo:", err.message);
    }
    if (session) {
      app.currentUser = session.user;
      const tieneCache = cargarInfoUsuarioLocal();
      if (tieneCache) {
        actualizarUIPerfil();
        showDashboard();
      }
      conTimeout(Promise.all([cargarPerfilYRol(), cargarNombreRol()]), ARRANQUE_TIMEOUT_MS, "perfil").catch((err) => console.warn("⚠️ Perfil no cargado a tiempo:", err.message)).finally(() => {
        if (!tieneCache) {
          actualizarUIPerfil();
          showDashboard();
        }
      });
    } else {
      console.log("👤 No session");
      showAuth();
    }
    iniciarNotificaciones();
  } catch (err) {
    console.error("❌", err);
    mostrarPantallaDeRespaldo();
  }
}
const settingsBtn = document.getElementById("settings-btn");
export function showAuth() {
  document.querySelectorAll(".modal-overlay.visible").forEach((m) => m.classList.remove("visible"));
  const politicasEl = document.getElementById("politicas-modal");
  if (politicasEl) {
    politicasEl.classList.remove("visible");
    politicasEl._preventClose = false;
  }
  document.querySelectorAll(".modal-overlay").forEach((m) => {
    if (m.id !== "politicas-modal") {
      m.style.pointerEvents = "";
      m.style.opacity = "";
    }
  });
  authScreen.classList.add("visible");
  authScreen.classList.add("guest-welcome");
  dashboard.classList.remove("visible");
  document.getElementById("chat-view").classList.remove("visible");
  settingsBtn.classList.add("hidden");
  dejarVistaChat();
  app.currentCharacter = null;
  app.currentChatId = null;
  if (!app.currentUser) olvidarCuentaEnPantalla();
  const loginBtn = document.querySelector('#login-form button[type="submit"]');
  if (loginBtn) {
    loginBtn.disabled = false;
    loginBtn.textContent = "Entrar";
  }
  void authScreen.offsetWidth;
  forzarRepintado();
  avisarEnlaceRecuperacionInvalido();
  mostrarInvitacionCompartida();
  mostrarRegalosPortada();
  cargarVitrinaPortada();
}
function olvidarCuentaEnPantalla() {
  app.userUsername = null;
  app.userDescription = "";
  app.userAvatarUrl = null;
  app.userBackgroundUrl = null;
  app.userRoleName = null;
  app.userAvatarPos = { x: 50, y: 50 };
  app.userBackgroundPos = { x: 50, y: 50 };
  actualizarUIPerfil();
  app.crLotes = [];
  app.crSaldo = { flash: 0, pro: 0, cargado: false };
  pintarSaldoCR();
}
async function mostrarRegalosPortada() {
  const zona = document.getElementById("auth-regalo");
  if (!zona || !app.sbClient) return;
  try {
    const { data, error } = await app.sbClient.rpc("cr_regalos_restantes");
    const quedan = Number(data);
    if (error || !Number.isFinite(quedan) || quedan <= 0 || app.currentUser) {
      zona.hidden = true;
      return;
    }
    zona.innerHTML = `<span aria-hidden="true">🎁</span> <span>${quedan === 1 ? "Queda" : "Quedan"} <strong>${quedan} de 10</strong> regalos de 20 CR para cuentas nuevas.</span>`;
    zona.hidden = false;
  } catch {
    zona.hidden = true;
  }
}
function showDashboard() {
  authScreen.classList.remove("visible", "guest-welcome");
  dashboard.classList.add("visible");
  settingsBtn.classList.remove("hidden");
  limpiarCacheUsuario();
  verificarPoliticas();
  renderCharacters();
  forzarRepintado();
  abrirPersonajeCompartidoPendiente();
  iniciarCreditosRol();
  cargarHistoriasMenu();
  revisarRecuperacionClave();
  if (typeof mostrarNovedadesSiToca === "function") setTimeout(mostrarNovedadesSiToca, 1200);
}
const OJO_CLAVE = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const OJO_CLAVE_TACHADO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.6 3.4"/><path d="M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m2 2 20 20"/></svg>';
function ocultarClave(input) {
  const b = input.parentNode?.querySelector(".clave-ver");
  input.type = "password";
  if (b) {
    b.innerHTML = OJO_CLAVE;
    b.setAttribute("aria-label", "Mostrar contraseña");
    b.setAttribute("aria-pressed", "false");
  }
}
function prepararVerClave() {
  document.querySelectorAll('#auth-screen input[type="password"], #nueva-clave-modal input[type="password"]').forEach((input) => {
    if (input.dataset.verClave) return;
    input.dataset.verClave = "1";
    const caja = document.createElement("div");
    caja.className = "clave-caja";
    input.parentNode.insertBefore(caja, input);
    caja.appendChild(input);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "clave-ver";
    caja.appendChild(b);
    ocultarClave(input);
    b.addEventListener("click", () => {
      if (input.type !== "password") return ocultarClave(input);
      input.type = "text";
      b.innerHTML = OJO_CLAVE_TACHADO;
      b.setAttribute("aria-label", "Ocultar contraseña");
      b.setAttribute("aria-pressed", "true");
    });
  });
}
const TEXTOS_AUTH = {
  login: { titulo: "Entra a tu cuenta", sub: "" },
  register: { titulo: "Crea tu cuenta", sub: "" },
  recover: { titulo: "Recupera tu contraseña", sub: "" },
  confirmar: { titulo: "Revisa tu correo", sub: "" }
};
function mostrarFormularioAuth(cual) {
  const textos = TEXTOS_AUTH[cual] || TEXTOS_AUTH.login;
  const titulo = document.querySelector("#auth-screen .auth-title"), sub = document.querySelector("#auth-screen .auth-subtitle");
  if (titulo) titulo.textContent = textos.titulo;
  if (sub) sub.textContent = textos.sub;
  const invitacion = document.getElementById("auth-invitacion");
  if (sub && invitacion && !invitacion.hidden && invitacion.dataset.nombre && cual !== "recover") sub.textContent = `${cual === "login" ? "Inicia sesión" : "Crea tu cuenta gratis"} para chatear con ${invitacion.dataset.nombre}`;
  document.querySelector("#auth-screen .auth-tabs")?.classList.toggle("oculto", cual === "recover" || cual === "confirmar");
  document.querySelectorAll('#auth-screen input[data-ver-clave]').forEach(ocultarClave);
  document.querySelectorAll(".auth-form").forEach((f) => f.classList.toggle("active", f.id === `${cual}-form`));
  document.querySelectorAll(".auth-tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === cual));
  document.querySelectorAll(".form-message").forEach((m) => {
    m.className = "form-message";
    m.textContent = "";
  });
}
function avisarEnlaceRecuperacionInvalido() {
  if (!SAIR_RECUPERACION.error || SAIR_RECUPERACION.mostrada) return;
  SAIR_RECUPERACION.mostrada = true;
  try {
    history.replaceState(null, "", location.pathname);
  } catch (e) {
  }
  showToast("⚠️ El enlace del correo expiró o ya se usó. Si querías cambiar tu contraseña, pide otro desde «¿Olvidaste tu contraseña?».", "error");
}
function revisarRecuperacionClave() {
  avisarEnlaceRecuperacionInvalido();
  if (!SAIR_RECUPERACION.activa || SAIR_RECUPERACION.mostrada || !app.currentUser) return;
  SAIR_RECUPERACION.mostrada = true;
  abrirModalClave("recuperar");
}
export function abrirModalClave(modo) {
  const cambiar = modo === "cambiar";
  document.getElementById("nueva-clave-form").reset();
  document.querySelectorAll('#nueva-clave-modal input[data-ver-clave]').forEach(ocultarClave);
  document.getElementById("nueva-clave-message").className = "form-message";
  document.getElementById("nueva-clave-message").textContent = "";
  const titulo = document.getElementById("nueva-clave-titulo"), copia = document.querySelector("#nueva-clave-modal .nueva-clave-copy");
  if (titulo) titulo.textContent = cambiar ? "Cambiar contraseña" : "Crea tu nueva contraseña";
  if (copia) copia.textContent = cambiar ? "Elige una contraseña nueva para tu cuenta. La anterior dejará de funcionar." : "Entraste con el enlace de tu correo. Elige una contraseña nueva para tu cuenta.";
  openModal("nueva-clave-modal");
  setTimeout(() => document.getElementById("nueva-clave")?.focus(), 300);
}
const MENSAJE_CLAVE_REQUISITOS = "La contraseña necesita letras y números (mínimo 8)";
function claveCumpleRequisitos(clave) {
  return clave.length >= 8 && /\p{L}/u.test(clave) && /\d/u.test(clave);
}
function unirListaES(partes) {
  if (partes.length <= 1) return partes.join("");
  return partes.slice(0, -1).join(", ") + " y " + partes[partes.length - 1];
}
function requisitosClaveFaltantes(err) {
  const m = String(err?.message || "");
  const razones = Array.isArray(err?.reasons) ? err.reasons : [];
  const partes = [];
  const largo = m.match(/at least (\d+) characters?/i);
  if (largo) partes.push(`al menos ${largo[1]} caracteres`);
  else if (razones.includes("length")) partes.push("más caracteres");
  const lista = (m.split(/of each:/i)[1] || "").trim();
  if (lista) {
    if (/abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ/.test(lista)) partes.push("una letra");
    else {
      if (/abcdefghijklmnopqrstuvwxyz/.test(lista)) partes.push("una minúscula");
      if (/ABCDEFGHIJKLMNOPQRSTUVWXYZ/.test(lista)) partes.push("una mayúscula");
    }
    if (/0123456789/.test(lista)) partes.push("un número");
    if (/[!@#$%^&*()_+\-=\[\]{};':"\\|<>?~`]/.test(lista)) partes.push("un símbolo");
  } else if (razones.includes("characters")) partes.push("letras y números");
  return partes;
}
function traducirErrorClave(err) {
  const m = String(err?.message || err || "");
  const razones = Array.isArray(err?.reasons) ? err.reasons : [];
  if (/different from the old/i.test(m)) return "La contraseña nueva debe ser distinta de la anterior.";
  if (/reauthenticat/i.test(m)) return "Por seguridad, cierra sesión y vuelve a entrar antes de cambiar la contraseña, o usa «¿Olvidaste tu contraseña?».";
  if (razones.includes("pwned") || /pwned|easy to guess|known to be weak/i.test(m)) return "Esa contraseña es muy común y aparece en filtraciones. Elige otra.";
  if (err?.code === "weak_password" || /password should|weak password|too short/i.test(m)) {
    const faltan = requisitosClaveFaltantes(err);
    return faltan.length ? `Tu contraseña necesita ${unirListaES(faltan)}.` : "La contraseña es muy débil. Prueba con una más larga, con letras y números.";
  }
  if (/already registered|already been registered|already exists/i.test(m)) return "Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.";
  if (/email not confirmed/i.test(m)) return "Primero confirma tu correo: abre el enlace que te enviamos (revisa también spam).";
  if (/invalid login|invalid credentials/i.test(m)) return "Correo o contraseña incorrectos.";
  if (/valid email|invalid email|unable to validate email/i.test(m)) return "Ese correo no parece válido.";
  if (/security purposes|rate limit|too many/i.test(m)) return "Hiciste muchos intentos seguidos. Espera un momento y vuelve a intentarlo.";
  if (/signups? not allowed|signup is disabled/i.test(m)) return "El registro de cuentas nuevas está cerrado por ahora.";
  if (/session|jwt|expired/i.test(m)) return "Tu enlace expiró. Pide uno nuevo desde «¿Olvidaste tu contraseña?».";
  return "No se pudo completar. Revisa tu conexión e intenta de nuevo.";
}
let correoPorConfirmar = "", esperaReenvioHasta = 0, esperaReenvioTimer = null;
function pintarEsperaReenvio() {
  const btn = document.getElementById("btn-confirmar-reenviar");
  if (!btn) return;
  const faltan = Math.ceil((esperaReenvioHasta - Date.now()) / 1e3);
  clearTimeout(esperaReenvioTimer);
  if (faltan > 0) {
    btn.disabled = true;
    btn.textContent = `Reenviar el correo (${faltan} s)`;
    esperaReenvioTimer = setTimeout(pintarEsperaReenvio, 1e3);
  } else {
    btn.disabled = false;
    btn.textContent = "Reenviar el correo";
  }
}
function mostrarConfirmarCorreo(email, recienEnviado = true) {
  correoPorConfirmar = String(email || "").trim();
  mostrarFormularioAuth("confirmar");
  const el = document.getElementById("confirmar-correo");
  if (el) el.textContent = correoPorConfirmar;
  if (recienEnviado) esperaReenvioHasta = Date.now() + 6e4;
  pintarEsperaReenvio();
  requestAnimationFrame(() => document.getElementById("btn-confirmar-entrar")?.focus());
}
async function reenviarConfirmacion() {
  const msgEl = document.getElementById("confirmar-message"), btn = document.getElementById("btn-confirmar-reenviar");
  if (!correoPorConfirmar || !app.sbClient || Date.now() < esperaReenvioHasta) return;
  btn.disabled = true;
  btn.textContent = "Enviando…";
  msgEl.className = "form-message";
  msgEl.textContent = "";
  try {
    const { error } = await app.sbClient.auth.resend({ type: "signup", email: correoPorConfirmar, options: { emailRedirectTo: `${location.origin}${location.pathname}${personajeCompartidoPendiente() ? "?personaje=" + personajeCompartidoPendiente() : ""}` } });
    if (error) throw error;
    msgEl.className = "form-message success";
    msgEl.textContent = "Listo, te lo enviamos otra vez. Revisa también Spam.";
    esperaReenvioHasta = Date.now() + 6e4;
  } catch (err) {
    msgEl.className = "form-message error";
    const seg = Number(String(err?.message || "").match(/after (\d+) seconds/)?.[1]);
    if (seg) {
      esperaReenvioHasta = Date.now() + seg * 1e3;
      msgEl.textContent = "El correo ya va en camino. Espera un poco antes de pedir otro.";
    } else msgEl.textContent = traducirErrorClave(err);
  }
  pintarEsperaReenvio();
}
function abrirAcceso(cual) {
  authScreen.classList.remove("guest-welcome");
  terminarSecuenciaPortada();
  mostrarFormularioAuth(cual);
  const campo = document.getElementById(`${cual}-email`);
  requestAnimationFrame(() => {
    campo?.focus();
    if (document.activeElement !== campo) setTimeout(() => campo?.focus(), 500);
  });
}
const ESCENAS_PORTADA = {
  "05733c7d-e34a-44b6-a3f3-85267c8aaf57": { nombre: "Ren Kurogane", foto: "biblioteca/fotos/anime-guys.webp", color: "#eab308", escena: "*En el rincón más oscuro de la posada, un hombre de ojos dorados bebe té con una espada apoyada contra la mesa. Se da cuenta de que lo reconociste.* Siéntate. Si vas a gritar mi nombre para cobrar la recompensa, al menos espera a que termine mi té.", respuesta: "*Me siento y tomo la taza.* No quiero la recompensa. Quiero oír tu versión.", replica: "*Te sirve té sin preguntar.* Mi versión no sale en ningún cartel. *Mira la nieve por la ventana.* Bebe. Si todavía quieres oírla cuando se enfríe, te la cuento." },
  "a1694733-687b-4ad4-937b-1f016d9ec161": { nombre: "Kai Ishida", foto: "biblioteca/fotos/hood-anime-boy-hoodie-10-10.webp", color: "#22d3ee", escena: "*Son las tres de la mañana. La cerradura de tu puerta parpadea en verde y un chico encapuchado se mete adentro, con sangre en la manga.* No grites. No vine a robarte. Bueno, ya te robé el código de la puerta, pero eso no cuenta.", respuesta: "Estás sangrando. Siéntate, voy por el botiquín.", replica: "*Se deja caer en tu sofá.* ¿El botiquín? Pensé que ibas a llamar a seguridad. *El dron se apaga junto a su hombro.* Está bien. Pero apaga la luz de la ventana primero." },
  "3acf0160-ca3d-4010-a65c-7a9d34505bf9": { nombre: "Vesper", foto: "biblioteca/fotos/gothic-bat-girl.webp", color: "#dc2626", escena: "*Cientos de velas se encienden solas. Desde el púlpito te mira una mujer de negro, con alas plegadas a la espalda.* Vaya. Un visitante. Los últimos venían con antorchas y estacas. Tú vienes con un abrigo empapado y cara de no saber dónde estás.", respuesta: "Solo buscaba refugio de la tormenta. ¿De verdad vives aquí sin nadie más?", replica: "Sin nadie que respire, sí. *Sonríe sin mostrar los colmillos.* Puedes quedarte hasta que pare la tormenta. Solo no abras la puerta del sótano." },
  "c11a5ce7-ba84-4e19-add1-36614f33f939": { nombre: "Mika", foto: "biblioteca/fotos/anime-girl-3.webp", color: "#ec4899", escena: "*Tu vecina nueva, de pelo rosado y orejas de gato, sostiene el teléfono como si fuera una bomba.* ¡Perdón, perdón! Es una emergencia nivel apocalipsis. Se me cayó el internet justo antes del jefe final, con ochocientas personas viendo.", respuesta: "*Abro la puerta del todo.* Pasa, rápido. La clave está pegada en el router.", replica: "*Entra corriendo y se tira al suelo frente a tu router.* ¡Te debo la vida! *Teclea a toda velocidad.* Ya volví, y el chat dice que te salude. Di hola, rápido, te están viendo." },
  "34034681-410e-456e-8c97-63fd88a4ebfa": { nombre: "Nyx", foto: "biblioteca/fotos/purple-anime.webp", color: "#a855f7", escena: "*Humo morado, un círculo mágico que brilla y tú en el centro. Una chica con un lazo enorme te mira con la boca abierta.* ¡Se suponía que ibas a ser un demonio! ¡Con cuernos! ¡Y alas! ¿¡Tú qué eres!?", respuesta: "*Miro a mi alrededor sin entender nada.* Hace un segundo estaba en mi casa. ¿Dónde estoy?", replica: "En el sótano de la Academia Grimwald. *Abraza el libro.* Y no puedes irte todavía: si la profesora descubre que invoqué a un humano, me expulsan. Así que finge ser un demonio un ratito." }
};
const ESCENA_PORTADA_INICIAL = "3acf0160-ca3d-4010-a65c-7a9d34505bf9";
let vitrinaPortada = null, vitrinaPortadaCargando = null, escenaPortada = -1, escenaPortadaId = "", replicaPortadaTimer = 0, auraPortadaCara = "", repartoPortadaFirma = "", eligioPortada = false;
function colorPortada(p) {
  return /^#[0-9a-f]{3,8}$/i.test(p?.theme_color || "") ? p.theme_color : "#a855f7";
}
function primerNombrePortada(nombre) {
  return String(nombre || "").trim().split(/\s+/)[0] || "?";
}
function fotoPortada(p) {
  const img = sanitizeImageUrl(p.avatar_url || "");
  return img ? `<img src="${escapeHtml(img)}" alt="" decoding="async">` : `<span>${escapeHtml(primerNombrePortada(p.nombre).charAt(0).toUpperCase())}</span>`;
}
function textoEscenaPortada(texto) {
  return escapeHtml(texto).replace(/\*([^*]+)\*/g, "<em>$1</em>");
}
function palabrasPortada(texto) {
  let n = 0;
  const html = String(texto).split(/(\*[^*]+\*)/).filter(Boolean).map((seg) => {
    const narra = seg.length > 2 && seg.startsWith("*") && seg.endsWith("*"), t = narra ? seg.slice(1, -1) : seg;
    const salida = t.split(/(\s+)/).map((x) => !x || /^\s+$/.test(x) ? x : `<span class="w" style="--i:${Math.min(n++, 60)}">${escapeHtml(x)}</span>`).join("");
    return narra ? `<em>${salida}</em>` : salida;
  }).join("");
  return { html, n };
}
function ideasPortada(id, respuesta) {
  let lista = null;
  try {
    lista = SUGERENCIAS_INICIO[id];
  } catch {
  }
  return (lista || []).filter((t) => t !== respuesta);
}
function ajustarCajaPortada(caja) {
  caja.style.height = "auto";
  caja.style.height = caja.scrollHeight + "px";
}
function auraPortada(src) {
  const a = document.querySelector(".pt-aura-a"), b = document.querySelector(".pt-aura-b");
  if (!a || !b) return;
  const actual = auraPortadaCara === "a" ? a : auraPortadaCara === "b" ? b : null;
  if (!src) {
    a.classList.remove("on");
    b.classList.remove("on");
    return;
  }
  if (actual && actual.classList.contains("on") && actual.getAttribute("src") === src) return;
  const entra = actual === a ? b : a, sale = entra === a ? b : a;
  entra.src = src;
  entra.classList.add("on");
  sale.classList.remove("on");
  auraPortadaCara = entra === a ? "a" : "b";
}
function mostrarTodoPortada(escena) {
  escena.classList.remove("escribe", "corre");
  escena.querySelector(".pt-escribe")?.remove();
  const replica = escena.querySelector(".pt-replica");
  if (replica?.classList.contains("espera")) replica.classList.replace("espera", "aparece");
}
function terminarSecuenciaPortada() {
  clearTimeout(replicaPortadaTimer);
  const escena = document.getElementById("pt-escena");
  if (escena?.classList.contains("escribe")) mostrarTodoPortada(escena);
}
function secuenciaPortada(escena, palabras) {
  clearTimeout(replicaPortadaTimer);
  if (!animacionesCompletas()) return mostrarTodoPortada(escena);
  escena.classList.add("escribe");
  const tu = escena.querySelector(".pt-linea.tu"), escribe = escena.querySelector(".pt-escribe");
  const pasos = [
    [palabras * 28 + 350, () => tu?.classList.add("aparece")],
    [400, () => escribe?.classList.add("activo")],
    [1400, () => mostrarTodoPortada(escena)]
  ];
  const siguiente = () => {
    const paso = pasos.shift();
    if (!paso) return;
    replicaPortadaTimer = setTimeout(() => {
      paso[1]();
      siguiente();
    }, paso[0]);
  };
  let esperas = 0;
  const empezar = () => {
    if (document.getElementById("intro-veil") && esperas++ < 40) {
      replicaPortadaTimer = setTimeout(empezar, 120);
      return;
    }
    escena.classList.add("corre");
    siguiente();
  };
  empezar();
}
function guionPortadaHtml(p, e) {
  const nombre = escapeHtml(p.nombre), corto = escapeHtml(primerNombrePortada(p.nombre)), saludo = palabrasPortada(e.escena);
  return {
    palabras: saludo.n,
    html: `<div class="pt-guion"><div class="pt-linea pt-pj"><span class="pt-quien">${nombre}</span><p aria-hidden="true">${saludo.html}</p><span class="sr-only">${escapeHtml(e.escena.replace(/\*/g, ""))}</span></div><div class="pt-linea tu"><p>${textoEscenaPortada(e.respuesta)}</p></div><div class="pt-turno"><div class="pt-escribe" aria-hidden="true"><span class="pt-puntos"><i></i><i></i><i></i></span>${corto} está escribiendo</div><div class="pt-linea pt-pj pt-replica espera"><span class="pt-quien">${nombre}</span><p>${textoEscenaPortada(e.replica)}</p></div></div></div>`
  };
}
function pintarRepartoPortada() {
  const fila = document.getElementById("auth-vitrina-fila");
  if (!fila || !vitrinaPortada) return;
  const html = vitrinaPortada.map((p, i) => `<button type="button" class="av-cara" data-i="${i}" style="--c:${colorPortada(p)}" aria-pressed="false" aria-label="${escapeHtml(p.nombre)}"><span class="av-foto">${fotoPortada(p)}</span><span class="av-nom" aria-hidden="true">${escapeHtml(primerNombrePortada(p.nombre))}</span></button>`).join("");
  if (html !== repartoPortadaFirma) {
    repartoPortadaFirma = html;
    fila.innerHTML = html;
  }
  fila.querySelectorAll(".av-cara").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.i) === escenaPortada)));
}
function pintarDescripcionPortada() {
  const desc = document.getElementById("pt-desc");
  if (desc) desc.textContent = vitrinaPortada?.[escenaPortada]?.descripcion_corta || "";
}
function pintarRetratoPortada(p) {
  const retrato = document.getElementById("pt-retrato");
  if (!retrato) return;
  document.getElementById("pt-arco").innerHTML = fotoPortada(p);
  document.getElementById("pt-nombre").textContent = p.nombre;
  pintarDescripcionPortada();
  const pendiente = personajeCompartidoPendiente(), invitadoFuera = !eligioPortada && pendiente && !vitrinaPortada.some((x) => x.id === pendiente);
  if (!invitadoFuera) document.getElementById("auth-start-btn").textContent = `Empezar con ${primerNombrePortada(p.nombre)}`;
  retrato.hidden = false;
}
function elegirEscenaPortada(i) {
  const escena = document.getElementById("pt-escena"), p = vitrinaPortada?.[i], e = p && ESCENAS_PORTADA[p.id];
  if (!escena || !e) return;
  escenaPortada = i;
  escenaPortadaId = p.id;
  const corto = escapeHtml(primerNombrePortada(p.nombre)), previo = escena.querySelector("#pt-respuesta")?.value || "", guion = guionPortadaHtml(p, e);
  authScreen.style.setProperty("--pt-luz", colorPortada(p));
  auraPortada(sanitizeImageUrl(p.avatar_url || ""));
  pintarRepartoPortada();
  pintarRetratoPortada(p);
  escena.setAttribute("aria-label", `Ejemplo de chat con ${p.nombre}`);
  const ideas = ideasPortada(p.id, e.respuesta).map((t) => `<button type="button" class="pt-idea" data-t="${escapeHtml(t)}">${textoEscenaPortada(t)}</button>`).join("");
  escena.innerHTML = `${guion.html}<form class="pt-responde" id="pt-responde" autocomplete="off"><textarea id="pt-respuesta" rows="1" maxlength="600" placeholder="Responde a ${corto}…" aria-label="Tu respuesta a ${corto}"></textarea><button type="submit" class="pt-enviar" aria-label="Enviar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></form>${ideas ? `<div class="pt-ideas">${ideas}</div>` : ""}`;
  escena.hidden = false;
  const caja = escena.querySelector("#pt-respuesta");
  if (previo) {
    caja.value = previo;
    ajustarCajaPortada(caja);
  }
  secuenciaPortada(escena, guion.palabras);
}
function pintarVitrinaPortada(elegido) {
  const caja = document.getElementById("auth-vitrina"), escena = document.getElementById("pt-escena"), retrato = document.getElementById("pt-retrato");
  if (!caja || !escena || !retrato || app.currentUser || !vitrinaPortada?.length) return;
  caja.hidden = false;
  const buscar = (id) => vitrinaPortada.findIndex((p) => p.id === id);
  let i = buscar(elegido);
  if (i < 0) i = buscar(personajeCompartidoPendiente());
  if (i < 0) i = buscar(ESCENA_PORTADA_INICIAL);
  i = Math.max(0, i);
  if (escena.childElementCount && vitrinaPortada[i].id === escenaPortadaId) {
    escenaPortada = i;
    escena.hidden = false;
    retrato.hidden = false;
    pintarRepartoPortada();
    pintarDescripcionPortada();
    return;
  }
  elegirEscenaPortada(i);
}
async function cargarVitrinaPortada() {
  const caja = document.getElementById("auth-vitrina"), escena = document.getElementById("pt-escena"), retrato = document.getElementById("pt-retrato");
  if (!caja || !escena || !retrato) return;
  if (app.currentUser) {
    caja.hidden = true;
    escena.hidden = true;
    retrato.hidden = true;
    escena.innerHTML = "";
    escenaPortada = -1;
    escenaPortadaId = "";
    return;
  }
  if (!vitrinaPortada) {
    vitrinaPortada = Object.entries(ESCENAS_PORTADA).map(([id, e]) => ({ id, nombre: e.nombre, avatar_url: e.foto, theme_color: e.color, descripcion_corta: "" }));
    pintarVitrinaPortada();
    vitrinaPortadaCargando ||= (async () => {
      if (typeof app.sbClient === "undefined" || !app.sbClient) return;
      try {
        const filas = await Promise.all(vitrinaPortada.map(async (p) => {
          const { data, error } = await app.sbClient.rpc("personaje_compartido", { p_id: p.id });
          if (error) throw error;
          return data?.nombre ? { ...p, ...data } : null;
        }));
        const actual = escenaPortadaId, nuevas = filas.filter(Boolean);
        if (!nuevas.length) return;
        vitrinaPortada = nuevas;
        pintarVitrinaPortada(actual);
      } catch {
      }
    })();
    return;
  }
  pintarVitrinaPortada(escenaPortadaId);
}
function guardarEleccionPortada(p) {
  try {
    localStorage.setItem(PERSONAJE_COMPARTIDO_KEY, JSON.stringify({ id: p.id, t: Date.now() }));
  } catch {
  }
}
async function abrirRegistroPortada(p) {
  await mostrarInvitacionCompartida(p);
  const etiqueta = document.querySelector("#auth-invitacion .auth-inv-etiqueta");
  if (etiqueta) etiqueta.textContent = "Vas a empezar con";
  abrirAcceso("register");
}
const escenaPortadaEl = document.getElementById("pt-escena");
const perfilEd = { foto: null, portada: null, posFoto: { x: 50, y: 50 }, posPortada: { x: 50, y: 50 }, vista: "foto", propias: {}, inicio: "", medidas: {}, arrastre: null };
const peEl = (id) => document.getElementById(id);
const pePos = (que) => que === "foto" ? "posFoto" : "posPortada";
function estadoPerfil() {
  return JSON.stringify([perfilEd.foto, perfilEd.portada, perfilEd.posFoto, perfilEd.posPortada, peEl("profile-username").value.trim(), peEl("profile-description").value.trim()]);
}
function nombrePerfilValido() {
  return /^[a-zA-Z0-9_]{3,20}$/.test(peEl("profile-username").value.trim());
}
function revisarPerfil() {
  peEl("pe-guardar").disabled = estadoPerfil() === perfilEd.inicio || !nombrePerfilValido();
}
function pintarPistaPerfil() {
  const pista = peEl("pe-pista"), nombre = peEl("profile-username"), desc = peEl("profile-description"), foco = document.activeElement, mal = !nombrePerfilValido();
  if (mal || foco === nombre) pista.textContent = /^\w*$/.test(nombre.value.trim()) ? "De 3 a 20 letras, números o _" : "Solo letras sin tilde, números y _";
  else pista.textContent = foco === desc ? `${desc.value.length} de ${desc.maxLength}` : "Arrastra la foto o la portada para acomodarla.";
  pista.classList.toggle("mal", mal);
  if (!perfilEd.foto) peEl("pe-foto").textContent = (nombre.value.trim() || "U").charAt(0).toUpperCase();
  if (!window.CSS?.supports?.("field-sizing", "content")) {
    desc.style.height = "auto";
    desc.style.height = `${desc.scrollHeight}px`;
  }
  revisarPerfil();
}
function medirImagenPerfil(que) {
  const url = perfilEd[que];
  perfilEd.medidas[que] = null;
  if (!url) {
    if (que === "portada") pintarLuz("pe-luz", null);
    return;
  }
  const img = new Image();
  img.onload = () => {
    if (perfilEd[que] !== url) return;
    perfilEd.medidas[que] = { w: img.naturalWidth, h: img.naturalHeight };
    if (que === "portada") pintarLuz("pe-luz", img);
  };
  img.src = url;
}
function pintarImagenPerfil(que) {
  const url = perfilEd[que];
  if (que === "foto") {
    peEl("pe-foto").innerHTML = url ? `<img src="${escapeHtml(url)}" alt="" draggable="false">` : "";
    if (!url) pintarPistaPerfil();
  } else peEl("pe-portada").style.backgroundImage = url ? `url("${url.replace(/"/g, "%22")}")` : "";
  medirImagenPerfil(que);
  encuadrarPerfil();
}
function encuadrarPerfil() {
  const img = peEl("pe-foto").querySelector("img");
  if (img) img.style.objectPosition = `${perfilEd.posFoto.x}% ${perfilEd.posFoto.y}%`;
  peEl("pe-portada").style.backgroundPosition = `${perfilEd.posPortada.x}% ${perfilEd.posPortada.y}%`;
  revisarPerfil();
}
function moverRayaPerfil() {
  const b = document.querySelector(`#pe-seg [data-pe="${perfilEd.vista}"]`), raya = peEl("pe-raya");
  raya.style.width = `${b.offsetWidth}px`;
  raya.style.transform = `translateX(${b.offsetLeft}px)`;
}
function pintarListaPerfil() {
  const foto = perfilEd.vista === "foto", propia = perfilEd.propias[perfilEd.vista], actual = perfilEd[perfilEd.vista];
  const rutas = rutasBiblioteca(foto ? "fotos" : "banners"), especiales = isOwner() ? rutasBiblioteca("owner", foto ? "foto-" : "banner-") : [];
  const opcion = (u, i) => `<button type="button" class="pe-op" style="--i:${Math.min(i, 15)}" data-url="${escapeHtml(u)}" aria-pressed="${u === actual}" aria-label="${u === propia ? "La que tienes ahora" : `${foto ? "Foto" : "Portada"} ${i + 1}`}"><img src="${escapeHtml(u)}" alt="" loading="lazy" decoding="async"></button>`;
  const todas = [...propia ? [propia] : [], ...rutas.filter((u) => u !== propia)], clase = `pe-grid${foto ? "" : " portadas"}`;
  const quitar = `<button type="button" class="pe-op nada" data-url="" aria-pressed="${!actual}">${foto ? "Sin foto" : "Sin portada"}</button>`;
  const botones = todas.map(opcion);
  botones.splice(propia ? 1 : 0, 0, quitar);
  const extra = especiales.filter((u) => u !== propia);
  peEl("pe-lista").innerHTML = `<div class="${clase}">${botones.join("")}</div>${extra.length ? `<h3>Solo para ti, Owner</h3><div class="${clase}">${extra.map(opcion).join("")}</div>` : ""}`;
  peEl("pe-lista").scrollTop = 0;
  document.querySelectorAll("#pe-seg [data-pe]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pe === perfilEd.vista)));
  moverRayaPerfil();
}
function verListaPerfil(que) {
  if (perfilEd.vista === que) return;
  perfilEd.vista = que;
  pintarListaPerfil();
}
function elegirImagenPerfil(url) {
  const que = perfilEd.vista, vivo = animacionesCompletas();
  if (perfilEd[que] === url) return;
  const portada = peEl("pe-portada");
  if (vivo && que === "portada") {
    const antes = document.createElement("div"), e = getComputedStyle(portada);
    antes.className = "pe-antes";
    antes.style.backgroundImage = e.backgroundImage;
    antes.style.backgroundPosition = e.backgroundPosition;
    portada.prepend(antes);
    antes.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: "ease-out", fill: "forwards" }).finished.catch(() => {
    }).then(() => antes.remove());
  }
  perfilEd[que] = url;
  perfilEd[pePos(que)] = { x: 50, y: 50 };
  document.querySelectorAll("#pe-lista .pe-op").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.url || null) === url)));
  pintarImagenPerfil(que);
  if (vivo && que === "foto") peEl("pe-foto").animate([{ transform: "scale(.88)" }, { transform: "scale(1.05)", offset: .6 }, { transform: "none" }], { duration: 380, easing: "ease-out" });
}
function abrirEditorPerfil() {
  Object.assign(perfilEd, { foto: sanitizeImageUrl(app.userAvatarUrl) || null, portada: sanitizeImageUrl(app.userBackgroundUrl) || null, posFoto: { ...app.userAvatarPos }, posPortada: { ...app.userBackgroundPos }, vista: "foto", arrastre: null });
  perfilEd.propias = { foto: perfilEd.foto, portada: perfilEd.portada };
  peEl("profile-username").value = app.userUsername || "";
  peEl("profile-description").value = app.userDescription || "";
  perfilEd.inicio = estadoPerfil();
  openModal("profile-modal");
  pintarImagenPerfil("portada");
  pintarImagenPerfil("foto");
  pintarListaPerfil();
  pintarPistaPerfil();
}
function moverImagenPerfil(que, desde, dx, dy) {
  const m = perfilEd.medidas[que];
  if (!m?.w || !m.h) return;
  const caja = que === "foto" ? peEl("pe-foto") : peEl("pe-portada"), ancho = caja.offsetWidth, alto = caja.offsetHeight, escala = Math.max(ancho / m.w, alto / m.h), sx = m.w * escala - ancho, sy = m.h * escala - alto;
  perfilEd[pePos(que)] = { x: sx > 1 ? posEntera(desde.x - dx / sx * 100) : desde.x, y: sy > 1 ? posEntera(desde.y - dy / sy * 100) : desde.y };
  encuadrarPerfil();
}
function soltarImagenPerfil() {
  perfilEd.arrastre = null;
  peEl("pe-portada").classList.remove("mueve-foto", "mueve-portada");
}
function posEntera(v) {
  return Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
}
const formProfile = document.getElementById("form-profile");
function nombreRolValido(nombre) {
  return /^[a-zA-Z0-9_]{3,30}$/.test(nombre);
}
function hayCambiosRol() {
  return document.getElementById("role-name").value.trim() !== (app.userRoleName || "") || document.getElementById("gemini-api-key").value.trim() !== (getGeminiKey() || "");
}
export function pintarBotonRol() {
  const btn = document.getElementById("btn-save-role"), cambios = hayCambiosRol() || !app.userRoleName;
  if (btn.disabled) return;
  btn.textContent = cambios ? "Guardar" : "Listo";
  btn.classList.toggle("cambios", cambios);
}
function actualizarPreviewRol() {
  const input = document.getElementById("role-name"), caja = document.getElementById("ar-nom"), nota = document.getElementById("role-hint");
  const val = input.value.trim(), mal = !!val && !nombreRolValido(val);
  caja.dataset.v = input.value || input.placeholder;
  caja.classList.toggle("mal", mal);
  nota.classList.toggle("mal", mal);
  nota.textContent = mal ? "Usa de 3 a 30 letras, números o guion bajo (_), sin espacios ni tildes." : val ? "Así te llaman tus personajes. Toca tu nombre para cambiarlo." : "Escribe cómo quieres que te llamen tus personajes.";
  pintarBotonRol();
}
function personajeParaSaludar() {
  const actual = app.currentCharacter?.esGrupo ? miembrosGrupo()[0]?.pj : app.currentCharacter;
  if (actual) return actual;
  const recientes = [...document.querySelectorAll(".mp-historia[data-personaje]")].map((b) => historiasMenu.personajes.get(b.dataset.personaje));
  return [...recientes, ...CACHE.personajes || []].find((p) => sanitizeImageUrl(p?.avatar_url)) || { nombre: "Tu personaje", avatar_url: "biblioteca/fotos/gothic-bat-girl.webp" };
}
export function prepararModalRol() {
  const pj = personajeParaSaludar(), nombre = pj.nombre || "Tu personaje", foto = sanitizeImageUrl(pj.avatar_url);
  document.getElementById("ar-quien").textContent = nombre;
  const caja = document.getElementById("ar-foto");
  caja.innerHTML = foto ? `<img src="${escapeHtml(foto)}" alt="">` : escapeHtml(nombre.charAt(0).toUpperCase());
  const img = caja.querySelector("img");
  if (img) img.addEventListener("load", () => pintarLuz("ar-luz", img), { once: true });
  else pintarLuz("ar-luz");
  document.getElementById("role-name").value = app.userRoleName || "";
  document.getElementById("gemini-api-key").type = "password";
  updateApiKeyUI();
  actualizarPreviewRol();
  pintarMotorCR();
  cargarLotesCR().catch(() => {
  });
}
const hamburgerBtn = document.getElementById("btn-hamburger"), sidebar = document.getElementById("chat-sidebar");
const scrollBtn = document.getElementById("scroll-to-bottom-btn");
const messagesContainer = document.getElementById("chat-messages");
let scrollRaf = null, scrollBtnVisible = false, nuevosMientrasArriba = 0;
function distanciaAlFinal() {
  return messagesContainer.scrollHeight - messagesContainer.clientHeight - messagesContainer.scrollTop;
}
function pintarBotonFinal() {
  if (!scrollBtn) return;
  scrollBtn.classList.toggle("visible", scrollBtnVisible);
  scrollBtn.classList.toggle("has-new", scrollBtnVisible && nuevosMientrasArriba > 0);
  const badge = document.getElementById("scroll-nuevo");
  if (badge) badge.textContent = scrollBtnVisible && nuevosMientrasArriba > 0 ? nuevosMientrasArriba > 9 ? "9+" : String(nuevosMientrasArriba) : "";
  scrollBtn.setAttribute("aria-hidden", String(!scrollBtnVisible));
  scrollBtn.tabIndex = scrollBtnVisible ? 0 : -1;
}
function toggleScrollButton() {
  if (!messagesContainer || !scrollBtn || scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = null;
    const d = distanciaAlFinal(), umbral = Math.max(220, messagesContainer.clientHeight * 0.5);
    if (!scrollBtnVisible && d > umbral) scrollBtnVisible = true;
    else if (scrollBtnVisible && d < 60) {
      scrollBtnVisible = false;
      nuevosMientrasArriba = 0;
    }
    pintarBotonFinal();
  });
}
export { settingsBtn, ESCENAS_PORTADA };
export function iniciar() {
prepararVerClave();
document.getElementById("btn-olvide-clave")?.addEventListener("click", () => {
  const email = document.getElementById("login-email").value.trim();
  mostrarFormularioAuth("recover");
  if (email) document.getElementById("recover-email").value = email;
  requestAnimationFrame(() => document.getElementById("recover-email")?.focus());
});
document.getElementById("btn-volver-login")?.addEventListener("click", () => mostrarFormularioAuth("login"));
document.getElementById("btn-confirmar-reenviar")?.addEventListener("click", reenviarConfirmacion);
document.getElementById("btn-confirmar-entrar")?.addEventListener("click", () => {
  mostrarFormularioAuth("login");
  const email = document.getElementById("login-email");
  if (email && correoPorConfirmar) email.value = correoPorConfirmar;
  requestAnimationFrame(() => document.getElementById(correoPorConfirmar ? "login-password" : "login-email")?.focus());
});
document.getElementById("btn-confirmar-otro")?.addEventListener("click", () => {
  mostrarFormularioAuth("register");
  requestAnimationFrame(() => document.getElementById("register-email")?.focus());
});
document.getElementById("recover-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("recover-email").value.trim();
  const msgEl = document.getElementById("recover-message");
  const btn = e.target.querySelector('button[type="submit"]');
  if (!email || !app.sbClient) return;
  btn.disabled = true;
  btn.textContent = "Enviando…";
  msgEl.className = "form-message";
  msgEl.textContent = "";
  try {
    const { error } = await app.sbClient.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}${location.pathname}` });
    if (error) throw error;
    msgEl.className = "form-message success";
    msgEl.textContent = "Listo. Si hay una cuenta con ese correo, te llegará un enlace en unos minutos. Revisa también la carpeta de spam.";
    btn.textContent = "Enviar de nuevo";
    setTimeout(() => {
      btn.disabled = false;
    }, 30e3);
  } catch (err) {
    console.warn("Recuperar contraseña:", err);
    playErrorSound();
    msgEl.className = "form-message error";
    msgEl.textContent = traducirErrorClave(err);
    btn.disabled = false;
    btn.textContent = "Enviar enlace";
  }
});
document.getElementById("nueva-clave-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const clave = document.getElementById("nueva-clave").value;
  const confirmar = document.getElementById("nueva-clave-confirmar").value;
  const msgEl = document.getElementById("nueva-clave-message");
  const btn = document.getElementById("nueva-clave-guardar");
  msgEl.className = "form-message";
  msgEl.textContent = "";
  if (clave !== confirmar) {
    playErrorSound();
    shakeElement(document.getElementById("nueva-clave-confirmar"));
    msgEl.className = "form-message error";
    msgEl.textContent = "Las contraseñas no coinciden";
    return;
  }
  if (!claveCumpleRequisitos(clave)) {
    playErrorSound();
    shakeElement(document.getElementById("nueva-clave"));
    msgEl.className = "form-message error";
    msgEl.textContent = MENSAJE_CLAVE_REQUISITOS;
    return;
  }
  btn.disabled = true;
  btn.textContent = "Guardando…";
  try {
    const { error } = await app.sbClient.auth.updateUser({ password: clave });
    if (error) throw error;
    SAIR_RECUPERACION.activa = false;
    closeModal("nueva-clave-modal");
    showToast("✅ Contraseña actualizada", "success");
  } catch (err) {
    console.warn("Nueva contraseña:", err);
    playErrorSound();
    msgEl.className = "form-message error";
    msgEl.textContent = traducirErrorClave(err);
  } finally {
    btn.disabled = false;
    btn.textContent = "Guardar contraseña";
  }
});
document.getElementById("auth-entrar-btn")?.addEventListener("click", () => abrirAcceso("login"));
document.getElementById("auth-volver-btn")?.addEventListener("click", () => {
  authScreen.classList.add("guest-welcome");
});
document.getElementById("auth-vitrina-fila")?.addEventListener("click", (e) => {
  const b = e.target.closest(".av-cara"), i = b ? Number(b.dataset.i) : -1;
  if (i < 0 || i === escenaPortada) return;
  eligioPortada = true;
  elegirEscenaPortada(i);
});
document.getElementById("auth-start-btn")?.addEventListener("click", async () => {
  const p = vitrinaPortada?.[escenaPortada];
  if (!p) return abrirAcceso("register");
  const pendiente = personajeCompartidoPendiente();
  if (!eligioPortada && pendiente && !vitrinaPortada.some((x) => x.id === pendiente)) {
    await mostrarInvitacionCompartida();
    return abrirAcceso("register");
  }
  guardarEleccionPortada(p);
  await abrirRegistroPortada(p);
});
escenaPortadaEl?.addEventListener("input", (e) => {
  if (e.target.id === "pt-respuesta") ajustarCajaPortada(e.target);
});
escenaPortadaEl?.addEventListener("keydown", (e) => {
  if (e.target.id !== "pt-respuesta" || e.key !== "Enter" || e.shiftKey || e.isComposing || tecladoTactil.matches) return;
  e.preventDefault();
  e.target.form.requestSubmit();
});
escenaPortadaEl?.addEventListener("focusin", (e) => {
  if (e.target.id === "pt-respuesta") terminarSecuenciaPortada();
});
escenaPortadaEl?.addEventListener("click", (e) => {
  const idea = e.target.closest(".pt-idea"), caja = escenaPortadaEl.querySelector("#pt-respuesta");
  if (!idea || !caja) return;
  terminarSecuenciaPortada();
  caja.value = idea.dataset.t;
  ajustarCajaPortada(caja);
  caja.focus();
  caja.setSelectionRange(caja.value.length, caja.value.length);
});
escenaPortadaEl?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const p = vitrinaPortada?.[escenaPortada], caja = escenaPortadaEl.querySelector("#pt-respuesta"), guion = escenaPortadaEl.querySelector(".pt-guion"), texto = (caja?.value || "").trim().slice(0, 600);
  if (!p || !guion || !texto) return;
  terminarSecuenciaPortada();
  guion.querySelectorAll(".tuya, .pt-espera").forEach((n) => n.remove());
  guion.insertAdjacentHTML("beforeend", `<div class="pt-linea tu tuya aparece"><p>${textoEscenaPortada(texto)}</p></div><p class="pt-espera">${escapeHtml(primerNombrePortada(p.nombre))} te responderá cuando entres.</p>`);
  try {
    localStorage.setItem(RESPUESTA_PORTADA_KEY, JSON.stringify({ id: p.id, texto, t: Date.now() }));
  } catch {
  }
  eligioPortada = true;
  guardarEleccionPortada(p);
  caja.value = "";
  ajustarCajaPortada(caja);
  await abrirRegistroPortada(p);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && authScreen.classList.contains("visible") && !authScreen.classList.contains("guest-welcome") && !document.querySelector(".modal-overlay.visible")) document.getElementById("auth-volver-btn")?.click();
});
authScreen.addEventListener("click", (e) => {
  if (e.target === authScreen && !authScreen.classList.contains("guest-welcome") && window.matchMedia("(max-width: 959px)").matches) document.getElementById("auth-volver-btn")?.click();
});
document.querySelectorAll(".auth-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    if (typeof mostrarFormularioAuth === "function") return mostrarFormularioAuth(tab.dataset.tab);
    document.querySelectorAll(".auth-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    document.querySelectorAll(".auth-form").forEach((f) => f.classList.remove("active"));
    document.getElementById(`${tab.dataset.tab}-form`).classList.add("active");
    document.querySelectorAll(".form-message").forEach((m) => {
      m.className = "form-message";
      m.textContent = "";
    });
  });
});
document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("login-email").value, password = document.getElementById("login-password").value, msgEl = document.getElementById("login-message"), btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true;
  btn.textContent = "Entrando…";
  msgEl.className = "form-message";
  try {
    const { data, error } = await app.sbClient.auth.signInWithPassword({ email, password });
    if (error) {
      playErrorSound();
      shakeElement(document.getElementById("login-email"));
      shakeElement(document.getElementById("login-password"));
      msgEl.className = "form-message error";
      msgEl.textContent = traducirErrorClave(error);
      btn.disabled = false;
      btn.textContent = "Entrar";
      if (error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message || "")) return mostrarConfirmarCorreo(email, false);
    } else {
      app.currentUser = data.user;
      const perfilPromise = cargarPerfilYRol();
      const rolePromise = cargarNombreRol();
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout cargando perfil")), 3e3));
      try {
        await Promise.race([Promise.all([perfilPromise, rolePromise]), timeoutPromise]);
      } catch (perfilErr) {
        console.warn("⚠️ Error cargando perfil:", perfilErr);
        app.userRole = "user";
        app.userUsername = email.split("@")[0];
      }
      msgEl.className = "form-message success";
      msgEl.textContent = `¡Bienvenido, ${app.userUsername || "usuario"}!`;
      document.querySelectorAll(".modal-overlay.visible").forEach((m) => m.classList.remove("visible"));
      document.getElementById("chat-view").classList.remove("visible");
      limpiarCacheUsuario();
      setTimeout(showDashboard, 800);
    }
  } catch (err) {
    console.error("Error login:", err);
    playErrorSound();
    shakeElement(document.getElementById("login-email"));
    shakeElement(document.getElementById("login-password"));
    msgEl.className = "form-message error";
    msgEl.textContent = "Error de conexión. Intenta de nuevo.";
    btn.disabled = false;
    btn.textContent = "Entrar";
  }
});
document.getElementById("register-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("register-email").value, password = document.getElementById("register-password").value, confirm = document.getElementById("register-confirm").value, msgEl = document.getElementById("register-message"), btn = e.target.querySelector("button[type=submit]");
  if (password !== confirm) {
    playErrorSound();
    shakeElement(document.getElementById("register-password"));
    shakeElement(document.getElementById("register-confirm"));
    msgEl.className = "form-message error";
    msgEl.textContent = "Las contraseñas no coinciden";
    return;
  }
  if (!claveCumpleRequisitos(password)) {
    playErrorSound();
    shakeElement(document.getElementById("register-password"));
    msgEl.className = "form-message error";
    msgEl.textContent = MENSAJE_CLAVE_REQUISITOS;
    return;
  }
  const edad13 = document.getElementById("register-edad13"), edad18 = document.getElementById("register-edad18");
  if (!edad13?.checked) {
    playErrorSound();
    if (edad13) shakeElement(edad13.closest("label") || edad13);
    msgEl.className = "form-message error";
    msgEl.textContent = "Necesitas tener al menos 13 años para usar SAIR";
    return;
  }
  btn.disabled = true;
  btn.textContent = "Creando...";
  msgEl.className = "form-message";
  try {
    const { error } = await app.sbClient.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}${location.pathname}${personajeCompartidoPendiente() ? "?personaje=" + personajeCompartidoPendiente() : ""}`, data: { mayor_13: true, mayor_18: !!edad18?.checked } } });
    if (error) {
      playErrorSound();
      shakeElement(document.getElementById("register-email"));
      shakeElement(document.getElementById("register-password"));
      msgEl.className = "form-message error";
      msgEl.textContent = traducirErrorClave(error);
      btn.disabled = false;
      btn.textContent = "Crear cuenta";
    } else {
      btn.disabled = false;
      btn.textContent = "Crear cuenta";
      document.getElementById("register-password").value = "";
      document.getElementById("register-confirm").value = "";
      mostrarConfirmarCorreo(email.trim(), true);
    }
  } catch (err) {
    playErrorSound();
    shakeElement(document.getElementById("register-email"));
    shakeElement(document.getElementById("register-password"));
    msgEl.className = "form-message error";
    msgEl.textContent = "Error de conexión";
    btn.disabled = false;
    btn.textContent = "Crear cuenta";
  }
});
document.getElementById("logout-btn").addEventListener("click", () => {
  closeModal("settings-modal");
  document.getElementById("logout-modal").classList.add("visible");
});
document.getElementById("cancel-logout").addEventListener("click", () => {
  document.getElementById("logout-modal").classList.remove("visible");
});
document.getElementById("confirm-logout").addEventListener("click", async () => {
  const btn = document.getElementById("confirm-logout");
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Cerrando...";
  try {
    await app.sbClient.auth.signOut();
    app.currentUser = null;
    app.userRole = null;
    app.userUsername = null;
    app.userAvatarUrl = null;
    app.userRoleName = null;
    limpiarCacheUsuario();
    document.querySelectorAll(".modal-overlay.visible").forEach((m) => m.classList.remove("visible"));
    document.getElementById("chat-view").classList.remove("visible");
    document.getElementById("dashboard").classList.remove("visible");
    document.getElementById("auth-screen").classList.remove("visible");
    settingsBtn.classList.add("hidden");
    await new Promise((r) => setTimeout(r, 100));
    showAuth();
    showToast("👋 Sesión cerrada correctamente", "success");
    document.querySelectorAll(".auth-form").forEach((f) => f.classList.remove("active"));
    document.querySelector('[data-tab="login"]').classList.add("active");
    document.getElementById("login-form").classList.add("active");
    document.querySelectorAll(".form-message").forEach((m) => {
      m.className = "form-message";
      m.textContent = "";
    });
    document.getElementById("login-email").value = "";
    document.getElementById("login-password").value = "";
  } catch (err) {
    showToast("❌ Error al cerrar sesión", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
});
document.getElementById("logout-modal").addEventListener("click", (e) => {
  if (e.target === document.getElementById("logout-modal")) document.getElementById("logout-modal").classList.remove("visible");
});
peEl("user-badge").addEventListener("click", abrirEditorPerfil);
peEl("pe-seg").addEventListener("click", (e) => {
  const b = e.target.closest("[data-pe]");
  if (b) verListaPerfil(b.dataset.pe);
});
peEl("pe-lista").addEventListener("click", (e) => {
  const b = e.target.closest(".pe-op");
  if (b) elegirImagenPerfil(b.dataset.url || null);
});
peEl("pe-portada").addEventListener("pointerdown", (e) => {
  if (e.button || perfilEd.arrastre) return;
  const que = e.target.closest("#pe-foto") ? "foto" : "portada";
  verListaPerfil(que);
  if (!perfilEd[que]) return;
  perfilEd.arrastre = { id: e.pointerId, que, x: e.clientX, y: e.clientY, desde: { ...perfilEd[pePos(que)] } };
  peEl("pe-portada").setPointerCapture?.(e.pointerId);
  peEl("pe-portada").classList.add(`mueve-${que}`);
});
peEl("pe-portada").addEventListener("pointermove", (e) => {
  const a = perfilEd.arrastre;
  if (a && e.pointerId === a.id) moverImagenPerfil(a.que, a.desde, e.clientX - a.x, e.clientY - a.y);
});
["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) => peEl("pe-portada").addEventListener(ev, (e) => {
  if (perfilEd.arrastre?.id === e.pointerId) soltarImagenPerfil();
}));
peEl("pe-portada").addEventListener("keydown", (e) => {
  const paso = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
  if (!paso) return;
  e.preventDefault();
  const que = e.target.id === "pe-foto" ? "foto" : "portada";
  verListaPerfil(que);
  moverImagenPerfil(que, perfilEd[pePos(que)], ...paso);
});
["profile-username", "profile-description"].forEach((id) => ["input", "focus", "blur"].forEach((ev) => peEl(id).addEventListener(ev, () => ev === "blur" ? setTimeout(pintarPistaPerfil) : pintarPistaPerfil())));
window.addEventListener("resize", () => {
  if (peEl("profile-modal").classList.contains("visible")) moverRayaPerfil();
});
formProfile.addEventListener("submit", async (e) => {
  e.preventDefault();
  const nombre = peEl("profile-username"), btn = peEl("pe-guardar");
  if (btn.disabled) return;
  const username = nombre.value.trim(), descripcion = peEl("profile-description").value.trim().slice(0, 280), { foto, portada, posFoto, posPortada } = perfilEd;
  btn.disabled = true;
  btn.textContent = "Guardando…";
  let repetido = false;
  try {
    const { error } = await app.sbClient.from("perfiles").update({ username, descripcion: descripcion || null, avatar_url: foto, fondo_url: portada, avatar_pos_x: posEntera(posFoto.x), avatar_pos_y: posEntera(posFoto.y), fondo_pos_x: posEntera(posPortada.x), fondo_pos_y: posEntera(posPortada.y) }).eq("user_id", app.currentUser.id);
    if (error) {
      repetido = error.code === "23505" || /duplicate|unique/i.test(error.message || "");
      throw new Error(repetido ? "Ese nombre ya lo tiene alguien. Prueba con otro." : mensajeErrorImagen(error.message));
    }
    app.userUsername = username;
    app.userDescription = descripcion;
    app.userAvatarUrl = foto;
    app.userBackgroundUrl = portada;
    app.userAvatarPos = { ...posFoto };
    app.userBackgroundPos = { ...posPortada };
    guardarInfoUsuarioLocal();
    actualizarUIPerfil();
    closeModal("profile-modal");
    if (animacionesCompletas()) peEl("user-badge").animate([{ transform: "none" }, { transform: "scale(1.16)" }, { transform: "none" }], { duration: 420, easing: "ease-out" });
    showToast("✅ Perfil actualizado");
  } catch (err) {
    playErrorSound();
    showToast(`❌ ${err.message}`, "error");
    if (repetido) shakeElement(nombre);
  } finally {
    btn.textContent = "Guardar cambios";
    revisarPerfil();
  }
});
document.getElementById("settings-btn").addEventListener("click", () => {
  actualizarUIPerfil();
});
document.getElementById("form-role").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("role-name"), campoClave = document.getElementById("gemini-api-key"), btn = document.getElementById("btn-save-role");
  const nombre = input.value.trim(), clave = campoClave.value.trim(), cambios = hayCambiosRol();
  if (!nombreRolValido(nombre)) {
    actualizarPreviewRol();
    shakeElement(document.getElementById("ar-nom"));
    showToast(nombre ? "Tu nombre de rol no es válido" : "Escribe tu nombre de rol", "error");
    input.focus();
    return;
  }
  if (clave && clave !== getGeminiKey() && (!usaCR() || isGeminiApiKey(clave))) {
    try {
      saveGeminiKey(clave);
    } catch (err) {
      showToast(`❌ ${err.message}`, "error");
      shakeElement(campoClave);
      campoClave.focus();
      return;
    }
  }
  btn.disabled = true;
  btn.textContent = "Guardando…";
  try {
    if (nombre !== app.userRoleName) await guardarNombreRol(nombre);
    updateApiKeyUI();
    actualizarIndicadoresChat();
    if (iaDisponible()) {
      if (cambios) showToast("✅ Ajustes de Rol guardados");
    } else showToast("Falta tu API Key de Gemini para que respondan tus personajes", "info");
    closeModal("role-modal");
  } catch (err) {
    playErrorSound();
    showToast(`❌ ${err.message}`, "error");
  } finally {
    btn.disabled = false;
    pintarBotonRol();
  }
});
document.getElementById("role-name")?.addEventListener("input", actualizarPreviewRol);
document.getElementById("gemini-api-key")?.addEventListener("input", pintarBotonRol);
document.getElementById("chat-role-btn").addEventListener("click", () => {
  prepararModalRol();
  openModal("role-modal");
});
hamburgerBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  if (sidebar.classList.toggle("open")) animarLateral(1200);
});
document.addEventListener("click", (e) => {
  if (window.innerWidth <= 768 && sidebar.classList.contains("open")) {
    if (e.target.isConnected && !e.target.closest("#chat-sidebar, #btn-hamburger, #sair-dialogo")) sidebar.classList.remove("open");
  }
});
document.getElementById("chat-list").addEventListener("click", (e) => {
  if (window.innerWidth <= 768 && e.target.closest(".lat-abrir")) setTimeout(() => sidebar.classList.remove("open"), 300);
});
if (messagesContainer) {
  messagesContainer.addEventListener("scroll", toggleScrollButton, { passive: true });
  let ultimoMensaje = null, revisionPendiente = false;
  const revisarMensajes = () => {
    revisionPendiente = false;
    const burbujas = messagesContainer.querySelectorAll(":scope > .message-bubble");
    const last = burbujas[burbujas.length - 1];
    const id = last ? last.dataset.mensajeId || "tmp" : null;
    if (scrollBtnVisible && id && ultimoMensaje && id !== ultimoMensaje && ultimoMensaje !== "tmp") nuevosMientrasArriba++;
    ultimoMensaje = id;
    toggleScrollButton();
  };
  const observer = new MutationObserver(() => {
    if (revisionPendiente) return;
    revisionPendiente = true;
    requestAnimationFrame(revisarMensajes);
  });
  observer.observe(messagesContainer, { childList: true, subtree: true });
  setTimeout(toggleScrollButton, 100);
}
if (scrollBtn) {
  scrollBtn.addEventListener("click", () => {
    const d = distanciaAlFinal(), pantalla = messagesContainer.clientHeight;
    if (d > pantalla * 3) messagesContainer.scrollTop = messagesContainer.scrollHeight - messagesContainer.clientHeight - pantalla;
    messagesContainer.scrollTo({ top: messagesContainer.scrollHeight, behavior: "smooth" });
    nuevosMientrasArriba = 0;
    scrollBtnVisible = false;
    pintarBotonFinal();
  });
}
console.log("✅ SAIR cargado correctamente");
}
