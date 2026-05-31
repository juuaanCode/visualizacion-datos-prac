import { crearControladorNavegacion } from "./navigation.js";

/**
 * Orquesta controles, estado y renderizado de la visualización interactiva.
 */

const data = window.SURVEY_VIZ_DATA;

if (!data) {
  throw new Error("No se encontró SURVEY_VIZ_DATA.");
}

const fmtPct = d3.format(".1%");
const fmtYear = d3.format("d");
const fmtUsd = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const techFamilySelect = document.getElementById("tech-family-select");
const techHighlightSelect = document.getElementById("tech-highlight-select");
const techSummary = document.getElementById("tech-summary");
const workAiMetricSelect = document.getElementById("work-ai-metric-select");
const workAiSummary = document.getElementById("work-ai-summary");
const careerMetricSelect = document.getElementById("career-metric-select");
const careerSummary = document.getElementById("career-summary");
const salaryCountrySelect = document.getElementById("salary-country-select");
const salaryScaleSelect = document.getElementById("salary-scale-select");
const salarySummary = document.getElementById("salary-summary");
const scenePrevButton = document.getElementById("prevScene");
const sceneNextButton = document.getElementById("nextScene");
const scenePages = document.getElementById("pageButtons");
const scenes = Array.from(document.querySelectorAll("[data-scene]"));

const state = {
  techFamily: data.tech.families[0].name,
  techHighlight: "__none__",
  workAiMetric: "remote",
  careerMetric: "age",
  salaryCountry: "Global",
  salaryScale: "linear",
};

const techColors = d3.scaleOrdinal()
  .range(["#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "#6F4E37", "#F0A202", "#2E8B57", "#8A2BE2"]);

const workColors = {
  remote: {
    Remoto: "#0072B2",
    "Híbrido": "#E69F00",
    Presencial: "#D55E00",
  },
  aiUsage: {
    "Usa IA": "#009E73",
    "No pero planea usar IA": "#0072B2",
    "No y no planea usar IA": "#D55E00",
  },
  aiSentiment: {
    "Muy favorable": "#1b9e77",
    Favorable: "#66c2a5",
    Indiferente: "#8c8c8c",
    Desfavorable: "#fc8d62",
    "Muy desfavorable": "#d7301f",
    "No sabe": "#9ecae1",
  },
};

const careerColors = d3.scaleOrdinal()
  .range(["#1d4ed8", "#16a34a", "#db2777", "#ea580c", "#7c3aed", "#0f766e", "#b91c1c"]);

/**
 * Renderiza las tarjetas de indicadores clave en la escena final.
 *
 * @returns {void} No devuelve valor.
 */
function renderInsightCards() {
  const cards = [
    {
      label: "Subida de Python (2020→2025)",
      value: `${data.insights.pythonRisePctPoints > 0 ? "+" : ""}${data.insights.pythonRisePctPoints} pp`,
    },
    {
      label: "Ventaja PostgreSQL sobre MySQL (2025)",
      value: `${data.insights.postgresVsMySql2025 > 0 ? "+" : ""}${data.insights.postgresVsMySql2025} pp`,
    },
    {
      label: "Trabajo remoto en 2025",
      value: `${data.insights.remoteShare2025}%`,
    },
    {
      label: "Personas que ya usan IA (2025)",
      value: `${data.insights.aiUsageShare2025}%`,
    },
  ];

  document.getElementById("insight-cards").innerHTML = cards
    .map(
      (item) => `
        <article class="insight-card">
          <div class="value">${item.value}</div>
          <div class="label">${item.label}</div>
        </article>
      `,
    )
    .join("");
}

/**
 * Inicializa selectores y listeners de la interfaz.
 *
 * @returns {void} No devuelve valor.
 */
function initControls() {
  techFamilySelect.innerHTML = data.tech.families
    .map((family) => `<option value="${family.name}">${family.name}</option>`)
    .join("");
  techFamilySelect.value = state.techFamily;

  salaryCountrySelect.innerHTML = data.salaryExperience.countries
    .map((country) => `<option value="${country}">${country}</option>`)
    .join("");
  salaryCountrySelect.value = state.salaryCountry;

  refreshTechHighlightOptions();

  techFamilySelect.addEventListener("change", (event) => {
    state.techFamily = event.target.value;
    state.techHighlight = "__none__";
    refreshTechHighlightOptions();
    drawTechChart();
  });

  techHighlightSelect.addEventListener("change", (event) => {
    state.techHighlight = event.target.value;
    drawTechChart();
  });

  workAiMetricSelect.addEventListener("change", (event) => {
    state.workAiMetric = event.target.value;
    drawWorkAiChart();
  });

  careerMetricSelect.addEventListener("change", (event) => {
    state.careerMetric = event.target.value;
    drawCareerChart();
  });

  salaryCountrySelect.addEventListener("change", (event) => {
    state.salaryCountry = event.target.value;
    drawSalaryChart();
  });

  salaryScaleSelect.addEventListener("change", (event) => {
    state.salaryScale = event.target.value;
    drawSalaryChart();
  });
}

/**
 * Refresca el listado de tecnologías destacables según la familia elegida.
 *
 * @returns {void} No devuelve valor.
 */
function refreshTechHighlightOptions() {
  const family = data.tech.families.find((item) => item.name === state.techFamily);
  techHighlightSelect.innerHTML = [
    `<option value="__none__">Sin destacar</option>`,
    ...family.technologies.map((tech) => `<option value="${tech}">${tech}</option>`),
  ].join("");
  techHighlightSelect.value = state.techHighlight;
}

/**
 * Prepara el SVG con márgenes y devuelve la capa de dibujo y medidas internas.
 *
 * @param {string} svgId Selector del SVG a inicializar.
 * @param {{top:number,right:number,bottom:number,left:number}} margin Márgenes del gráfico.
 * @returns {{ svg: any, g: any, innerWidth: number, innerHeight: number }} Elementos útiles para dibujar.
 */
function baseSvgSetup(svgId, margin) {
  const svg = d3.select(svgId);
  svg.selectAll("*").remove();

  const rect = svg.node().getBoundingClientRect();
  const width = Math.max(560, rect.width || 560);
  const height = rect.height || 380;

  svg.attr("viewBox", `0 0 ${width} ${height}`);

  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  return { svg, g, innerWidth, innerHeight };
}

/**
 * Dibuja una leyenda con los colores asociados a cada serie.
 *
 * @param {any} g Contenedor SVG donde se añade la leyenda.
 * @param {string[]} items Etiquetas de la leyenda.
 * @param {(item: string) => string} colorFn Función de color por etiqueta.
 * @param {number} x Posición X del bloque de leyenda.
 * @param {number} y Posición Y del bloque de leyenda.
 * @param {number} maxWidth Ancho máximo disponible.
 * @returns {void} No devuelve valor.
 */
function drawLegend(g, items, colorFn, x, y, maxWidth) {
  const itemWidth = 170;
  const itemHeight = 18;
  const columns = Math.max(1, Math.floor((maxWidth || itemWidth) / itemWidth));
  const legend = g.append("g").attr("class", "legend").attr("transform", `translate(${x},${y})`);
  const nodes = legend.selectAll("g")
    .data(items)
    .join("g")
    .attr("transform", (_, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      return `translate(${col * itemWidth},${row * itemHeight})`;
    });
  nodes.append("line")
    .attr("x1", 0)
    .attr("x2", 14)
    .attr("y1", 7)
    .attr("y2", 7)
    .attr("stroke-width", 3)
    .attr("stroke", (d) => colorFn(d));
  nodes.append("text")
    .attr("x", 18)
    .attr("y", 10)
    .text((d) => d);
}

/**
 * Dibuja el gráfico de evolución por familias tecnológicas.
 *
 * @returns {void} No devuelve valor.
 */
function drawTechChart() {
  const margin = { top: 86, right: 30, bottom: 42, left: 64 };
  const { g, innerWidth, innerHeight } = baseSvgSetup("#tech-chart", margin);

  const family = data.tech.families.find((item) => item.name === state.techFamily);
  const technologies = family.technologies;
  const records = data.tech.records.filter((row) => row.family === state.techFamily);
  const years = Array.from(new Set(records.map((row) => row.year))).sort((a, b) => a - b);
  const firstYear = years[0];
  const lastYear = years[years.length - 1];

  const series = technologies.map((technology) => ({
    technology,
    values: years.map((year) => records.find((row) => row.technology === technology && row.year === year)),
  }));

  techColors.domain(technologies);
  const yMax = d3.max(series, (s) => d3.max(s.values, (v) => v.share)) * 1.08;
  const x = d3.scaleLinear().domain(d3.extent(years)).range([0, innerWidth]);
  const y = d3.scaleLinear().domain([0, yMax]).nice().range([innerHeight, 0]);

  g.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).ticks(years.length).tickFormat(fmtYear));
  g.append("g")
    .call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(".0%")));
  g.append("g")
    .attr("stroke", "#e5e7eb")
    .call(d3.axisLeft(y).ticks(6).tickSize(-innerWidth).tickFormat(""))
    .select(".domain").remove();

  const line = d3.line()
    .x((d) => x(d.year))
    .y((d) => y(d.share));

  const highlighted = state.techHighlight !== "__none__" ? state.techHighlight : null;

  const layer = g.append("g");
  layer.selectAll("path")
    .data(series)
    .join("path")
    .attr("fill", "none")
    .attr("stroke", (d) => techColors(d.technology))
    .attr("stroke-width", (d) => (d.technology === highlighted ? 3.5 : 2))
    .attr("opacity", (d) => (highlighted && d.technology !== highlighted ? 0.22 : 0.9))
    .attr("d", (d) => line(d.values));

  const points = layer.selectAll("g")
    .data(series)
    .join("g")
    .attr("fill", (d) => techColors(d.technology))
    .attr("opacity", (d) => (highlighted && d.technology !== highlighted ? 0.22 : 0.95));

  points.selectAll("circle")
    .data((d) => d.values.map((value) => ({ ...value, technology: d.technology })))
    .join("circle")
    .attr("cx", (d) => x(d.year))
    .attr("cy", (d) => y(d.share))
    .attr("r", 3)
    .append("title")
    .text((d) => `${d.technology}\n${d.year}: ${fmtPct(d.share)} (${d.count.toLocaleString("es-ES")} de ${d.base.toLocaleString("es-ES")})`);

  drawLegend(g, technologies, (tech) => techColors(tech), 0, -56, innerWidth);

  g.append("text")
    .attr("x", innerWidth / 2)
    .attr("y", innerHeight + 34)
    .attr("text-anchor", "middle")
    .attr("fill", "#4b5563")
    .text("Año de encuesta");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerHeight / 2)
    .attr("y", -44)
    .attr("text-anchor", "middle")
    .attr("fill", "#4b5563")
    .text("Porcentaje sobre respuestas válidas");

  const deltas = technologies.map((technology) => {
    const start = records.find((r) => r.technology === technology && r.year === firstYear)?.share ?? 0;
    const end = records.find((r) => r.technology === technology && r.year === lastYear)?.share ?? 0;
    return { technology, delta: (end - start) * 100 };
  }).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const topChange = deltas[0];
  techSummary.textContent = `${state.techFamily}: mayor cambio absoluto en el periodo ${firstYear}-${lastYear}: ${topChange.technology} (${topChange.delta > 0 ? "+" : ""}${topChange.delta.toFixed(1)} pp).`;
}

/**
 * Obtiene la configuración del gráfico trabajo/IA según la métrica elegida.
 *
 * @returns {object} Configuración con categorías, colores y registros.
 */
function metricConfig() {
  if (state.workAiMetric === "remote") {
    return {
      records: data.remote,
      key: "mode",
      categories: ["Remoto", "Híbrido", "Presencial"],
      colors: workColors.remote,
      title: "Distribución de modalidad de trabajo",
    };
  }
  if (state.workAiMetric === "aiUsage") {
    return {
      records: data.aiUsage,
      key: "status",
      categories: ["Usa IA", "No pero planea usar IA", "No y no planea usar IA"],
      colors: workColors.aiUsage,
      title: "Estado de adopción de IA",
    };
  }
  return {
    records: data.aiSentiment,
    key: "sentiment",
    categories: ["Muy favorable", "Favorable", "Indiferente", "Desfavorable", "Muy desfavorable", "No sabe"],
    colors: workColors.aiSentiment,
    title: "Sentimiento frente al uso de IA",
  };
}

/**
 * Dibuja el gráfico de barras apiladas sobre trabajo e IA.
 *
 * @returns {void} No devuelve valor.
 */
function drawWorkAiChart() {
  const margin = { top: 84, right: 30, bottom: 42, left: 64 };
  const { g, innerWidth, innerHeight } = baseSvgSetup("#work-ai-chart", margin);
  const cfg = metricConfig();
  const years = Array.from(new Set(cfg.records.map((d) => d.year))).sort((a, b) => a - b);

  const rows = years.map((year) => {
    const row = { year };
    for (const category of cfg.categories) {
      const item = cfg.records.find((d) => d.year === year && d[cfg.key] === category);
      row[category] = item ? item.share : 0;
    }
    return row;
  });

  const x = d3.scaleBand().domain(years).range([0, innerWidth]).padding(0.22);
  const y = d3.scaleLinear().domain([0, 1]).range([innerHeight, 0]);
  const stack = d3.stack().keys(cfg.categories);
  const layers = stack(rows);

  g.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickFormat(fmtYear));
  g.append("g")
    .call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(".0%")));
  g.append("g")
    .attr("stroke", "#e5e7eb")
    .call(d3.axisLeft(y).ticks(6).tickSize(-innerWidth).tickFormat(""))
    .select(".domain").remove();

  g.selectAll("g.layer")
    .data(layers)
    .join("g")
    .attr("class", "layer")
    .attr("fill", (d) => cfg.colors[d.key])
    .selectAll("rect")
    .data((d) => d.map((value) => ({ ...value, key: d.key })))
    .join("rect")
    .attr("x", (d) => x(d.data.year))
    .attr("y", (d) => y(d[1]))
    .attr("height", (d) => y(d[0]) - y(d[1]))
    .attr("width", x.bandwidth())
    .append("title")
    .text((d) => `${d.data.year} · ${d.key}: ${fmtPct(d.data[d.key])}`);

  drawLegend(g, cfg.categories, (c) => cfg.colors[c], 0, -56, innerWidth);

  g.append("text")
    .attr("x", innerWidth / 2)
    .attr("y", -66)
    .attr("text-anchor", "middle")
    .attr("fill", "#1f2937")
    .style("font-size", "0.95rem")
    .text(cfg.title);

  const first = years[0];
  const last = years[years.length - 1];

  if (state.workAiMetric === "remote") {
    const start = cfg.records.find((d) => d.year === first && d.mode === "Remoto")?.share ?? 0;
    const end = cfg.records.find((d) => d.year === last && d.mode === "Remoto")?.share ?? 0;
    workAiSummary.textContent = `El trabajo remoto pasa de ${fmtPct(start)} (${first}) a ${fmtPct(end)} (${last}), manteniendo al híbrido como modalidad dominante.`;
  } else if (state.workAiMetric === "aiUsage") {
    const start = cfg.records.find((d) => d.year === first && d.status === "Usa IA")?.share ?? 0;
    const end = cfg.records.find((d) => d.year === last && d.status === "Usa IA")?.share ?? 0;
    workAiSummary.textContent = `La adopción declarada de IA sube de ${fmtPct(start)} (${first}) a ${fmtPct(end)} (${last}).`;
  } else {
    const favorableStart = (cfg.records.find((d) => d.year === first && d.sentiment === "Muy favorable")?.share ?? 0)
      + (cfg.records.find((d) => d.year === first && d.sentiment === "Favorable")?.share ?? 0);
    const favorableEnd = (cfg.records.find((d) => d.year === last && d.sentiment === "Muy favorable")?.share ?? 0)
      + (cfg.records.find((d) => d.year === last && d.sentiment === "Favorable")?.share ?? 0);
    workAiSummary.textContent = `El bloque favorable hacia IA pasa de ${fmtPct(favorableStart)} (${first}) a ${fmtPct(favorableEnd)} (${last}).`;
  }
}

/**
 * Devuelve la configuración del gráfico de edad/experiencia.
 *
 * @returns {object} Configuración de series y resumen.
 */
function careerMetricConfig() {
  if (state.careerMetric === "age") {
    return {
      records: data.career.records.filter((row) => row.metric === "Edad"),
      key: "band",
      series: data.career.ageBands,
      title: "Evolución de la distribución por edad",
      summary: "Cambio en el peso relativo del grupo joven frente al senior",
    };
  }
  if (state.careerMetric === "experience") {
    return {
      records: data.career.records.filter((row) => row.metric === "Experiencia profesional"),
      key: "band",
      series: data.career.experienceBands,
      title: "Evolución por tramos de experiencia profesional",
      summary: "Cambio en el peso de perfiles junior y senior",
    };
  }
  return {
    records: data.aiExperience.map((row) => ({
      ...row,
      band: row.experienceBand,
    })),
    key: "band",
    series: data.career.experienceBands,
    title: "Uso declarado de IA por experiencia (2023-2025)",
    summary: "Comparación de adopción de IA entre niveles de experiencia",
  };
}

/**
 * Dibuja el gráfico de evolución por edad, experiencia y uso de IA.
 *
 * @returns {void} No devuelve valor.
 */
function drawCareerChart() {
  const margin = { top: 84, right: 30, bottom: 42, left: 64 };
  const { g, innerWidth, innerHeight } = baseSvgSetup("#career-chart", margin);
  const cfg = careerMetricConfig();
  const years = Array.from(new Set(cfg.records.map((row) => row.year))).sort((a, b) => a - b);
  const firstYear = years[0];
  const lastYear = years[years.length - 1];
  const isAiExperience = state.careerMetric === "aiExperience";

  const series = cfg.series.map((band) => ({
    band,
    values: years.map((year) => cfg.records.find((row) => row.year === year && row[cfg.key] === band)),
  }));

  careerColors.domain(cfg.series);
  const yMax = d3.max(series, (s) => d3.max(s.values, (v) => (v ? v.share : 0))) * 1.1;
  const x = d3.scaleLinear().domain(d3.extent(years)).range([0, innerWidth]);
  const y = d3.scaleLinear().domain([0, yMax]).nice().range([innerHeight, 0]);

  g.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).ticks(years.length).tickFormat(fmtYear));
  g.append("g")
    .call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(".0%")));
  g.append("g")
    .attr("stroke", "#e5e7eb")
    .call(d3.axisLeft(y).ticks(6).tickSize(-innerWidth).tickFormat(""))
    .select(".domain").remove();

  const line = d3.line()
    .defined((d) => d && d.base > 0)
    .x((d) => x(d.year))
    .y((d) => y(d.share));

  const layer = g.append("g");
  layer.selectAll("path")
    .data(series)
    .join("path")
    .attr("fill", "none")
    .attr("stroke", (d) => careerColors(d.band))
    .attr("stroke-width", 2.2)
    .attr("opacity", 0.88)
    .attr("d", (d) => line(d.values));

  layer.selectAll("g.points")
    .data(series)
    .join("g")
    .attr("fill", (d) => careerColors(d.band))
    .selectAll("circle")
    .data((d) => d.values.filter(Boolean).map((value) => ({ ...value, band: d.band })))
    .join("circle")
    .attr("cx", (d) => x(d.year))
    .attr("cy", (d) => y(d.share))
    .attr("r", 3)
    .append("title")
    .text((d) => `${d.band}\n${d.year}: ${fmtPct(d.share)} (${d.count.toLocaleString("es-ES")} de ${d.base.toLocaleString("es-ES")})`);

  drawLegend(g, cfg.series, (band) => careerColors(band), 0, -56, innerWidth);

  g.append("text")
    .attr("x", innerWidth / 2)
    .attr("y", -66)
    .attr("text-anchor", "middle")
    .attr("fill", "#1f2937")
    .style("font-size", "0.95rem")
    .text(cfg.title);

  const lowBand = state.careerMetric === "age" ? "18-24" : "0-2 años";
  const highBand = state.careerMetric === "age" ? "35-44" : "15+ años";
  const lowStart = cfg.records.find((d) => d.year === firstYear && d[cfg.key] === lowBand)?.share ?? 0;
  const lowEnd = cfg.records.find((d) => d.year === lastYear && d[cfg.key] === lowBand)?.share ?? 0;
  const highStart = cfg.records.find((d) => d.year === firstYear && d[cfg.key] === highBand)?.share ?? 0;
  const highEnd = cfg.records.find((d) => d.year === lastYear && d[cfg.key] === highBand)?.share ?? 0;

  if (isAiExperience) {
    careerSummary.textContent = `Uso de IA: ${lowBand} pasa de ${fmtPct(lowStart)} (${firstYear}) a ${fmtPct(lowEnd)} (${lastYear}), mientras ${highBand} pasa de ${fmtPct(highStart)} a ${fmtPct(highEnd)}.`;
  } else {
    careerSummary.textContent = `${cfg.summary}: ${lowBand} cambia de ${fmtPct(lowStart)} (${firstYear}) a ${fmtPct(lowEnd)} (${lastYear}) y ${highBand} de ${fmtPct(highStart)} a ${fmtPct(highEnd)}.`;
  }
}

/**
 * Dibuja el gráfico salarial por experiencia y país.
 *
 * @returns {void} No devuelve valor.
 */
function drawSalaryChart() {
  const margin = { top: 84, right: 30, bottom: 56, left: 72 };
  const { g, innerWidth, innerHeight } = baseSvgSetup("#salary-chart", margin);
  const bands = data.salaryExperience.experienceBands;
  const records = data.salaryExperience.records.filter((row) => row.country === state.salaryCountry);
  const years = Array.from(new Set(records.map((d) => d.year))).sort((a, b) => a - b);

  if (!records.length) {
    g.append("text")
      .attr("x", innerWidth / 2)
      .attr("y", innerHeight / 2)
      .attr("text-anchor", "middle")
      .text("No hay datos suficientes para la selección actual.");
    salarySummary.textContent = "Selecciona otro país para ver la evolución salarial.";
    return;
  }

  const byYear = years.map((year) => ({
    year,
    values: bands.map((band) => records.find((row) => row.year === year && row.experienceBand === band) ?? null),
  }));

  const x = d3.scalePoint().domain(bands).range([0, innerWidth]).padding(0.5);
  const maxSalary = d3.max(records, (d) => d.p75);
  const y = state.salaryScale === "log"
    ? d3.scaleLog().domain([1000, maxSalary * 1.12]).range([innerHeight, 0])
    : d3.scaleLinear().domain([0, maxSalary * 1.08]).range([innerHeight, 0]);

  const lineColors = d3.scaleOrdinal().domain(years).range(["#1d4ed8", "#16a34a", "#db2777", "#ea580c", "#7c3aed", "#0f766e"]);

  g.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x));
  g.append("g")
    .call(
      d3.axisLeft(y)
        .ticks(state.salaryScale === "log" ? 6 : 7)
        .tickFormat((d) => fmtUsd.format(d)),
    );
  g.append("g")
    .attr("stroke", "#e5e7eb")
    .call(d3.axisLeft(y).ticks(6).tickSize(-innerWidth).tickFormat(""))
    .select(".domain").remove();

  const line = d3.line()
    .defined((d) => d !== null)
    .x((d) => x(d.experienceBand))
    .y((d) => y(d.median));

  const series = g.selectAll("g.series")
    .data(byYear)
    .join("g")
    .attr("class", "series")
    .attr("stroke", (d) => lineColors(d.year))
    .attr("fill", (d) => lineColors(d.year));

  series.append("path")
    .attr("fill", "none")
    .attr("stroke-width", 2.3)
    .attr("d", (d) => line(d.values));

  series.selectAll("line.iqr")
    .data((d) => d.values.filter(Boolean))
    .join("line")
    .attr("class", "iqr")
    .attr("x1", (d) => x(d.experienceBand))
    .attr("x2", (d) => x(d.experienceBand))
    .attr("y1", (d) => y(d.p25))
    .attr("y2", (d) => y(d.p75))
    .attr("stroke-width", 1.2)
    .attr("opacity", 0.8);

  series.selectAll("circle")
    .data((d) => d.values.filter(Boolean))
    .join("circle")
    .attr("cx", (d) => x(d.experienceBand))
    .attr("cy", (d) => y(d.median))
    .attr("r", 3.4)
    .append("title")
    .text((d) => `${d.year} · ${d.experienceBand}
Mediana: ${fmtUsd.format(d.median)}
IQR: ${fmtUsd.format(d.p25)} - ${fmtUsd.format(d.p75)}
Muestra: ${d.n.toLocaleString("es-ES")}`);

  drawLegend(g, years.map(fmtYear), (year) => lineColors(+year), 0, -56, innerWidth);

  g.append("text")
    .attr("x", innerWidth / 2)
    .attr("y", innerHeight + 45)
    .attr("text-anchor", "middle")
    .attr("fill", "#4b5563")
    .text("Tramo de experiencia profesional");

  const latestYear = years[years.length - 1];
  const low = records.find((d) => d.year === latestYear && d.experienceBand === "0-2 años");
  const high = records.find((d) => d.year === latestYear && d.experienceBand === "15+ años");
  if (low && high) {
    const ratio = high.median / low.median;
    salarySummary.textContent = `${state.salaryCountry}: en ${latestYear}, la mediana salarial de 15+ años es ${ratio.toFixed(1)} veces la de 0-2 años.`;
  } else {
    salarySummary.textContent = `${state.salaryCountry}: faltan tramos con muestra suficiente para el último año disponible.`;
  }
}

/**
 * Renderiza todos los gráficos de la historia.
 *
 * @returns {void} No devuelve valor.
 */
function renderAllCharts() {
  drawTechChart();
  drawWorkAiChart();
  drawCareerChart();
  drawSalaryChart();
}

/**
 * Devuelve una versión diferida de una función para evitar renders excesivos.
 *
 * @param {Function} fn Función a ejecutar tras el retardo.
 * @param {number} wait Tiempo de espera en milisegundos.
 * @returns {Function} Función diferida.
 */
function debounce(fn, wait = 150) {
  let timeout;
  return (...args) => {
    window.clearTimeout(timeout);
    timeout = window.setTimeout(() => fn(...args), wait);
  };
}

renderInsightCards();
initControls();
const controladorNavegacion = crearControladorNavegacion({
  escenas: scenes,
  botonesPagina: scenePages,
  botonAnterior: scenePrevButton,
  botonSiguiente: sceneNextButton,
  onSceneChange: () => window.requestAnimationFrame(renderAllCharts),
});
controladorNavegacion.marcarEscenasVisibles();
renderAllCharts();
window.addEventListener("resize", debounce(renderAllCharts));
