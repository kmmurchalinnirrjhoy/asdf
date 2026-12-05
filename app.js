// ============================================================
// অ্যাপের মূল লজিক। এই ফাইলটা সাধারণত এডিট করার দরকার নেই।
//
// এখন সাইটটা ৩টা "পেজে" ভাগ করা আছে (URL হ্যাশ দিয়ে):
//   #/                          -> হোম (সব সেমিস্টার)
//   #/semester/<semIndex>       -> ঐ সেমিস্টারের সব কোর্স
//   #/course/<semIndex>/<name>  -> ঐ কোর্সের ফাইলসমূহ
// এতে ব্রাউজারের Back বাটন কাজ করে এবং প্রতিটা পেজের আলাদা লিংকও শেয়ার করা যায়।
// ============================================================

const DRIVE_FILES_API = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_API = "https://www.googleapis.com/upload/drive/v3/files";

let isAdmin = false;
let accessToken = null; // Drive write অ্যাক্সেসের জন্য OAuth token
let folderCache = {};   // path -> folderId ক্যাশ, বারবার লুকআপ এড়াতে
let pendingUpload = null; // { semester, course, category }

// ---------------- হ্যাশ রাউটিং ----------------

function navigateTo(hash) {
  if (location.hash === hash) {
    renderFromHash(); // হ্যাশ একই থাকলেও জোর করে রি-রেন্ডার করা
  } else {
    location.hash = hash;
  }
}

function renderFromHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  const parts = raw.split("/").filter((p) => p.length > 0);

  if (parts[0] === "semester" && parts[1] !== undefined) {
    const semIndex = parseInt(parts[1], 10);
    if (!CONFIG.SEMESTERS[semIndex]) { showHomeView(); return; }

    if (parts[2] !== undefined) {
      const courseName = decodeURIComponent(parts[2]);
      if (!CONFIG.SEMESTERS[semIndex].courses.includes(courseName)) { showSemesterView(semIndex); return; }
      showCourseDetailView(semIndex, courseName);
    } else {
      showSemesterView(semIndex);
    }
  } else {
    showHomeView();
  }
}

// ---------------- পেজ ১: হোম ----------------

function showHomeView() {
  document.getElementById("home-view").classList.remove("hidden");
  document.getElementById("semester-view").classList.add("hidden");
  document.getElementById("course-detail").classList.add("hidden");
  renderHomeView();
}

function renderHomeView() {
  const grid = document.getElementById("semester-grid");
  grid.innerHTML = "";

  if (!CONFIG.SEMESTERS.length) {
    grid.innerHTML = `<p class="empty-note">এখনো কোনো সেমিস্টার যোগ করা হয়নি।</p>`;
    return;
  }

  CONFIG.SEMESTERS.forEach((sem, i) => {
    const card = document.createElement("div");
    card.className = "course-card";
    card.innerHTML = `<h3>${sem.name}</h3><span class="file-count">${sem.courses.length} টি কোর্স</span>`;
    card.onclick = () => navigateTo(`#/semester/${i}`);
    grid.appendChild(card);
  });
}

// ---------------- পেজ ২: সেমিস্টারের কোর্স তালিকা ----------------

function showSemesterView(semIndex) {
  document.getElementById("home-view").classList.add("hidden");
  document.getElementById("semester-view").classList.remove("hidden");
  document.getElementById("course-detail").classList.add("hidden");
  renderSemesterView(semIndex);
}

function renderSemesterView(semIndex) {
  const sem = CONFIG.SEMESTERS[semIndex];
  document.getElementById("semester-view-name").textContent = sem.name;

  const grid = document.getElementById("course-grid-inner");
  grid.innerHTML = "";

  if (!sem.courses.length) {
    grid.innerHTML = `<p class="empty-note">এই সেমিস্টারে এখনো কোনো কোর্স যোগ করা হয়নি। config.js ফাইলে যোগ করুন।</p>`;
    return;
  }

  sem.courses.forEach((courseName) => {
    const card = document.createElement("div");
    card.className = "course-card";
    card.innerHTML = `<h3>${courseName}</h3><span class="file-count">${CONFIG.CATEGORIES.length} টি ভাগ</span>`;
    card.onclick = () => navigateTo(`#/semester/${semIndex}/${encodeURIComponent(courseName)}`);
    grid.appendChild(card);
  });
}

// ---------------- পেজ ৩: কোর্সের ভেতরের ফাইল ----------------

function showCourseDetailView(semIndex, courseName) {
  document.getElementById("home-view").classList.add("hidden");
  document.getElementById("semester-view").classList.add("hidden");
  document.getElementById("course-detail").classList.remove("hidden");
  renderCourseDetailView(semIndex, courseName);
}

function renderCourseDetailView(semIndex, courseName) {
  const semesterName = CONFIG.SEMESTERS[semIndex].name;

  document.getElementById("detail-course-name").textContent = courseName;
  document.getElementById("detail-semester-name").textContent = semesterName;
  document.getElementById("back-to-semester").onclick = () => navigateTo(`#/semester/${semIndex}`);

  const cols = document.getElementById("category-columns");
  cols.innerHTML = "";

  CONFIG.CATEGORIES.forEach((category) => {
    const col = document.createElement("div");
    col.className = "category-col";
    col.innerHTML = `<h4>${category}</h4><div class="file-list" data-loading>লোড হচ্ছে...</div>`;
    if (isAdmin) {
      const btn = document.createElement("button");
      btn.className = "add-file-btn";
      btn.textContent = "+ নতুন ফাইল যোগ করুন";
      btn.onclick = () => openUploadModal(semesterName, courseName, category);
      col.appendChild(btn);
    }
    cols.appendChild(col);

    loadFileList(semesterName, courseName, category, col.querySelector(".file-list"));
  });
}

function renderFileList(container, files) {
  if (!files.length) {
    container.innerHTML = `<p class="detail-sub" style="margin:0;">এখনো কোনো ফাইল নেই</p>`;
    return;
  }
  container.innerHTML = "";
  files.forEach((f) => {
    const row = document.createElement("div");
    row.className = "file-row";
    row.innerHTML = `<a href="https://drive.google.com/file/d/${f.id}/view" target="_blank" rel="noopener">${f.name}</a>`;
    container.appendChild(row);
  });
}

// ---------------- Drive: ফোল্ডার খোঁজা / বানানো ----------------

async function findFolder(name, parentId) {
  const q = encodeURIComponent(`name='${name.replace(/'/g, "\\'")}' and '${parentId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const url = `${DRIVE_FILES_API}?q=${q}&fields=files(id,name)&key=${CONFIG.API_KEY}`;
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
  const res = await fetch(url, { headers });
  const data = await res.json();
  if (data.files && data.files.length) return data.files[0].id;
  return null;
}

async function createFolder(name, parentId) {
  const res = await fetch(`${DRIVE_FILES_API}?fields=id`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      parents: [parentId],
    }),
  });
  const data = await res.json();
  return data.id;
}

async function resolveFolderPath(pathParts, createIfMissing) {
  const cacheKey = pathParts.join("/");
  if (folderCache[cacheKey]) return folderCache[cacheKey];

  let parentId = CONFIG.ROOT_FOLDER_ID;
  let builtPath = "";
  for (const part of pathParts) {
    builtPath += "/" + part;
    if (folderCache[builtPath]) {
      parentId = folderCache[builtPath];
      continue;
    }
    let id = await findFolder(part, parentId);
    if (!id) {
      if (!createIfMissing) return null;
      id = await createFolder(part, parentId);
    }
    folderCache[builtPath] = id;
    parentId = id;
  }
  return parentId;
}

async function loadFileList(semesterName, courseName, category, container) {
  try {
    const folderId = await resolveFolderPath([semesterName, courseName, category], false);
    if (!folderId) {
      renderFileList(container, []);
      return;
    }
    const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
    const url = `${DRIVE_FILES_API}?q=${q}&fields=files(id,name,createdTime)&orderBy=createdTime&key=${CONFIG.API_KEY}`;
    const res = await fetch(url);
    const data = await res.json();
    renderFileList(container, data.files || []);
  } catch (e) {
    container.innerHTML = `<p class="detail-sub" style="margin:0;">ফাইল লোড করা যায়নি</p>`;
  }
}

// ---------------- আপলোড ----------------

function openUploadModal(semester, course, category) {
  pendingUpload = { semester, course, category };
  document.getElementById("upload-target-label").textContent = `${semester} → ${course} → ${category}`;
  document.getElementById("upload-filename").value = "";
  document.getElementById("upload-file-input").value = "";
  document.getElementById("upload-progress").textContent = "";
  document.getElementById("upload-modal").classList.remove("hidden");
}

function closeUploadModal() {
  document.getElementById("upload-modal").classList.add("hidden");
  pendingUpload = null;
}

async function confirmUpload() {
  const displayName = document.getElementById("upload-filename").value.trim();
  const fileInput = document.getElementById("upload-file-input");
  const file = fileInput.files[0];
  const progress = document.getElementById("upload-progress");

  if (!displayName) { progress.textContent = "ফাইলের একটা নাম দিন।"; return; }
  if (!file) { progress.textContent = "একটা PDF ফাইল বেছে নিন।"; return; }
  if (!accessToken) { progress.textContent = "উপরে 'Drive সংযুক্ত করুন' বাটনে ক্লিক করুন, তারপর আবার চেষ্টা করুন।"; return; }

  progress.textContent = "ফোল্ডার প্রস্তুত করা হচ্ছে...";
  const { semester, course, category } = pendingUpload;
  const folderId = await resolveFolderPath([semester, course, category], true);

  progress.textContent = "আপলোড হচ্ছে...";
  const metadata = { name: displayName.endsWith(".pdf") ? displayName : displayName + ".pdf", parents: [folderId] };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append("file", file);

  try {
    const res = await fetch(`${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    });
    const data = await res.json();
    if (!data.id) throw new Error("upload failed");

    // সবার জন্য পাবলিক-ভিউ অ্যাক্সেস নিশ্চিত করা
    await fetch(`${DRIVE_FILES_API}/${data.id}/permissions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ role: "reader", type: "anyone" }),
    });

    progress.textContent = "সম্পন্ন হয়েছে!";
    setTimeout(() => {
      closeUploadModal();
      renderFromHash(); // বর্তমান কোর্স পেজ রিফ্রেশ করা, যাতে নতুন ফাইল দেখা যায়
    }, 600);
  } catch (e) {
    progress.textContent = "আপলোডে সমস্যা হয়েছে, আবার চেষ্টা করুন।";
  }
}

// ---------------- Google সাইন-ইন (এডমিন যাচাই) ----------------

function decodeJwt(token) {
  const payload = token.split(".")[1];
  return JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
}

function handleCredentialResponse(response) {
  const payload = decodeJwt(response.credential);
  if (payload.email === CONFIG.ADMIN_EMAIL) {
    isAdmin = true;
    document.getElementById("admin-status").classList.remove("hidden");
    document.getElementById("admin-name").textContent = payload.name || payload.email;
    document.getElementById("signin-box").innerHTML = "";
    renderFromHash(); // এডমিন বাটন (+ নতুন ফাইল যোগ করুন) দেখানোর জন্য বর্তমান পেজ রি-রেন্ডার
  } else {
    alert("এই সাইটে এডমিন হিসেবে শুধু নির্দিষ্ট একাউন্ট প্রবেশ করতে পারে। আপনি সাধারণ ভিজিটর হিসেবে ফাইল দেখতে পারবেন।");
  }
}

function requestDriveAccess() {
  const tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CONFIG.CLIENT_ID,
    scope: "https://www.googleapis.com/auth/drive.file",
    callback: (resp) => {
      if (resp.error) {
        alert("Drive অ্যাক্সেস দেওয়া যায়নি: " + resp.error + "। পপ-আপ ব্লকার বন্ধ করে আবার চেষ্টা করুন।");
        return;
      }
      accessToken = resp.access_token;
      const btn = document.getElementById("connect-drive-btn");
      btn.textContent = "Drive সংযুক্ত ✓";
      btn.disabled = true;
      renderFromHash(); // এডমিন মোডে থাকা কোর্স পেজ আবার লোড করা, যাতে আপলোড বাটন দেখা যায়
    },
  });
  tokenClient.requestAccessToken();
}

function signOut() {
  isAdmin = false;
  accessToken = null;
  document.getElementById("admin-status").classList.add("hidden");
  initSignInButton();
  renderFromHash();
}

function initSignInButton() {
  google.accounts.id.initialize({
    client_id: CONFIG.CLIENT_ID,
    callback: handleCredentialResponse,
  });
  google.accounts.id.renderButton(document.getElementById("signin-box"), {
    theme: "outline",
    size: "medium",
    text: "signin",
  });
}

// ---------------- ইনিট ----------------

window.onload = () => {
  renderFromHash();
  window.addEventListener("hashchange", renderFromHash);

  document.getElementById("back-to-home").onclick = () => navigateTo("#/");
  document.getElementById("connect-drive-btn").onclick = requestDriveAccess;
  document.getElementById("signout-btn").onclick = signOut;
  document.getElementById("upload-cancel").onclick = closeUploadModal;
  document.getElementById("upload-confirm").onclick = confirmUpload;

  // Google-এর স্ক্রিপ্ট লোড হতে একটু সময় লাগতে পারে
  const waitForGoogle = setInterval(() => {
    if (window.google && google.accounts) {
      clearInterval(waitForGoogle);
      initSignInButton();
    }
  }, 200);
};
