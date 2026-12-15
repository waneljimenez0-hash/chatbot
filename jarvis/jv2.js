/* Listas */
function fillList(listId, items, empty, row) {
  const list = $(listId); list.replaceChildren(); list.classList.toggle("empty", !items.length);
  if (!items.length) { list.textContent = empty; return; }
  items.forEach(it => {
    const [title, detail, amount] = row(it);
    const item = document.createElement("div"); item.className = "ji-item";
    const info = document.createElement("div"), t = document.createElement("strong");
    t.textContent = title; info.append(t);
    if (detail) { const s = document.createElement("small"); s.textContent = detail; info.append(s); }
    item.append(info);
    if (amount) { const a = document.createElement("b"); a.textContent = amount; item.append(a); }
    const d = document.createElement("button"); d.type = "button"; d.className = "ji-del"; d.textContent = "Borrar"; d.dataset.id = it.id;
    item.append(d); list.append(item);
  });
}
function renderProducts() {
  $("productCount").textContent = products.length + " productos";
  $("stockValue").textContent = money(products.reduce((s, p) => s + p.qty * p.cost, 0));
  $("stockUnits").textContent = products.reduce((s, p) => s + p.qty, 0);
  fillList("productList", products, "Todavía no hay productos registrados.", p => [p.name, `${p.qty} unidades · costo ${money(p.cost)}`]);
}
function renderMovements() {
  const sum = t => movements.filter(m => m.type === t).reduce((s, m) => s + m.amount, 0);
  $("incomeTotal").textContent = money(sum("ingreso")); $("expenseTotal").textContent = money(sum("gasto"));
  $("balanceTotal").textContent = money(sum("ingreso") - sum("gasto"));
  fillList("movementList", movements.slice().reverse(), "Todavía no hay movimientos.",
    m => [m.desc, (m.type === "ingreso" ? "Ingreso" : "Gasto") + " · " + new Date(m.date).toLocaleString("es-DO"), (m.type === "gasto" ? "− " : "+ ") + money(m.amount)]);
}
function renderMemories() { fillList("memoryList", memories, "No hay recuerdos guardados.", m => [m.text]); }

$("productForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = $("productName").value.trim(), qty = Math.trunc(Number($("productQty").value)), cost = Number($("productCost").value);
  if (!name || !(qty >= 0) || !(cost >= 0)) return toast("Revisa los datos del producto.");
  products.push({ id: uid(), name, qty, cost }); write("jarvis-products", products);
  e.target.reset(); renderProducts(); toast("Producto guardado.");
});
$("productList").addEventListener("click", e => {
  const i = e.target.dataset.id; if (!i) return;
  products = products.filter(p => p.id !== i); write("jarvis-products", products); renderProducts();
});
$("movementForm").addEventListener("submit", e => {
  e.preventDefault();
  const desc = $("movementDesc").value.trim(), amount = Number($("movementAmount").value);
  if (!desc || !(amount > 0)) return toast("Escribe una descripción y un monto válido.");
  movements.push({ id: uid(), type: $("movementType").value, desc, amount, date: Date.now() }); write("jarvis-movements", movements);
  e.target.reset(); renderMovements(); toast("Movimiento registrado.");
});
$("movementList").addEventListener("click", e => {
  const i = e.target.dataset.id; if (!i) return;
  movements = movements.filter(m => m.id !== i); write("jarvis-movements", movements); renderMovements();
});
$("memoryForm").addEventListener("submit", async e => {
  e.preventDefault();
  const text = $("memoryInput").value.trim(); if (!text) return;
  e.target.reset();
  toast((await saveMemory(text)) ? "Guardado en la nube." : "Guardado en este teléfono.");
});
$("memoryList").addEventListener("click", e => {
  const i = e.target.dataset.id; if (!i) return;
  memories = memories.filter(m => m.id !== i); write("jarvis-memories", memories); renderMemories();
  if (db) db.collection("users").doc(userId).collection("memories").doc(i).delete().catch(console.warn);
});

/* Inicio de sesión con la clave de Gemini */
function showLogin(msg = "") {
  $("loginErr").textContent = msg; $("login").hidden = false;
  setTimeout(() => $("loginKey").focus(), 60);
}
$("loginForm").addEventListener("submit", e => {
  e.preventDefault();
  const v = $("loginKey").value.replace(/\s+/g, "");
  if (v.length < 20) { $("loginErr").textContent = "Esa clave está incompleta, jefe."; return; }
  try { localStorage.setItem("jarvis-gemini-key", v); }
  catch { $("loginErr").textContent = "No pude guardar la clave en este navegador."; return; }
  $("loginKey").value = ""; $("login").hidden = true; refreshStatus(); toast("Bienvenido, jefe.");
});
$("logoutBtn").addEventListener("click", () => {
  try { localStorage.removeItem("jarvis-gemini-key"); } catch {}
  refreshStatus(); showLogin();
});

/* Controles */
document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
$("sendBtn").addEventListener("click", () => sendMessage($("messageInput").value));
$("messageInput").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer: coarse)").matches) { e.preventDefault(); sendMessage(e.target.value); }
});
$("clearChat").addEventListener("click", async () => {
  if (!confirm("¿Borrar todo el historial del chat, incluida la nube?")) return;
  history = []; write("jarvis-history", history); restoreChat();
  if (db) {
    try {
      for (;;) {
        const snap = await chatRef().limit(400).get();
        if (snap.empty) break;
        const batch = db.batch(); snap.docs.forEach(d => batch.delete(d.ref)); await batch.commit();
      }
    } catch (err) { console.warn(err); return toast("Se borró aquí; la nube no respondió."); }
  }
  toast("Historial borrado.");
});

/* Arranque */
restoreChat(); renderProducts(); renderMovements(); renderMemories(); refreshStatus(); setupVoice(); initFirebase();
if (!getKey()) showLogin();
setVer("Versión 7 · lista ✔");