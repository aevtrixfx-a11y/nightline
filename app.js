
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  getDocs,
  deleteDoc,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import {
  getDatabase,
  ref,
  set,
  onValue,
  onDisconnect,
  remove,
  serverTimestamp as rtdbTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

// FIREBASE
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

const $ = id => document.getElementById(id);

let currentUser = null;
let currentName = "";
let activeChat = "group";
let pendingUsernameResolve = null;

let stopMessages = null;
let stopPeople = null;
let stopPresence = null;

let people = [];
let presence = {};

let profileMenu = null;
let holdTimer = null;
let suppressProfileClick = false;
let entering = false;

// =====================================
// HELPERS
// =====================================

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => {
    $("toast").classList.remove("show");
  }, 2600);
}

function initials(name) {
  return (name || "?").trim().slice(0, 1).toUpperCase();
}

function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function timeLabel(timestamp) {
  if (!timestamp?.toDate) return "now";

  return timestamp.toDate().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function showApp() {
  $("gate").classList.add("hidden");
  $("app").classList.remove("hidden");
}

function showGate() {
  $("app").classList.add("hidden");
  $("gate").classList.remove("hidden");
}

function selectedPerson() {
  return people.find(p => p.uid === window.activeOtherUid);
}

// =====================================
// PROFILE HOLD-TO-DELETE MENU
// =====================================

function openProfileMenu() {
  if (!profileMenu) return;

  profileMenu.classList.remove("hidden");
  profileMenu.setAttribute("aria-hidden", "false");
}

function closeProfileMenu() {
  if (!profileMenu) return;

  profileMenu.classList.add("hidden");
  profileMenu.setAttribute("aria-hidden", "true");
}


function installDeleteControls() {
  const profile = $("profile");

  if (!profile) return;

  if (!profileMenu) {
    profileMenu = document.createElement("div");
    profileMenu.id = "profile-menu";
    profileMenu.className = "profile-menu hidden";
    profileMenu.setAttribute("role", "menu");
    profileMenu.setAttribute("aria-hidden", "true");

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "profile-delete-option";
    deleteButton.textContent = "Delete my profile";
    deleteButton.setAttribute("role", "menuitem");

    deleteButton.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();

      closeProfileMenu();
      deleteMyProfile();
    });

    profileMenu.appendChild(deleteButton);
    profile.appendChild(profileMenu);

    profileMenu.addEventListener("pointerdown", event => {
      event.stopPropagation();
    });

    profileMenu.addEventListener("click", event => {
      event.stopPropagation();
    });

    // CLOSE WHEN CLICKING OUTSIDE
    document.addEventListener("pointerdown", event => {
      if (!profile.contains(event.target)) {
        closeProfileMenu();
      }
    });

    // CLOSE WITH ESCAPE
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        closeProfileMenu();
      }
    });

    // HOLD PROFILE FOR 600MS
    profile.addEventListener("pointerdown", event => {
    if (
  event.target.closest("button") &&
  !event.target.closest("#my-avatar")
) return;

      if (event.pointerType === "mouse" && event.button !== 0) {
        return;
      }

      clearTimeout(holdTimer);
      suppressProfileClick = false;

      holdTimer = setTimeout(() => {
        suppressProfileClick = true;
        openProfileMenu();

        if (event.pointerType === "touch" && navigator.vibrate) {
          navigator.vibrate(25);
        }
      }, 600);
    });

    const cancelHold = () => {
      clearTimeout(holdTimer);
    };

    profile.addEventListener("pointerup", cancelHold);
    profile.addEventListener("pointercancel", cancelHold);
    profile.addEventListener("pointerleave", cancelHold);

    // PREVENT CLICK AFTER LONG PRESS
    profile.addEventListener("click", event => {
      if (suppressProfileClick) {
        event.preventDefault();
        event.stopPropagation();
        suppressProfileClick = false;
      }
    }, true);

    profile.addEventListener("contextmenu", event => {
      event.preventDefault();
    });
  }

  // EXISTING DELETE CHAT BUTTON
  if (!$("delete-chat-btn")) {
    const chatButton = document.createElement("button");

    chatButton.id = "delete-chat-btn";
    chatButton.type = "button";
    chatButton.textContent = "Delete chat";

    $("room-title").insertAdjacentElement("afterend", chatButton);

    chatButton.addEventListener("click", deletePrivateChat);
  }
}


// =====================================
// ENTER WITH PASSCODE
// =====================================

async function enterWithCode(code) {
  if (entering) return;

  $("gate-error").textContent = "";

  if (String(code).trim() !== "1208") {
    $("gate-error").textContent = "Incorrect passcode";
    return;
  }

  entering = true;

  const enterButton = $("gate-form").querySelector(
    'button[type="submit"]'
  );

  if (enterButton) {
    enterButton.disabled = true;
    enterButton.textContent = "Entering...";
  }

  try {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }

    currentUser = auth.currentUser;

    await loadProfile();

    showApp();
    installDeleteControls();

    listenPeople();
    openChat("group");

    startPresence().catch(error => {
      console.error("PRESENCE ERROR:", error);
    });

  } catch (error) {
    console.error("NIGHTLINE ERROR:", error);

    $("gate-error").textContent =
      error.message || "Could not enter. Check Firebase setup.";

  } finally {
    entering = false;

    if (enterButton) {
      enterButton.disabled = false;
      enterButton.innerHTML = 'Enter <span>→</span>';
    }
  }
}

// =====================================
// LOAD PROFILE
// =====================================

async function loadProfile() {
  const userRef = doc(db, "users", currentUser.uid);
  const snap = await getDoc(userRef);

  if (snap.exists() && snap.data().displayName) {
    currentName = snap.data().displayName;
  } else {
    $("username-dialog").showModal();

    currentName = await new Promise(resolve => {
      pendingUsernameResolve = resolve;
    });
  }

  $("my-name").textContent = currentName;
  $("my-avatar").textContent = initials(currentName);

  await setDoc(userRef, {
    displayName: currentName,
    updatedAt: serverTimestamp()
  }, { merge: true });
}

// =====================================
// DELETE PROFILE
// =====================================

async function deleteMyProfile() {
  if (!currentUser) return;

  const confirmed = confirm(
    "Delete your username and profile from Nightline? You will be signed out."
  );

  if (!confirmed) return;

  try {
    const uid = currentUser.uid;

    if (stopMessages) stopMessages();
    if (stopPeople) stopPeople();
    if (stopPresence) stopPresence();

    await deleteDoc(doc(db, "users", uid));

    try {
      await remove(ref(rtdb, `status/${uid}`));
    } catch (error) {
      console.warn("Presence cleanup:", error);
    }

    await signOut(auth);

    currentUser = null;
    currentName = "";
    people = [];
    presence = {};

    closeProfileMenu();
    showGate();

    toast("Your profile was deleted");

  } catch (error) {
    console.error("PROFILE DELETE ERROR:", error);
    toast("Could not delete profile: " + error.message);
  }
}

// =====================================
// DELETE PRIVATE CHAT
// =====================================

async function deletePrivateChat() {
  if (!currentUser || activeChat === "group") return;

  const chatId = activeChat;

  const confirmed = confirm(
    "Delete this entire private conversation for BOTH participants, including all messages? This cannot be undone."
  );

  if (!confirmed) return;

  const button = $("delete-chat-btn");

  button.disabled = true;
  button.textContent = "Deleting...";

  try {
    const messagesRef = collection(db, "chats", chatId, "messages");
    const messagesSnap = await getDocs(messagesRef);
    const messageDocs = messagesSnap.docs;

    for (let i = 0; i < messageDocs.length; i += 450) {
      const batch = writeBatch(db);

      messageDocs.slice(i, i + 450).forEach(messageDoc => {
        batch.delete(messageDoc.ref);
      });

      await batch.commit();
    }

    await deleteDoc(doc(db, "chats", chatId));

    if (stopMessages) {
      stopMessages();
      stopMessages = null;
    }

    window.activeOtherUid = "";
    openChat("group");

    toast("Private chat deleted");

  } catch (error) {
    console.error("DELETE CHAT ERROR:", error);
    toast("Could not delete chat: " + error.message);

  } finally {
    button.disabled = false;
    button.textContent = "Delete chat";
  }
}

// =====================================
// ONLINE STATUS
// =====================================

async function startPresence() {
  const statusRef = ref(rtdb, `status/${currentUser.uid}`);

  await onDisconnect(statusRef).set({
    state: "offline",
    lastChanged: rtdbTimestamp()
  });

  await set(statusRef, {
    state: "online",
    lastChanged: rtdbTimestamp()
  });

  if (stopPresence) stopPresence();

  stopPresence = onValue(ref(rtdb, "status"), snap => {
    presence = snap.val() || {};
    renderPeople();
    updateChatHeader();
  });
}

// =====================================
// LOAD PEOPLE
// =====================================

function listenPeople() {
  if (stopPeople) stopPeople();

  stopPeople = onSnapshot(
    query(
      collection(db, "users"),
      orderBy("displayName")
    ),

    snap => {
      people = snap.docs
        .map(d => ({
          uid: d.id,
          ...d.data()
        }))
        .filter(p => p.uid !== currentUser.uid);

      renderPeople();
      updateChatHeader();
    },

    error => toast(error.message)
  );
}

// =====================================
// RENDER PEOPLE AS AVATARS
// =====================================

function renderPeople() {
  const list = $("people-list");
  const picker = $("people-picker");

  list.innerHTML = people.length
    ? people.map(p => {
        const isOnline = presence[p.uid]?.state === "online";
        const active = p.uid === window.activeOtherUid &&
          activeChat !== "group";

        return `
          <button
            class="person-avatar-btn ${active ? "active" : ""}"
            data-uid="${safeText(p.uid)}"
            type="button"
            title="${safeText(p.displayName || "Member")}"
            aria-label="Open chat with ${safeText(p.displayName || "Member")}"
          >
            <span class="avatar">${safeText(initials(p.displayName))}</span>
            <i class="presence ${isOnline ? "on" : ""}"></i>
          </button>
        `;
      }).join("")
    : "";

  picker.innerHTML = people.length
    ? people.map(p => {
        const isOnline = presence[p.uid]?.state === "online";

        return `
          <button
            class="person-row"
            data-uid="${safeText(p.uid)}"
            type="button"
          >
            <span class="avatar">${safeText(initials(p.displayName))}</span>

            <span class="person-meta">
              <strong>${safeText(p.displayName || "Member")}</strong>
              <small>${isOnline ? "Online" : "Offline"}</small>
            </span>

            <i class="presence ${isOnline ? "on" : ""}"></i>
          </button>
        `;
      }).join("")
    : '<p class="tiny muted pad">No other members yet.</p>';

  list.querySelectorAll("[data-uid]").forEach(button => {
    button.addEventListener("click", () => {
      openPrivateChat(button.dataset.uid);
    });
  });

  picker.querySelectorAll("[data-uid]").forEach(button => {
    button.addEventListener("click", () => {
      $("people-dialog").close();
      openPrivateChat(button.dataset.uid);
    });
  });
}

// =====================================
// OPEN PRIVATE CHAT
// =====================================

async function openPrivateChat(otherUid) {
  if (!currentUser || !otherUid) return;

  try {
    const existing = await getDocs(
      query(
        collection(db, "chats"),
        where("participants", "array-contains", currentUser.uid)
      )
    );

    const found = existing.docs.find(d =>
      (d.data().participants || []).includes(otherUid)
    );

    window.activeOtherUid = otherUid;

    if (found) {
      openChat(found.id);
      return;
    }

    const chatRef = await addDoc(collection(db, "chats"), {
      participants: [currentUser.uid, otherUid].sort(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    openChat(chatRef.id);

  } catch (error) {
    toast("Could not open chat: " + error.message);
  }
}

// =====================================
// UPDATE CHAT HEADER
// =====================================

function updateChatHeader() {
  const isGroup = activeChat === "group";

  if (isGroup) {
    $("room-title").textContent = "Group chat";
    $("room-subtitle").textContent = "Messages shared with everyone";
    $("room-avatar").textContent = "#";
    return;
  }

  const person = selectedPerson();

  if (!person) return;

  $("room-title").textContent = person.displayName || "Member";
  $("room-subtitle").textContent =
    presence[person.uid]?.state === "online"
      ? "Online"
      : "Offline";

  $("room-avatar").textContent = initials(person.displayName);
}

// =====================================
// OPEN CHAT
// =====================================

function openChat(chatId) {
  activeChat = chatId;

  if (stopMessages) {
    stopMessages();
    stopMessages = null;
  }

  const isGroup = chatId === "group";

  $("group-btn").classList.toggle("active", isGroup);

  $("delete-chat-btn").style.display =
    isGroup ? "none" : "inline-flex";

  updateChatHeader();
  renderPeople();

  $("messages").innerHTML = `
    <div class="empty-state">
      <div class="empty-symbol">✦</div>
      <h3>Loading messages</h3>
      <p>Just a moment…</p>
    </div>
  `;

  const messagesRef = isGroup
    ? collection(db, "groupMessages")
    : collection(db, "chats", chatId, "messages");

  const q = query(
    messagesRef,
    orderBy("createdAt", "asc"),
    limit(100)
  );

  stopMessages = onSnapshot(
    q,

    snap => {
      $("messages").innerHTML = "";

      if (snap.empty) {
        $("messages").innerHTML = `
          <div class="empty-state">
            <div class="empty-symbol">✦</div>
            <h3>Start the conversation</h3>
            <p>Send the first message.</p>
          </div>
        `;
        return;
      }

      snap.forEach(d => {
        const m = d.data();
        const mine = m.uid === currentUser.uid;

        const row = document.createElement("article");
        row.className = `message ${mine ? "mine" : ""}`;

        const name = mine
          ? currentName
          : (
              people.find(p => p.uid === m.uid)?.displayName
              || "Member"
            );

        row.innerHTML = `
          <div class="avatar">${safeText(initials(name))}</div>

          <div class="message-content">
            <div class="message-meta">
              <strong>${safeText(name)}</strong>
              <span>${timeLabel(m.createdAt)}</span>
            </div>

            <div class="bubble">${safeText(m.text)}</div>
          </div>
        `;

        $("messages").appendChild(row);
      });

      $("messages").scrollTop = $("messages").scrollHeight;
    },

    error => toast("Message access error: " + error.message)
  );
}

// =====================================
// SEND MESSAGE
// =====================================

async function sendMessage(event) {
  event.preventDefault();

  const messageText = $("message-input").value.trim();

  if (!messageText || !currentUser) return;

  $("message-input").value = "";
  $("message-input").style.height = "auto";

  try {
    const payload = {
      uid: currentUser.uid,
      text: messageText,
      createdAt: serverTimestamp()
    };

    if (activeChat === "group") {
      await addDoc(collection(db, "groupMessages"), payload);

    } else {
      await addDoc(
        collection(db, "chats", activeChat, "messages"),
        payload
      );

      await setDoc(
        doc(db, "chats", activeChat),
        { updatedAt: serverTimestamp() },
        { merge: true }
      );
    }

  } catch (error) {
    $("message-input").value = messageText;
    toast("Could not send: " + error.message);
  }
}

// =====================================
// GATE FORM
// =====================================

$("gate-form").addEventListener("submit", event => {
  event.preventDefault();
  enterWithCode($("passcode").value);
});

// =====================================
// GROUP CHAT
// =====================================

$("group-btn").addEventListener("click", () => {
  window.activeOtherUid = "";
  openChat("group");
});

// =====================================
// MESSAGE FORM
// =====================================

$("message-form").addEventListener("submit", sendMessage);

// =====================================
// ENTER TO SEND
// =====================================

$("message-input").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    $("message-form").requestSubmit();
  }
});

// =====================================
// AUTO RESIZE INPUT
// =====================================

$("message-input").addEventListener("input", event => {
  event.target.style.height = "auto";
  event.target.style.height =
    Math.min(event.target.scrollHeight, 120) + "px";
});

// =====================================
// EMOJI SHORTCUTS
// =====================================

$("emoji-bar").addEventListener("click", event => {
  if (event.target.tagName !== "BUTTON") return;

  const input = $("message-input");
  const start = input.selectionStart;
  const end = input.selectionEnd;

  input.value =
    input.value.slice(0, start) +
    event.target.textContent +
    input.value.slice(end);

  input.focus();

  const position = start + event.target.textContent.length;
  input.setSelectionRange(position, position);
});

// =====================================
// RENAME
// =====================================

$("rename-btn").addEventListener("click", () => {
  $("username-input").value = currentName;
  $("username-dialog").showModal();
});

// =====================================
// USERNAME FORM
// =====================================

$("username-form").addEventListener("submit", async event => {
  if (!currentUser) return;

  event.preventDefault();

  const name = $("username-input").value
    .trim()
    .replace(/\s+/g, " ");

  if (name.length < 2) return;

  try {
    await setDoc(
      doc(db, "users", currentUser.uid),
      {
        displayName: name,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    currentName = name;

    $("my-name").textContent = name;
    $("my-avatar").textContent = initials(name);

    $("username-dialog").close();

    if (pendingUsernameResolve) {
      const resolve = pendingUsernameResolve;
      pendingUsernameResolve = null;
      resolve(name);
    }

    toast("Username updated");

  } catch (error) {
    toast("Could not update username: " + error.message);
  }
});

// =====================================
// SIGN OUT
// =====================================

$("signout-btn").addEventListener("click", async () => {
  if (stopMessages) stopMessages();
  if (stopPeople) stopPeople();
  if (stopPresence) stopPresence();

  closeProfileMenu();

  await signOut(auth);

  currentUser = null;
  currentName = "";

  showGate();
  toast("Signed out");
});

// =====================================
// AUTH STATE
// =====================================

onAuthStateChanged(auth, user => {
  if (!user) {
    showGate();
  }
});
