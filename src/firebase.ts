
import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";
import { getAuth } from "firebase/auth";
const firebaseConfig = {
  apiKey: "AIzaSyBL8C2M_bndE9Q3byK2ERXIeT0wmKlbWio",
  authDomain: "airqualityrobot-75463.firebaseapp.com",
  databaseURL: "https://airqualityrobot-75463-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "airqualityrobot-75463",
  storageBucket: "airqualityrobot-75463.firebasestorage.app",
  messagingSenderId: "465847385281",
  appId: "1:465847385281:web:49ccd568dfed958769e840"
};

const app = initializeApp(firebaseConfig);

export const database = getDatabase(app);
export const auth = getAuth(app);