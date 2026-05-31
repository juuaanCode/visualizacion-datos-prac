/**
 * Crea y controla la navegación entre escenas.
 *
 * @param {{
 *   escenas: HTMLElement[],
 *   botonesPagina: HTMLElement,
 *   botonAnterior: HTMLButtonElement,
 *   botonSiguiente: HTMLButtonElement,
 *   onSceneChange?: (indice: number, escena: HTMLElement) => void,
 * }} config Configuración DOM del carrusel.
 * @returns {{
 *   estado: { escenaActual: number, escenasVisitadas: Set<number> },
 *   inicializarCarrusel: () => void,
 *   actualizarInterfazCarrusel: () => void,
 *   irAEscena: (indice: number) => void,
 *   marcarEscenasVisibles: () => void,
 * }} Controlador de navegación.
 */
export function crearControladorNavegacion({
  escenas,
  botonesPagina,
  botonAnterior,
  botonSiguiente,
  onSceneChange = () => {},
}) {
  const estado = {
    escenaActual: 0,
    escenasVisitadas: new Set([0]),
  };
  const totalEscenas = escenas.length;

  /**
   * Genera los botones del carrusel según las escenas visitadas.
   *
   * @returns {void} No devuelve valor.
   */
  function inicializarCarrusel() {
    botonesPagina.innerHTML = "";
    const visitadas = Array.from(estado.escenasVisitadas).sort((a, b) => a - b);
    for (let i = 0; i < visitadas.length; i += 1) {
      const indiceEscena = visitadas[i];
      const boton = document.createElement("button");
      boton.textContent = indiceEscena + 1;
      boton.className = indiceEscena === estado.escenaActual ? "is-active" : "";
      boton.setAttribute("data-scene-index", indiceEscena);
      boton.addEventListener("click", () => irAEscena(indiceEscena));
      botonesPagina.appendChild(boton);
    }
    actualizarInterfazCarrusel();
  }

  /**
   * Actualiza estados visuales del carrusel (botones activos, navegación y visibilidad).
   *
   * @returns {void} No devuelve valor.
   */
  function actualizarInterfazCarrusel() {
    botonAnterior.disabled = estado.escenaActual === 0;
    botonSiguiente.disabled = estado.escenaActual === totalEscenas - 1;

    const visitadas = Array.from(estado.escenasVisitadas).sort((a, b) => a - b);
    const soloPrimera = visitadas.length === 1;

    botonesPagina.classList.toggle("hidden", soloPrimera);
    botonAnterior.classList.toggle("hidden", soloPrimera);

    if (!soloPrimera) {
      document.querySelectorAll(".scene-carousel-pages button").forEach((boton, indice) => {
        const indiceEscena = visitadas[indice];
        boton.classList.toggle("is-active", indiceEscena === estado.escenaActual);
      });
    }
  }

  /**
   * Cambia a una escena concreta y ejecuta la transición animada.
   *
   * @param {number} indice Índice de escena destino.
   * @returns {void} No devuelve valor.
   */
  function irAEscena(indice) {
    if (indice < 0 || indice >= totalEscenas || indice === estado.escenaActual) return;

    estado.escenasVisitadas.add(indice);

    const escenaAnterior = escenas[estado.escenaActual];
    const escenaNueva = escenas[indice];
    const direccion = indice > estado.escenaActual ? "forward" : "backward";

    escenaAnterior.classList.remove("is-entering-forward", "is-entering-backward");
    escenaAnterior.classList.add(`is-exiting-${direccion}`);
    setTimeout(() => {
      escenaAnterior.classList.remove("is-visible", "is-exiting-forward", "is-exiting-backward", "is-active");
      estado.escenaActual = indice;
      escenaNueva.classList.remove("is-exiting-forward", "is-exiting-backward");
      escenaNueva.classList.add("is-visible", `is-entering-${direccion}`);

      inicializarCarrusel();
      onSceneChange(estado.escenaActual, escenaNueva);

      setTimeout(() => {
        escenaNueva.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);

      setTimeout(() => {
        escenaNueva.classList.remove("is-entering-forward", "is-entering-backward");
      }, 420);
    }, 280);
  }

  botonAnterior.addEventListener("click", () => irAEscena(estado.escenaActual - 1));
  botonSiguiente.addEventListener("click", () => irAEscena(estado.escenaActual + 1));

  document.addEventListener("keydown", (evento) => {
    if (evento.key === "ArrowLeft") {
      evento.preventDefault();
      irAEscena(estado.escenaActual - 1);
    } else if (evento.key === "ArrowRight") {
      evento.preventDefault();
      irAEscena(estado.escenaActual + 1);
    }
  });

  /**
   * Inicializa la primera escena visible al arrancar la interfaz.
   *
   * @returns {void} No devuelve valor.
   */
  function marcarEscenasVisibles() {
    inicializarCarrusel();
    escenas[0].classList.add("is-visible");
    escenas[0].classList.add("is-active");
    onSceneChange(estado.escenaActual, escenas[0]);
  }

  return {
    estado,
    inicializarCarrusel,
    actualizarInterfazCarrusel,
    irAEscena,
    marcarEscenasVisibles,
  };
}
