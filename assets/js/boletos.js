/* Boletos digitales de Mirai. Este archivo es igual en todas las invitaciones: no se edita.
   Se activa en contenido.json con "boletos": { "evento": "CLAVE", ... }
   y muestra el pase de quien abre su link con ?id=CODIGO. Sin código, la sección no aparece. */
(function () {
  const SERVIDOR = "https://script.google.com/macros/s/AKfycbydB_2AP8LFP2WOPjZm6z4ZBYzhlUpaQCgSfEtG9vpyCflAr4Ga4I1ezHlDRzynGQaN/exec";
  const seccion = document.querySelector("[data-boleto]");
  const codigo = new URLSearchParams(location.search).get("id");
  if (!seccion || !codigo) return;

  const nombre = seccion.querySelector("[data-boleto-nombre]");
  const lugares = seccion.querySelector("[data-boleto-lugares]");
  const evento = seccion.dataset.boleto;
  const memoria = "boleto:" + evento + ":" + codigo;
  const cuantos = (n, uno, varios) => n + " " + (n === 1 ? uno : varios);

  // data-estado="listo" deja que el diseño oculte "Reservado para" mientras carga o si falla
  function mostrar(titulo, detalle, estado) {
    seccion.dataset.estado = estado || "";
    nombre.textContent = titulo;
    lugares.textContent = detalle;
    seccion.hidden = false;
  }
  function mostrarBoleto(b) {
    const ninos = b.ninos ? cuantos(b.ninos, "niño", "niños") : "";
    const adultos = b.adultos ? cuantos(b.adultos, ninos ? "adulto" : "boleto", ninos ? "adultos" : "boletos") : "";
    mostrar(b.nombre, [adultos, ninos].filter(Boolean).join(" y "), "listo");
  }

  let guardado = null;
  try {
    guardado = JSON.parse(localStorage.getItem(memoria));
  } catch {}
  if (guardado) mostrarBoleto(guardado);
  else mostrar("Cargando el pase…", "");

  async function consultar(esperas) {
    try {
      const r = await fetch(SERVIDOR + "?e=" + encodeURIComponent(evento) + "&id=" + encodeURIComponent(codigo));
      const boleto = await r.json();
      if (boleto.ok) {
        mostrarBoleto(boleto);
        try {
          localStorage.setItem(memoria, JSON.stringify(boleto));
        } catch {}
        return;
      }
      if (boleto.tipo === "invalido") {
        try {
          localStorage.removeItem(memoria);
        } catch {}
        return mostrar(boleto.error, "Los anfitriones pueden enviar uno nuevo.");
      }
    } catch {}
    if (esperas.length) setTimeout(() => consultar(esperas.slice(1)), esperas[0]);
    else if (!guardado) mostrar("No pudimos cargar el pase", "Intentar de nuevo en un momento.");
  }
  consultar([2000, 5000, 10000]);
})();
