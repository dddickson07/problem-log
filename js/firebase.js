// Firebase setup: sign-in and the Firestore handle. The SDK is loaded on demand so that
// preview mode works without network access.
import { FIREBASE, FIREBASE_SDK, OWNER_EMAIL, PREVIEW } from "./config.js";

let auth = null;
let db = null;
let authMod = null;
let fsMod = null;

export async function initFirebase() {
  if (PREVIEW) return;
  const [{ initializeApp }, authModule, firestoreModule] = await Promise.all([
    import(`${FIREBASE_SDK}/firebase-app.js`),
    import(`${FIREBASE_SDK}/firebase-auth.js`),
    import(`${FIREBASE_SDK}/firebase-firestore.js`),
  ]);
  const app = initializeApp(FIREBASE);
  authMod = authModule;
  auth = authModule.getAuth(app);
  fsMod = firestoreModule;
  db = firestoreModule.getFirestore(app);
}

/** Calls back with { state: "signed-out" | "wrong-account" | "owner", user }. */
export function watchUser(callback) {
  if (PREVIEW) {
    callback({ state: "owner", user: { email: OWNER_EMAIL, displayName: "Preview" } });
    return () => {};
  }
  return authMod.onAuthStateChanged(auth, (user) => {
    if (!user) callback({ state: "signed-out", user: null });
    else if (user.email === OWNER_EMAIL && user.emailVerified) callback({ state: "owner", user });
    else callback({ state: "wrong-account", user });
  });
}

export async function signIn() {
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ login_hint: OWNER_EMAIL, prompt: "select_account" });
  await authMod.signInWithPopup(auth, provider);
}

export async function signOut() {
  if (PREVIEW) return;
  await authMod.signOut(auth);
}

/** The Firestore instance and the SDK's functions (collection, doc, getDocs, ...). */
export function firestore() {
  return { db, fs: fsMod };
}
