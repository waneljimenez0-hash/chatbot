import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://uxarjcibojkgskaixwde.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_X1r7uY3X344vdt5WGE7npw_BdyELyTL";

const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  },
);

const authSection = document.querySelector("#auth");
const appSection = document.querySelector("#app");
const messagesBox = document.querySelector("#messages");
const statusBox = document.querySelector("#status");
const sendButton = document.querySelector("#send");

let conversation = [];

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
  if (!prompt) return;

  conversation.push({ role: "user", content: prompt });
  addMessage("user", prompt);
  promptInput.value = "";
  sendButton.disabled = true;
  statusBox.textContent = "La IA está pensando…";

  try {
    const { data, error } = await supabase.functions.invoke("ai-chat", {
      body: { messages: conversation },
    });

    if (error) throw error;
    if (typeof data?.reply !== "string") throw new Error("Respuesta inválida.");

    conversation.push({ role: "assistant", content: data.reply });
    addMessage("assistant", data.reply);
    statusBox.textContent = "";
  } catch (err) {
    conversation.pop();
    statusBox.textContent = "No se pudo conectar con la IA. Verifica que la función 'ai-chat' esté creada en Supabase.";
    console.error(err);
  } finally {
    sendButton.disabled = false;
  }
});

showSignedIn(false);
