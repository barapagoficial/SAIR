import { chatInput, tecladoTactil } from "./comunidad.js";
import { app } from "./estado.js";
import { renderTextoUsuario } from "./nucleo.js";
const SUGERENCIAS_INICIO = {
  "05733c7d-e34a-44b6-a3f3-85267c8aaf57": ["*Me siento y tomo la taza.* No quiero la recompensa. Quiero oír tu versión.", "¿Cuatro cazarrecompensas? Conozco una salida por la cocina. Ven conmigo.", "*Me quedo de pie, sin tocar el té.* ¿Y por qué tendría que creerte?"],
  "a1694733-687b-4ad4-937b-1f016d9ec161": ["*Cierro las cortinas.* Dos horas. Ni un minuto más.", "Estás sangrando. Siéntate, voy por el botiquín.", "*No me muevo.* Primero dime qué robaste."],
  "3acf0160-ca3d-4010-a65c-7a9d34505bf9": ["*Me quito el abrigo empapado.* Adivínalo. A ver qué tan buena eres.", "¿Probablemente? *Miro la puerta cerrada.* ¿Y si prefiero irme?", "Solo buscaba refugio de la tormenta. ¿De verdad vives aquí sin nadie más?"],
  "c11a5ce7-ba84-4e19-add1-36614f33f939": ["*Abro la puerta del todo.* Pasa, rápido. La clave está pegada en el router.", "¿Cinco sabores? Trato hecho, pero yo elijo primero.", "*Me río.* ¿Te da miedo jugarlo sola? Está bien, yo juego contigo."],
  "34034681-410e-456e-8c97-63fd88a4ebfa": ["*Miro a mi alrededor sin entender nada.* Hace un segundo estaba en mi casa. ¿Dónde estoy?", "¿Cómo que probablemente? ¡Devuélveme ahora mismo!", "*Señalo la estantería.* Perdón... ¿ese gato acaba de hablar?"]
};
export function pintarSugerencias() {
  const lista = SUGERENCIAS_INICIO[app.currentCharacter?.id], texto = chatInput.value.trim(), visibles = app.historialCompleto.filter((m) => m.rol === "user" || m.rol === "assistant");
  let caja = document.getElementById("sugerencias");
  if (!lista || app.currentGrupo || !app.currentChatId || app.isStreaming || app.historialTieneMas || visibles.length !== 1 || visibles[0].rol !== "assistant" || texto && !lista.includes(texto)) {
    caja?.remove();
    return;
  }
  if (!caja) {
    caja = document.createElement("div");
    caja.id = "sugerencias";
    caja.className = "sug";
    caja.innerHTML = `<p>¿Qué le respondes? Toca una idea o escribe la tuya.</p>${lista.map((t, i) => `<button type="button" data-i="${i}">${renderTextoUsuario(t)}</button>`).join("")}`;
    caja.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      chatInput.value = lista[b.dataset.i];
      chatInput.dispatchEvent(new Event("input", { bubbles: true }));
      if (!tecladoTactil.matches) chatInput.focus();
    });
    document.getElementById("chat-messages").appendChild(caja);
  }
  caja.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(lista[b.dataset.i] === texto)));
}
export { SUGERENCIAS_INICIO };
