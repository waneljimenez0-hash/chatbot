
// ======================================
// JARVIS - CONEXIÓN FIREBASE EN LA NUBE
// Proyecto: jarvis-e9d44
// ======================================

const firebaseConfig = {
  apiKey: "AIzaSyDdHk22BxV7B5yw-XKue0E1QEhlyo_PpzU",
  authDomain: "jarvis-e9d44.firebaseapp.com",
  projectId: "jarvis-e9d44",
  storageBucket: "jarvis-e9d44.firebasestorage.app",
  messagingSenderId: "556893034604",
  appId: "1:556893034604:web:9f001ad37184023c3e2049"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const db = firebase.firestore();
const auth = firebase.auth();

// Mantener autenticación anónima
const firebaseReady = auth.signInAnonymously()
  .then(() => {
    console.log("JARVIS conectado a Firebase");
  })
  .catch((error) => {
    console.error("Error Firebase:", error);
    throw error;
  });
