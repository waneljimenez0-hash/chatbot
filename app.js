const store = {
  products: JSON.parse(localStorage.getItem("jarvis-products") || "[]"),
  movements: JSON.parse(localStorage.getItem("jarvis-movements") || "[]"),
  examples: JSON.parse(localStorage.getItem("jarvis-examples") || "[]"),
  instructions: localStorage.getItem("jarvis-instructions") ||
    "Eres Jarvis, el asistente de la tienda Ogexeis en República Dominicana. Sé amable, natural y breve. Usa el catálogo y los movimientos guardados para responder sobre productos y contabilidad; nunca inventes precios, existencias ni balances. Si no sabes algo, di: “Déjame revisar esa información, enseguida regreso con eso”. Varía tus respuestas y no repitas siempre lo mismo."
};

const $ = (selector) => document.querySelector(selector);
const money = (value) => new Intl.NumberFormat("es-DO", {
  style: "currency",
  currency: "DOP",
  maximumFractionDigits: 0
}).format(value);

function save() {
  localStorage.setItem("jarvis-products", JSON.stringify(store.products));
  localStorage.setItem("jarvis-movements", JSON.stringify(store.movements));
  localStorage.setItem("jarvis-examples", JSON.stringify(store.examples));
  localStorage.setItem("jarvis-instructions", store.instructions);
}

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 2200);
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab, .view").forEach((element) => element.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.view).classList.add("active");
  });
});

function addMessage(text, sender = "bot") {
  const message = document.createElement("div");
  message.className = `message ${sender}`;
  message.textContent = text;
  $("#messages").append(message);
  $("#messages").scrollTop = $("#messages").scrollHeight;
}

function answer(message) {
  const text = message.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const example = store.examples.find((item) => {
    const question = item.question.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return text.includes(question) || question.includes(text);
  });
  if (example) return example.response;

  if (text.includes("subir") && text.includes("producto")) {
    voiceState.step = "product-name";
    return "Dime el nombre del producto.";
  }
  if (text.includes("registrar") && text.includes("gasto")) {
    voiceState.step = "expense-concept";
    return "Dime el concepto del gasto.";
  }
  if (text.includes("vend") || text.includes("producto") || text.includes("catalog")) {
    if (!store.products.length) return "Todavía no tengo productos registrados en el catálogo. Agrégalos en la sección Productos y te los muestro.";
    return "¡Claro! Estos son los productos registrados:\n" + store.products
      .map((product) => `• ${product.name}: ${money(product.price)} (stock ${product.stock})`)
      .join("\n");
  }
  if (text.includes("mas vendido") || text.includes("ventas")) {
    const sales = store.movements
      .filter((movement) => movement.type === "income")
      .reduce((total, movement) => total + movement.amount, 0);
    return `Los ingresos registrados son ${money(sales)}. Para saber qué producto se vendió más, registra las ventas por producto en el catálogo.`;
  }
  if (text.includes("contab") || text.includes("gasto") || text.includes("utilidad") || text.includes("saldo")) {
    const income = store.movements.filter((item) => item.type === "income").reduce((total, item) => total + item.amount, 0);
    const expenses = store.movements.filter((item) => item.type === "expense").reduce((total, item) => total + item.amount, 0);
    return `Revisé los movimientos registrados: ingresos ${money(income)}, gastos ${money(expenses)} y utilidad ${money(income - expenses)}.`;
  }
  if (text.includes("hola") || text.includes("buenos") || text.includes("buenas")) {
    return "¡Hola! Soy Jarvis, de Ogexeis. Puedo revisar tus productos y la contabilidad. ¿Qué necesitas?";
  }
  return "Déjame revisar esa información, enseguida regreso con eso. Por ahora puedo ayudarte con productos, ventas y contabilidad.";
}

const voiceState = {
  step: null,
  product: null,
  movement: null
};

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "es-DO";
  utterance.rate = 1;
  window.speechSynthesis.speak(utterance);
}

function numberFromSpeech(text) {
  const match = text.match(/[\d]+(?:[.,][\d]+)?/);
  if (!match) return null;
  return Number(match[0].replace(",", "."));
}

function processMessage(message) {
  const text = message.trim();
  const normalized = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  if (voiceState.step === "product-name") {
    voiceState.product = { name: text, price: 0, stock: 0 };
    voiceState.step = "product-price";
    return "¿Cuál es el precio?";
  }
  if (voiceState.step === "product-price") {
    const price = numberFromSpeech(text);
    if (price === null) return "No escuché el precio. Dime solo el número.";
    voiceState.product.price = price;
    voiceState.step = "product-stock";
    return "¿Cuánto stock tienes?";
  }
  if (voiceState.step === "product-stock") {
    const stock = numberFromSpeech(text);
    if (stock === null) return "No escuché el stock. Dime una cantidad.";
    voiceState.product.stock = Math.max(0, Math.trunc(stock));
    voiceState.step = "product-confirm";
    const product = voiceState.product;
    return `Voy a guardar ${product.name}, a ${money(product.price)}, con ${product.stock} unidades. Di sí para aprobar o no para cancelar.`;
  }
  if (voiceState.step === "product-confirm") {
    if (normalized.includes("si")) {
      const product = voiceState.product;
      store.products.push({
        id: crypto.randomUUID(),
        name: product.name,
        price: product.price,
        stock: product.stock,
        description: ""
      });
      save();
      renderProducts();
      voiceState.step = null;
      voiceState.product = null;
      return `Producto ${product.name} guardado.`;
    }
    voiceState.step = null;
    voiceState.product = null;
    return "Cancelé la subida del producto.";
  }

  if (voiceState.step === "expense-concept") {
    voiceState.movement = { type: "expense", concept: text, amount: 0 };
    voiceState.step = "expense-amount";
    return "¿Cuánto costó?";
  }
  if (voiceState.step === "expense-amount") {
    const amount = numberFromSpeech(text);
    if (amount === null) return "No escuché el monto. Dime solo el número.";
    voiceState.movement.amount = amount;
    voiceState.step = "expense-confirm";
    const movement = voiceState.movement;
    return `Voy a registrar un gasto de ${money(amount)} por ${movement.concept}. Di sí para aprobar o no para cancelar.`;
  }
  if (voiceState.step === "expense-confirm") {
    if (normalized.includes("si")) {
      const movement = voiceState.movement;
      store.movements.push({
        id: crypto.randomUUID(),
        type: movement.type,
        amount: movement.amount,
        concept: movement.concept,
        date: new Date().toLocaleDateString("es-DO")
      });
      save();
      renderAccounting();
      voiceState.step = null;
      voiceState.movement = null;
      return `Gasto registrado por ${money(movement.amount)}.`;
    }
    voiceState.step = null;
    voiceState.movement = null;
    return "Cancelé el gasto.";
  }

  return answer(text);
}

$("#chatForm").onsubmit = (event) => {
  event.preventDefault();
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text) return;
  addMessage(text, "user");
  input.value = "";
  setTimeout(() => {
    const reply = processMessage(text);
    addMessage(reply);
    speak(reply);
  }, 200);
};

function renderProducts() {
  const list = $("#productList");
  list.innerHTML = "";
  if (!store.products.length) {
    list.innerHTML = '<div class="item"><span>Aún no hay productos.</span></div>';
    return;
  }
  store.products.forEach((product) => {
    const item = document.createElement("article");
    item.className = "item";
    item.innerHTML = `<div><strong>${escapeHTML(product.name)}</strong><span>${money(product.price)} · Stock ${product.stock}</span></div>
      <button type="button" data-delete="${product.id}" aria-label="Eliminar ${escapeHTML(product.name)}">Eliminar</button>`;
    list.append(item);
  });
  list.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => {
      store.products = store.products.filter((product) => product.id !== button.dataset.delete);
      save();
      renderProducts();
      toast("Producto eliminado");
    });
  });
}

function escapeHTML(text) {
  const element = document.createElement("span");
  element.textContent = text;
  return element.innerHTML;
}

$("#productForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  store.products.push({
    id: crypto.randomUUID(),
    name: data.get("name").trim(),
    price: Number(data.get("price")),
    stock: Number(data.get("stock")),
    description: data.get("description").trim()
  });
  save();
  event.currentTarget.reset();
  renderProducts();
  toast("Producto guardado");
});

function renderAccounting() {
  const income = store.movements.filter((item) => item.type === "income").reduce((total, item) => total + item.amount, 0);
  const expenses = store.movements.filter((item) => item.type === "expense").reduce((total, item) => total + item.amount, 0);
  $("#income").textContent = money(income);
  $("#expenses").textContent = money(expenses);
  $("#profit").textContent = money(income - expenses);

  const list = $("#movementList");
  list.innerHTML = "";
  [...store.movements].reverse().forEach((movement) => {
    const item = document.createElement("article");
    item.className = "item";
    const title = movement.type === "income" ? "Ingreso" : "Gasto";
    item.innerHTML = `<div><strong>${title}: ${money(movement.amount)}</strong><span>${escapeHTML(movement.concept)} · ${movement.date}</span></div>
      <button type="button" data-delete="${movement.id}" aria-label="Eliminar movimiento">Eliminar</button>`;
    list.append(item);
  });
  list.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => {
      store.movements = store.movements.filter((movement) => movement.id !== button.dataset.delete);
      save();
      renderAccounting();
      toast("Movimiento eliminado");
    });
  });
}

$("#movementForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  store.movements.push({
    id: crypto.randomUUID(),
    type: data.get("type"),
    amount: Number(data.get("amount")),
    concept: data.get("concept").trim(),
    date: new Date().toLocaleDateString("es-CO")
  });
  save();
  event.currentTarget.reset();
  renderAccounting();
  toast("Movimiento registrado");
});

$("#instructionsInput").value = store.instructions;

$("#instructionsForm").addEventListener("submit", (event) => {
  event.preventDefault();
  store.instructions = $("#instructionsInput").value.trim();
  save();
  toast("Instrucciones guardadas en este teléfono");
});

function renderExamples() {
  const list = $("#exampleList");
  list.replaceChildren();
  store.examples.forEach((example, index) => {
    const item = document.createElement("article");
    item.className = "item";
    const content = document.createElement("div");
    const question = document.createElement("strong");
    question.textContent = `Si dicen: ${example.question}`;
    const response = document.createElement("span");
    response.textContent = `Jarvis: ${example.response}`;
    content.append(question, response);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Eliminar";
    remove.setAttribute("aria-label", `Eliminar ejemplo ${example.question}`);
    remove.addEventListener("click", () => {
      store.examples.splice(index, 1);
      save();
      renderExamples();
      toast("Ejemplo eliminado");
    });
    item.append(content, remove);
    list.append(item);
  });
}

$("#exampleForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  store.examples.push({
    question: data.get("question").trim(),
    response: data.get("response").trim()
  });
  save();
  event.currentTarget.reset();
  renderExamples();
  toast("Ejemplo guardado para próximas conversaciones");
});

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const voiceButton = $("#voiceButton");
let recognition = null;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "es-DO";
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    voiceButton.classList.add("listening");
    voiceButton.textContent = "🎤 Escuchando...";
  };

  recognition.onend = () => {
    voiceButton.classList.remove("listening");
    voiceButton.textContent = "🎤 Hablar";
  };

  recognition.onerror = (event) => {
    const reply = event.error === "not-allowed"
      ? "Permite el micrófono para usar la voz."
      : "No pude escuchar. Intenta otra vez.";
    addMessage(reply);
    speak(reply);
  };

  recognition.onresult = (event) => {
    const text = event.results[0][0].transcript.trim();
    addMessage(text, "user");
    const reply = processMessage(text);
    addMessage(reply);
    speak(reply);
  };

  voiceButton.addEventListener("click", () => {
    try {
      recognition.start();
    } catch {
      recognition.stop();
    }
  });
} else {
  voiceButton.addEventListener("click", () => {
    const reply = "Este navegador no admite reconocimiento de voz. Puedes escribir aquí.";
    addMessage(reply);
  });
}

let installPrompt;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  $("#installButton").hidden = false;
});

$("#installButton").addEventListener("click", async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  $("#installButton").hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

addMessage("Hola, soy Jarvis. Pregúntame por productos o contabilidad.");
renderProducts();
renderAccounting();
renderExamples();
