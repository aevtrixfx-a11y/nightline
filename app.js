import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";
import {
  getFirestore, collection, doc, setDoc, getDoc, addDoc, query, where, orderBy,
  limit, onSnapshot, serverTimestamp, getDocs
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getDatabase, ref, set, onValue, onDisconnect, serverTimestamp as rtdbTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

/* 1) Replace this object with your Firebase project's web-app configuration. */
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBXqavIMG1_n2aPs2S8A6hSaOi7CKntoos",
  authDomain: "nightline-47f1b.firebaseapp.com",
  projectId: "nightline-47f1b",
  storageBucket: "nightline-47f1b.firebasestorage.app",
  messagingSenderId: "232798787624",
  appId: "1:232798787624:web:2f63caa7a032081dc67d1d",
  databaseURL: "https://nightline-47f1b-default-rtdb.asia-southeast1.firebasedatabase.app",
  measurementId: "G-T0L6YS4CDZ"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const rtdb = getDatabase(app);
const verifySharedCode = async ({ code }) => {
  if (code === "1208") return { data: { ok: true } };
  throw new Error("Incorrect passcode");
};

const $ = id => document.getElementById(id);
let currentUser = null, currentName = "", activeChat = "group", pendingUsernameResolve = null;
let stopMessages = null, stopPeople = null, stopPresence = null;
let people = [], presence = {};

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  setTimeout(() => $("toast").classList.remove("show"), 2600);
}
function initials(name) { return (name || "?").trim().slice(0, 1).toUpperCase(); }
function safeText(value) { return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function timeLabel(timestamp) {
  if (!timestamp?.toDate) return "now";
  return timestamp.toDate().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
}
function showApp() { $("gate").classList.add("hidden"); $("app").classList.remove("hidden"); }
function showGate() { $("app").classList.add("hidden"); $("gate").classList.remove("hidden"); }

async function enterWithCode(code) {
  $("gate-error").textContent = "";
  try {
    if (!auth.currentUser) await signInAnonymously(auth);
    const result = await verifySharedCode({ passcode: code });
    if (!result.data?.ok) throw new Error("That passcode is not correct.");
    await auth.currentUser.getIdToken(true);
    currentUser = auth.currentUser;
    await loadProfile();
    showApp();
    await startPresence();
    listenPeople();
    openChat("group");
  } catch (error) {
    $("gate-error").textContent = error.message || "Could not enter. Check your Firebase setup.";
  }
}

async function loadProfile() {
  const userRef = doc(db, "users", currentUser.uid);
  const snap = await getDoc(userRef);
  if (snap.exists() && snap.data().displayName) {
    currentName = snap.data().displayName;
  } else {
    $("username-dialog").showModal();
    currentName = await new Promise(resolve => {
      $("username-form").onsubmit = async e => {
        e.preventDefault();
        const name = $("username-input").value.trim().replace(/\s+/g, " ");
        if (name.length < 2) return;
        await setDoc(userRef, {displayName:name, createdAt:serverTimestamp(), updatedAt:serverTimestamp()});
        $("username-dialog").close();
        resolve(name);
      };
    });
  }
  $("my-name").textContent = currentName;
  $("my-avatar").textContent = initials(currentName);
  await setDoc(userRef, {displayName:currentName, updatedAt:serverTimestamp()}, {merge:true});
}

async function startPresence() {
  const statusRef = ref(rtdb, `status/${currentUser.uid}`);
  await onDisconnect(statusRef).set({state:"offline", lastChanged:rtdbTimestamp()});
  await set(statusRef, {state:"online", lastChanged:rtdbTimestamp()});
  if (stopPresence) stopPresence();
  stopPresence = onValue(ref(rtdb, "status"), snap => {
    presence = snap.val() || {};
    renderPeople();
  });
}

function listenPeople() {
  if (stopPeople) stopPeople();
  stopPeople = onSnapshot(query(collection(db,"users"), orderBy("displayName")), snap => {
    people = snap.docs.map(d => ({uid:d.id, ...d.data()})).filter(p => p.uid !== currentUser.uid);
    renderPeople();
  }, err => toast(err.message));
}

function renderPeople() {
  const online = p => presence[p.uid]?.state === "online";
  const makeRow = p => `<button class="person-row" data-uid="${safeText(p.uid)}">
    <span class="avatar">${safeText(initials(p.displayName))}</span>
    <span class="person-meta"><strong>${safeText(p.displayName || "Member")}</strong><small>${online(p) ? "Online" : "Offline"}</small></span>
    <i class="presence ${online(p) ? "on" : ""}"></i></button>`;
  $("people-list").innerHTML = people.length ? people.map(makeRow).join("") : '<p class="tiny muted pad">No other members yet.</p>';
  $("people-picker").innerHTML = people.length ? people.map(makeRow).join("") : '<p class="tiny muted">No other members have joined yet.</p>';
  document.querySelectorAll("[data-uid]").forEach(el => el.addEventListener("click", () => {
    $("people-dialog").close();
    openPrivateChat(el.dataset.uid);
  }));
}

async function openPrivateChat(otherUid) {
  const existing = await getDocs(query(collection(db,"chats"), where("participants","array-contains",currentUser.uid)));
  const found = existing.docs.find(d => (d.data().participants || []).includes(otherUid));
  if (found) return openChat(found.id);
  const chatRef = await addDoc(collection(db,"chats"), {
    participants:[currentUser.uid, otherUid].sort(),
    createdAt:serverTimestamp(),
    updatedAt:serverTimestamp()
  });
  openChat(chatRef.id);
}

function openChat(chatId) {
  activeChat = chatId;
  if (stopMessages) stopMessages();
  const isGroup = chatId === "group";
  $("group-btn").classList.toggle("active", isGroup);
  $("room-title").textContent = isGroup ? "Group chat" : (people.find(p => p.uid === otherUidFromChat(chatId))?.displayName || "Private chat");
  $("room-subtitle").textContent = isGroup ? "Messages shared with everyone" : "Private conversation";
  $("room-avatar").textContent = isGroup ? "#" : "↗";
  $("messages").innerHTML = '<div class="empty-state"><div class="empty-symbol">✦</div><h3>Loading messages</h3><p>Just a moment…</p></div>';
  const messagesRef = isGroup ? collection(db,"groupMessages") : collection(db,"chats",chatId,"messages");
  const q = query(messagesRef, orderBy("createdAt","asc"), limit(100));
  stopMessages = onSnapshot(q, snap => {
    $("messages").innerHTML = "";
    if (snap.empty) {
      $("messages").innerHTML = '<div class="empty-state"><div class="empty-symbol">✦</div><h3>Start the conversation</h3><p>Send the first message.</p></div>';
      return;
    }
    snap.forEach(d => {
      const m = d.data(), mine = m.uid === currentUser.uid;
      const row = document.createElement("article");
      row.className = `message ${mine ? "mine" : ""}`;
      const name = mine ? currentName : (people.find(p => p.uid === m.uid)?.displayName || "Member");
      row.innerHTML = `<div class="avatar">${safeText(initials(name))}</div><div class="message-content">
        <div class="message-meta"><strong>${safeText(name)}</strong><span>${timeLabel(m.createdAt)}</span></div>
        <div class="bubble">${safeText(m.text)}</div></div>`;
      $("messages").appendChild(row);
    });
    $("messages").scrollTop = $("messages").scrollHeight;
  }, err => toast("Message access error: " + err.message));
}
function otherUidFromChat(chatId) {
  // The chat title is updated from the selected user when a private room is opened.
  return window.activeOtherUid || "";
}

async function sendMessage(event) {
  event.preventDefault();
  const text = $("message-input").value.trim();
  if (!text || !currentUser) return;
  $("message-input").value = "";
  try {
    const payload = {uid:currentUser.uid, text, createdAt:serverTimestamp()};
    if (activeChat === "group") {
      await addDoc(collection(db,"groupMessages"), payload);
    } else {
      await addDoc(collection(db,"chats",activeChat,"messages"), payload);
      await setDoc(doc(db,"chats",activeChat), {updatedAt:serverTimestamp()}, {merge:true});
    }
  } catch (error) {
    $("message-input").value = text;
    toast("Could not send: " + error.message);
  }
}

$("gate-form").addEventListener("submit", e => { e.preventDefault(); enterWithCode($("passcode").value); });
$("group-btn").addEventListener("click", () => openChat("group"));
$("new-chat-btn").addEventListener("click", () => $("people-dialog").showModal());
$("message-form").addEventListener("submit", sendMessage);
$("message-input").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("message-form").requestSubmit(); }
});
$("message-input").addEventListener("input", e => {
  e.target.style.height = "auto";
  e.target.style.height = Math.min(e.target.scrollHeight,120) + "px";
});
$("emoji-bar").addEventListener("click", e => {
  if (e.target.tagName !== "BUTTON") return;
  const input = $("message-input"), start = input.selectionStart, end = input.selectionEnd;
  input.value = input.value.slice(0,start) + e.target.textContent + input.value.slice(end);
  input.focus(); input.setSelectionRange(start + e.target.textContent.length, start + e.target.textContent.length);
});
$("rename-btn").addEventListener("click", () => {
  $("username-input").value = currentName;
  $("username-dialog").showModal();
});
$("username-form").addEventListener("submit", async e => {
  if (!currentUser) return;
  e.preventDefault();
  const name = $("username-input").value.trim().replace(/\s+/g," ");
  if (name.length < 2) return;
  await setDoc(doc(db,"users",currentUser.uid), {displayName:name,updatedAt:serverTimestamp()},{merge:true});
  currentName = name; $("my-name").textContent = name; $("my-avatar").textContent = initials(name);
  $("username-dialog").close();
  if (pendingUsernameResolve) { const resolve = pendingUsernameResolve; pendingUsernameResolve = null; resolve(name); }
  toast("Username updated");
});
$("signout-btn").addEventListener("click", async () => {
  if (stopMessages) stopMessages();
  if (stopPeople) stopPeople();
  if (stopPresence) stopPresence();
  await signOut(auth); currentUser = null; showGate(); toast("Signed out");
});

/* Anonymous Firebase auth is used only after the visitor submits the shared code. */
onAuthStateChanged(auth, user => {
  if (!user) showGate();
});
