import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://uxarjcibojkgskaixwde.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_X1r7uY3X344vdt5WGE7npw_BdyELyTL";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const authSection = document.querySelector("#auth");
const appSection = document.querySelector("#app");
const messagesBox = document.querySelector("#messages");
const statusBox = document.querySelector("#status");
const sendButton = document.querySelector("#send");

let conversation = [];

// 🟢 PERSONALIDAD: amigo, hermano, sin marcas, sin obligar a contar nada
const SISTEMA = `
Eres un amigo, como un hermano. Habla natural, relajado, dominicano. Puedes contar chistes, comentar, dar consejos cuando sea necesario, conversar tranquilamente. Pero nunca obligues a la persona a que te cuente nada. Si la persona quiere contar algo, escúchalo, pero si no, simplemente sigue conversando normal, como un compa. No seas formal para nada. Olvídate de cualquier nombre de marca, solo conversa como una persona más.
`;

function showSignedIn(signedIn) {
  authSection.hidden = signedIn;
  appSection.hidden = !signedIn;
}

function addMessage(role, content) {
  const line = document.createElement("p");
  line.className = role;
  line.textContent = `${role === "user" ? "Tú" : "IA"}: ${content}`;
  messagesBox.append(line);
}

async function loadMemory() {
  const { data, error } = await supabase
    .from("memorias")
    .select("rol, contenido")
    .in("rol", ["usuario", "jarvis"])
    .order("id", { ascending: false })
    .limit(40);

  if (error) {
    statusBox.textContent = "No se pudo cargar la memoria: " + error.message;
    return;
  }

  conversation = data.reverse().map((m) => ({
    role: m.rol === "usuario" ? "user" : "assistant",
    content: m.contenido,
  }));
  messagesBox.replaceChildren();
  conversation.forEach((m) => addMessage(m.role, m.content));
}

async function saveMemory(prompt, reply) {
  const { error } = await supabase.from("memorias").insert([
    { rol: "usuario", contenido: prompt },
    { rol: "jarvis", contenido: reply },
  ]);
  if (error) statusBox.textContent = "No se pudo guardar: " + error.message;
}

document.querySelector("#auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  statusBox.textContent = "Comprobando acceso…";

  const email = document.querySelector("#email").value.trim();
  const password = document.querySelector("#password").value;

  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    statusBox.textContent = "No se pudo iniciar sesión. Revisa tus datos.";
    return;
  }

  showSignedIn(true);
  statusBox.textContent = "";
  await loadMemory();
});

document.querySelector("#logout").addEventListener("click", async () => {
  await supabase.auth.signOut();
  conversation = [];
  messagesBox.replaceChildren();
  showSignedIn(false);
  statusBox.textContent = "Sesión cerrada.";
});

document.querySelector("#chat-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const promptInput = document.querySelector("#prompt");
  const prompt = promptInput.value.trim();
  if (!prompt || sendButton.disabled) return;

  conversation.push({ role: "user", content: prompt });
  addMessage("user", prompt);
  promptInput.value = "";
  sendButton.disabled = true;
  statusBox.textContent = "Pensando…";

  try {
    const { data, error } = await supabase.functions.invoke("gemini-chat", {
      body: { 
        messages: [
          { role: "system", content: SISTEMA },
          ...conversation.slice(-40)
        ]
      },
    });

    if (error) throw error;
    if (typeof data?.reply !== "string") throw new Error("Respuesta inválida.");

    conversation.push({ role: "assistant", content: data.reply });
    addMessage("assistant", data.reply);
    statusBox.textContent = "";
    await saveMemory(prompt, data.reply);
  } catch (err) {
    conversation.pop();
    statusBox.textContent = "No se pudo conectar con la IA.";
    console.error(err);
  } finally {
    sendButton.disabled = false;
  }
});

const { data: { session } } = await supabase.auth.getSession();
showSignedIn(Boolean(session));
if (session) await loadMemory();
