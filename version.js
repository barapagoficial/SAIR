self.SAIR_VERSION = {
  numero: "6.6.2"
};
self.SAIR_VERSION.texto = self.SAIR_VERSION.numero;
self.SAIR_VERSION.cache = "sair-v" + self.SAIR_VERSION.numero;
if (typeof document !== "undefined") {
  const pintarVersion = () => document.querySelectorAll("[data-sair-version]").forEach((el) => {
    el.textContent = self.SAIR_VERSION.texto || "";
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pintarVersion);
  else pintarVersion();
}
