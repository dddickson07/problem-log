// Public Firebase settings. Safe to publish: access is controlled by firestore.rules,
// not by keeping these values secret.
export const OWNER_EMAIL = "dddickson@college.harvard.edu";

export const FIREBASE = {
  apiKey: "AIzaSyC35LH5a-Sj_bPlqHiNs6Y1HgqbiLOAtVA",
  authDomain: "problem-log-723c8.firebaseapp.com",
  projectId: "problem-log-723c8",
  appId: "1:627357718890:web:8d7a600db64c93ae072d13",
};

export const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/12.19.0";

// Preview mode renders the app with no sign-in and no data, for local design checks.
// It only works from a local file or localhost; the live site always requires sign-in.
export const PREVIEW =
  (location.protocol === "file:" || location.hostname === "localhost" || location.hostname === "127.0.0.1") &&
  new URLSearchParams(location.search).has("preview");

export const SECTIONS = {
  practical: "Practical",
  algorithms: "Algorithms",
  probability: "Probability",
};
