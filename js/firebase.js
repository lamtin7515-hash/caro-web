
// Initialize Firebase services and sign the player in anonymously.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyDfEkCx_5bPMfB3647fqWxzYvd_w7pW200",
  authDomain: "caro20x20-online.firebaseapp.com",
  databaseURL: "https://caro20x20-online-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "caro20x20-online",
  storageBucket: "caro20x20-online.firebasestorage.app",
  messagingSenderId: "135734946768",
  appId: "1:135734946768:web:849bd4ec421b8d21eae7d5",
  measurementId: "G-2YX4NKXLER"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);

const authReady = new Promise((resolve, reject) => {
  let unsubscribe = null;
  let signInStarted = false;

  const stopListening = () => {
    if (unsubscribe) unsubscribe();
  };

  unsubscribe = onAuthStateChanged(
    auth,
    async (user) => {
      if (user) {
        stopListening();
        resolve(user);
        return;
      }

      if (signInStarted) return;
      signInStarted = true;

      try {
        await signInAnonymously(auth);
      } catch (error) {
        stopListening();
        reject(error);
      }
    },
    (error) => {
      stopListening();
      reject(error);
    }
  );
});

const firebaseServices = Object.freeze({
  app,
  auth,
  database,
  authReady
});

window.CaroFirebase = firebaseServices;

authReady
  .then((user) => {
    console.info("[Firebase] Anonymous authentication ready.", user.uid);
  })
  .catch((error) => {
    console.error("[Firebase] Anonymous authentication failed:", error);
  });

export { app, auth, database, authReady };
