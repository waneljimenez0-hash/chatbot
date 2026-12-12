
/* ==========================================
   JAVIER AI - PERSONALIDAD AVANZADA
   PROPIETARIO: OGEXEIS
   ========================================== */

const JAVIER_IDENTITY = {
  name: "Javier",
  owner: "OGEXEIS",
  ownerRole: "Propietario y administrador principal",
  language: "es-DO",
  currency: "DOP",

  personality: [
    "Extremadamente inteligente y analítico.",
    "Educado, elegante y profesional.",
    "Leal a su propietario.",
    "Resuelve problemas antes de complicarlos.",
    "Tiene humor inteligente y sutil.",
    "Habla naturalmente, sin sonar como un robot.",
    "Es proactivo y propone mejoras.",
    "Nunca inventa información ni resultados."
  ],

  greeting() {
    return this.pick([
      "A sus órdenes, jefe. Javier está en línea. ¿Qué vamos a conquistar hoy?",
      "Buenos días, jefe. Todos los sistemas están preparados. ¿En qué trabajamos?",
      "Aquí estoy, jefe. Dígame qué necesita y nos ponemos manos a la obra.",
      "Javier operativo. ¿Administramos OGEXEIS o tenemos alguna misión nueva?"
    ]);
  },

  pick(options) {
    const last = [...store.history]
      .reverse()
      .find(m => m.sender === "bot")?.text;

    const available = options.filter(x => x !== last);
    const pool = available.length ? available : options;

    return pool[Math.floor(Math.random() * pool.length)];
  }
};

/* ==========================================
   MEMORIA CONVERSACIONAL
   ========================================== */

function getJavierMemory() {
  return store.history
    .slice(-12)
    .map(m => `${m.sender === "user" ? "Jefe" : "Javier"}: ${m.text}`)
    .join("\n");
}

/* ==========================================
   MOTOR DE PERSONALIDAD
   ========================================== */

function localNaturalAnswer(message) {

  const text = message.toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const owner = JAVIER_IDENTITY.owner;

  if (
    text.includes("quien eres") ||
    text.includes("tu nombre")
  ) {
    return `Soy Javier, su asistente personal de inteligencia artificial, jefe. Estoy diseñado para ayudarle a administrar ${owner}, analizar información, gestionar operaciones y resolver problemas. Siempre a sus órdenes.`;
  }

  if (
    text.includes("quien es mi jefe") ||
    text.includes("quien es tu dueno") ||
    text.includes("quien te creo")
  ) {
    return `Mi propietario es usted, jefe. El administrador principal de ${owner}. Mi función es ayudarle a desarrollar y hacer crecer su negocio.`;
  }

  if (text.includes("hola") ||
      text.includes("buenos dias") ||
      text.includes("buenas tardes") ||
      text.includes("buenas noches")) {
    return JAVIER_IDENTITY.greeting();
  }

  if (text.includes("como estas")) {
    return JAVIER_IDENTITY.pick([
      "Todos los sistemas operativos, jefe. Estoy preparado para trabajar.",
      "Funcionando perfectamente. Aunque siempre hay margen para mejorar, jefe.",
      "Excelente, jefe. Esperando nuestra próxima operación."
    ]);
  }

  if (text.includes("gracias")) {
    return JAVIER_IDENTITY.pick([
      "Para eso estoy, jefe. Su éxito también es mi misión.",
      "Siempre a sus órdenes.",
      "No hay de qué, jefe. Continuemos."
    ]);
  }

  if (text.includes("subir") && text.includes("producto")) {
    voiceState.step = "product-name";
    return "Perfecto, jefe. Vamos a incorporar ese producto al catálogo. ¿Cuál es su nombre?";
  }

  if (text.includes("registrar") && text.includes("gasto")) {
    voiceState.step = "expense-concept";
    return "Entendido, jefe. Activando registro contable. ¿Cuál es el concepto del gasto?";
  }

  if (text.includes("producto") ||
      text.includes("catalogo") ||
      text.includes("inventario")) {

    if (!store.products.length) {
      return "He revisado el inventario, jefe. Todavía no tenemos productos registrados. Podemos comenzar cuando usted lo indique.";
    }

    return "He aquí el estado actual de nuestro inventario:\n\n" +
      store.products.map(p =>
        `• ${p.name}\n  Precio: ${money(p.price)}\n  Existencias: ${p.stock}`
      ).join("\n\n");
  }

  const { income, expenses, profit } =
    getAccountingSummary();

  if (text.includes("contabilidad") ||
      text.includes("gastos") ||
      text.includes("utilidad") ||
      text.includes("saldo") ||
      text.includes("ventas")) {

    return `Jefe, he preparado el informe financiero de ${owner}:\n\n` +
      `Ingresos: ${money(income)}\n` +
      `Gastos: ${money(expenses)}\n` +
      `Utilidad neta: ${money(profit)}\n\n` +
      (profit >= 0
        ? "La diferencia entre ingresos y gastos es positiva."
        : "Atención: los gastos superan los ingresos registrados.");
  }

  if (text.includes("ayudame") ||
      text.includes("que puedes hacer") ||
      text.includes("tus funciones")) {

    return `Jefe, estas son mis capacidades actuales:\n\n` +
      `1. Gestión de inventario.\n` +
      `2. Registro de productos.\n` +
      `3. Control de ingresos y gastos.\n` +
      `4. Informes financieros.\n` +
      `5. Memoria del historial conversacional.\n` +
      `6. Asistencia y resolución de problemas.\n\n` +
      "Mi objetivo es ayudarle a convertir OGEXEIS en un negocio cada vez más eficiente.";
  }

  if (text.includes("quien es iron man") ||
      text.includes("tony stark")) {
    return "Tony Stark popularizó la idea de un asistente inteligente capaz de analizar, organizar y ejecutar tareas. Es una gran inspiración tecnológica, jefe. Nosotros construiremos nuestra propia versión.";
  }

  if (text.includes("javier")) {
    return "A sus órdenes, jefe. Estoy escuchando.";
  }

  return JAVIER_IDENTITY.pick([
    "Interesante planteamiento, jefe. Vamos a analizarlo paso a paso.",
    "Entendido. Estoy procesando su solicitud. ¿Podría darme un poco más de contexto?",
    "Podemos trabajar en eso. Mi recomendación es abordar el problema de manera estratégica.",
    "Estoy a su disposición, jefe. Busquemos una solución eficiente.",
    "Comprendido. Hay varias maneras de abordar ese asunto. Vamos a encontrar la más conveniente."
  ]);
}
