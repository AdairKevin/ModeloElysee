/* Boletos digitales de Mirai. Este archivo es igual en todas las invitaciones: no se edita.
   Se activa en contenido.json con "boletos": { "evento": "CLAVE", ... }
   y muestra el pase de quien abre su link con ?id=CODIGO. Sin código, la sección no aparece.
   Si el evento tiene Panel de invitados, dentro del pase sale el formulario para confirmar y se oculta la
   confirmación por WhatsApp del modelo, que debe llevar el atributo data-confirma-whatsapp.
   Para preguntar por alergias, la sección lleva data-nota="Alergias o un mensaje (opcional)". */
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
    if (b.panel) mostrarConfirmacion(b);
  }

  /* ---------- Confirmación (solo eventos con Panel de invitados) ---------- */

  let caja = null; // se crea una vez, dentro del pase
  let ocupada = false; // mientras contesta o guarda, una consulta que llega tarde no le borra lo escrito

  function crear(etiqueta, clase, texto) {
    const nodo = document.createElement(etiqueta);
    if (clase) nodo.className = clase;
    if (texto) nodo.textContent = texto;
    return nodo;
  }
  function boton(texto, clase, accion) {
    const b = crear("button", "bm-boton " + clase);
    b.type = "button";
    b.append(crear("span", "", texto));
    b.onclick = accion;
    return b;
  }
  const fecha = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("es-MX", { day: "numeric", month: "long" });

  function mostrarConfirmacion(b) {
    if (ocupada) return;
    if (!caja) {
      document.querySelectorAll("[data-confirma-whatsapp]").forEach((n) => (n.style.display = "none"));
      document.head.append(crear("style", "", ESTILO));
      caja = crear("div", "bm");
      caja.style.fontFamily = getComputedStyle(lugares).fontFamily; // la misma letra del pase
      seccion.append(caja);
      // Texto blanco o negro sobre el botón, según el color de letra del modelo
      const [r, g, a] = getComputedStyle(seccion).color.match(/[\d.]+/g).map(Number);
      caja.style.setProperty("--bm-contraste", r * 0.299 + g * 0.587 + a * 0.114 > 150 ? "#141414" : "#fff");
    }
    const { respuesta, abierto, limite } = b.panel;
    const solo = b.adultos + b.ninos === 1;
    if (!abierto && !respuesta) return caja.replaceChildren(crear("p", "bm-titulo", "La fecha para confirmar ya pasó"), crear("p", "", "Escríbeles a los anfitriones."));
    if (!respuesta) return preguntar(b);

    const van = [respuesta.adultos && cuantos(respuesta.adultos, "adulto", "adultos"), respuesta.ninos && cuantos(respuesta.ninos, "niño", "niños")].filter(Boolean).join(" y ");
    caja.replaceChildren(
      crear("p", "bm-titulo", respuesta.va === "si" ? solo ? "¡Listo! Te esperamos" : "¡Listo! Los esperamos" : "Gracias por avisar"),
      crear("p", "", respuesta.va === "si" ? "Confirmaste: " + van + "." : solo ? "Avisaste que no podrás ir." : "Avisaste que no podrán ir.")
    );
    const mesas = b.panel.mesas || [];
    if (mesas.length) caja.append(crear("p", "bm-mesa", mesas.length === 1 ? "Tu mesa: " + mesas[0].nombre : "Tus mesas: " + mesas.map((m) => m.nombre + "\u00a0(" + m.personas + ")").join(" y ")));
    if (abierto) caja.append(boton("Cambiar respuesta", "", () => preguntar(b)), crear("p", "bm-chico", limite ? "Puedes cambiarla hasta el " + fecha(limite) + "." : ""));
  }

  function preguntar(b) {
    const { respuesta, limite } = b.panel;
    const van = { adultos: respuesta && respuesta.va === "si" ? respuesta.adultos : b.adultos, ninos: respuesta && respuesta.va === "si" ? respuesta.ninos : b.ninos };
    const solo = b.adultos + b.ninos === 1;
    const detalle = crear("div");
    const nota = crear("textarea");
    nota.maxLength = 200;
    nota.rows = 2;
    nota.value = (respuesta && respuesta.nota) || "";
    const etiquetaNota = crear("label", "bm-nota", seccion.dataset.nota || "Un mensaje (opcional)");
    etiquetaNota.append(nota);
    const aviso = crear("p", "bm-aviso");
    aviso.setAttribute("role", "status");

    const opciones = crear("div", "bm-opciones");
    const si = boton(solo ? "Sí, voy a ir" : "Sí, vamos a ir", "", () => elegir("si"));
    const no = boton(solo ? "No podré ir" : "No podremos ir", "", () => elegir("no"));
    opciones.append(si, no);

    function elegir(va) {
      ocupada = true;
      aviso.textContent = "";
      si.setAttribute("aria-pressed", va === "si");
      no.setAttribute("aria-pressed", va === "no");
      detalle.replaceChildren();
      if (va === "si" && !solo) {
        detalle.append(crear("p", "bm-cuantos", "¿Cuántos van?"));
        if (b.adultos) detalle.append(contador("Adultos", "adultos"));
        if (b.ninos) detalle.append(contador("Niños", "ninos"));
      }
      detalle.append(etiquetaNota, boton("Guardar respuesta", "bm-lleno", (e) => guardar(va, e.currentTarget)));
    }

    function contador(texto, tipo) {
      const fila = crear("div", "bm-fila");
      const numero = crear("output", "", String(van[tipo]));
      const mover = (paso) => {
        van[tipo] = Math.min(b[tipo], Math.max(0, van[tipo] + paso));
        numero.textContent = van[tipo];
        menos.disabled = van[tipo] === 0;
        mas.disabled = van[tipo] === b[tipo];
      };
      const menos = boton("−", "bm-redondo", () => mover(-1));
      const mas = boton("+", "bm-redondo", () => mover(1));
      menos.setAttribute("aria-label", "Quitar: " + texto.toLowerCase());
      mas.setAttribute("aria-label", "Agregar: " + texto.toLowerCase());
      fila.append(crear("span", "bm-tipo", texto), menos, numero, mas);
      mover(0);
      return fila;
    }

    async function guardar(va, enviar) {
      if (va === "si" && van.adultos + van.ninos < 1) return (aviso.textContent = "Indica cuántas personas van.");
      const controles = [...caja.querySelectorAll("button, textarea")].filter((c) => !c.disabled);
      controles.forEach((c) => (c.disabled = true));
      enviar.firstChild.textContent = "Guardando…";
      aviso.textContent = "";
      const pedido = JSON.stringify({ accion: "confirmar", e: evento, id: codigo, va, adultos: van.adultos, ninos: van.ninos, nota: nota.value });
      let error = "";
      // Si hay muchas familias a la vez, espera un momento al azar y lo intenta otra vez.
      // Guardar dos veces lo mismo no hace daño: vale la última respuesta.
      for (const espera of [0, 2000, 4000, 8000, 12000]) {
        if (espera) await new Promise((r) => setTimeout(r, espera * (0.5 + Math.random())));
        try {
          const r = await (await fetch(SERVIDOR, { method: "POST", body: pedido })).json();
          if (r.ok) {
            recordar(r);
            ocupada = false;
            return mostrarBoleto(r);
          }
          error = r.error;
          if (r.tipo !== "ocupado" && r.tipo !== "falla") break;
        } catch {
          error = "No se pudo guardar. Revisa tu internet e intenta otra vez.";
        }
      }
      aviso.textContent = error;
      controles.forEach((c) => (c.disabled = false));
      enviar.firstChild.textContent = "Guardar respuesta";
    }

    caja.replaceChildren(
      crear("p", "bm-titulo", solo ? "¿Nos acompañas?" : "¿Nos acompañan?"),
      crear("p", "bm-chico", limite ? "Confirma a más tardar el " + fecha(limite) + "." : ""),
      opciones, detalle, aviso
    );
    if (respuesta) elegir(respuesta.va);
  }

  // Toma la letra y el color de cada modelo. El all: unset evita que los botones hereden el estilo del modelo
  const ESTILO = `
.bm { margin-top: 18px; padding-top: 16px; border-top: 1px solid; color: inherit; text-align: center; font-size: 18px; font-weight: 600; font-variant-numeric: lining-nums; line-height: 1.4; }
.bm p { margin: 0 0 8px; font-size: 1em; }
.bm p:empty { display: none; }
.bm .bm-titulo { font-size: 1.25em; font-weight: 700; }
.bm .bm-mesa { margin: 12px 0; font-size: 1.15em; font-weight: 700; }
.bm .bm-chico { font-size: .95em; }
.bm .bm-cuantos { margin-top: 14px; font-weight: 700; }
.bm .bm-aviso { margin-top: 10px; font-weight: 700; }
.bm-opciones { display: grid; gap: 10px; margin-top: 12px; }
.bm .bm-boton { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; width: 100%; min-height: 50px; padding: 8px 16px; border: 2px solid currentColor; border-radius: 12px; color: inherit; font: inherit; font-weight: 700; text-align: center; cursor: pointer; }
.bm .bm-boton:focus-visible { outline: 3px solid currentColor; outline-offset: 3px; }
.bm .bm-boton:disabled { opacity: .45; cursor: default; }
.bm .bm-lleno, .bm .bm-boton[aria-pressed="true"] { background: currentColor; }
.bm .bm-lleno > span, .bm .bm-boton[aria-pressed="true"] > span { color: var(--bm-contraste); }
.bm .bm-lleno { margin-top: 12px; }
.bm-fila { display: flex; align-items: center; justify-content: center; gap: 12px; margin: 8px 0; }
.bm-tipo { flex: 1; text-align: left; font-weight: 600; }
.bm-fila output { min-width: 2ch; font-size: 1.5em; font-weight: 700; }
.bm .bm-redondo { width: 50px; flex: none; padding: 0; border-radius: 50%; font-family: system-ui, sans-serif; font-size: 1.5em; line-height: 1; }
.bm-nota { display: block; margin-top: 12px; text-align: left; font-size: 1em; }
.bm-nota textarea { box-sizing: border-box; display: block; width: 100%; margin-top: 6px; padding: 10px; border: 1px solid currentColor; border-radius: 10px; background: transparent; color: inherit; font: inherit; resize: vertical; }
`;

  function recordar(boleto) {
    try {
      localStorage.setItem(memoria, JSON.stringify(boleto));
    } catch {}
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
        return recordar(boleto);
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
