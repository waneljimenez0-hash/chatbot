const firebaseConfig = {
  apiKey: "AIzaSyDdHk22BxV7B5yw-XKue0E1QEhlyo_PpzU",
  authDomain: "jarvis-e9d44.firebaseapp.com",
  projectId: "jarvis-e9d44",
  storageBucket: "jarvis-e9d44.firebasestorage.app",
  messagingSenderId: "556893034604",
  appId: "1:556893034604:web:9f001ad37184023c3e2049"
};
firebase.initializeApp(firebaseConfig);
const col = firebase.firestore().collection("jarvis_memoria");

window.JarvisMemoria = {
  async guardar(rol, texto) {
    try {
      await col.add({
        rol, texto,
        fecha: firebase.firestore.FieldValue.serverTimestamp()
      });
    } catch (e) { console.error("Error guardando:", e); }
  },
  async cargar(n = 50) {
    try {
      const s = await col.orderBy("fecha", "desc").limit(n).get();
      return s.docs.map(d => d.data()).reverse();
    } catch (e) { console.error("Error cargando:", e); return []; }
  }
};