"use strict";

const TB_CAPTURE_LIMIT = { image: 1000, video: 6000 };
let tbCaptureDb;
let tbRecorder;
let tbCaptureUrl;

function tbMediaDb() {
  if (!tbCaptureDb) {
    tbCaptureDb = new Promise((resolve, reject) => {
      const request = indexedDB.open("tetherballCaptures", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("captures", { keyPath: "id", autoIncrement: true });
        request.result.createObjectStore("media");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((error) => { tbCaptureDb = undefined; throw error; });
  }
  return tbCaptureDb;
}

async function tbMediaList() {
  const db = await tbMediaDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("captures").objectStore("captures").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function tbStoreCapture(blob, kind, venue, duration = 0) {
  if (!blob?.size) throw new Error("Capture was empty");
  const db = await tbMediaDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["captures", "media"], "readwrite");
    const store = transaction.objectStore("captures");
    let problem;
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(problem || transaction.error);
    const request = store.getAll();
    request.onsuccess = () => {
      const total = request.result.reduce((count, entry) => count + (entry.kind !== kind ? 0 : kind === "video" ? entry.duration : 1), 0);
      if (total + (kind === "video" ? duration : 1) > TB_CAPTURE_LIMIT[kind]) {
        problem = new Error(kind === "video" ? "Recording limit reached (100 minutes)" : "Screenshot limit reached (1,000)");
        transaction.abort(); return;
      }
      const added = store.add({ kind, venue, duration, title: (kind === "image" ? "Screenshot" : "Match clip") + " · " + venue, time: Date.now() });
      added.onsuccess = () => transaction.objectStore("media").add(blob, added.result);
    };
  });
}

function tbCaptureNotice(message) {
  $("#captureStatus").textContent = message;
  $("#captureLive").textContent = message;
}
function tbTakeScreenshot() {
  const match = state.match;
  if (!match) return;
  match.renderer.render(match.scene, match.camera);
  match.renderer.domElement.toBlob((blob) => {
    tbStoreCapture(blob, "image", match.venue.name).then(
      () => tbCaptureNotice("Screenshot saved to Profile → Recordings"),
      (error) => tbCaptureNotice(error?.message || "Could not save screenshot")
    );
  }, "image/jpeg", .88);
}

function tbStopRecording() {
  if (tbRecorder?.recorder.state === "recording") tbRecorder.recorder.stop();
}
function tbToggleRecording() {
  if (tbRecorder?.recorder.state === "recording") { tbStopRecording(); return; }
  if (tbRecorder) return;
  const match = state.match;
  const canvas = match?.renderer.domElement;
  if (!canvas?.captureStream || typeof MediaRecorder !== "function") { tbCaptureNotice("Video capture is unavailable in this browser"); return; }
  let stream;
  try {
    stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { videoBitsPerSecond: 2_000_000 });
    const chunks = [];
    const started = performance.now();
    let limit;
    tbRecorder = { recorder };
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => tbCaptureNotice("Recording stopped because of a browser error");
    recorder.onstop = () => {
      clearTimeout(limit);
      stream.getTracks().forEach((track) => track.stop());
      tbRecorder = undefined;
      $("#captureRecord b").textContent = "Record clip";
      $("#recordingBadge").hidden = true;
      const duration = Math.max(1, Math.round((performance.now() - started) / 1000));
      tbStoreCapture(new Blob(chunks, { type: recorder.mimeType || "video/webm" }), "video", match.venue.name, duration).then(
        () => tbCaptureNotice("Clip saved to Profile → Recordings"),
        (error) => tbCaptureNotice(error?.message || "Could not save clip")
      );
    };
    recorder.start(1000);
    limit = setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, 300000);
    $("#captureRecord b").textContent = "Stop & save clip";
    $("#recordingBadge").hidden = false;
    tbCaptureNotice("");
    setPaused(false);
  } catch {
    stream?.getTracks().forEach((track) => track.stop());
    tbRecorder = undefined;
    tbCaptureNotice("Could not start video capture");
  }
}

async function tbReadCapture(id) {
  const db = await tbMediaDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("media").objectStore("media").get(id);
    request.onsuccess = () => request.result ? resolve(request.result) : reject(new Error("Capture is missing"));
    request.onerror = () => reject(request.error);
  });
}
let tbPreviewVersion = 0;
function tbCloseCapturePreview() {
  tbPreviewVersion += 1;
  if (tbCaptureUrl) URL.revokeObjectURL(tbCaptureUrl);
  tbCaptureUrl = undefined;
  $("#profileMediaPreview").replaceChildren();
}

function tbCaptureAction(text, fn) {
  const button = document.createElement("button");
  button.type = "button"; button.className = "back-button"; button.textContent = text;
  button.addEventListener("click", fn);
  return button;
}

async function tbRenderCaptures() {
  const host = $("#profileMediaList");
  const status = $("#profileMediaStatus");
  try {
    const items = await tbMediaList();
    if (state.screen !== "profile" || tbProfileView !== "recordings") return;
    const filter = $("#profileMediaFilter").value.trim().toLowerCase();
    const type = $("#profileMediaType").value;
    const order = $("#profileMediaOrder").value === "oldest" ? 1 : -1;
    const imageCount = items.filter((item) => item.kind === "image").length;
    const seconds = items.reduce((total, item) => total + item.duration, 0);
    status.textContent = imageCount + " / 1,000 images · " + Math.ceil(seconds / 60) + " / 100 minutes";
    host.replaceChildren();
    for (const item of items
      .filter((item) => (type === "all" || item.kind === type) && (item.title + " " + item.venue).toLowerCase().includes(filter))
      .sort((a, b) => order * (a.time - b.time))) {
      const row = document.createElement("div"); row.className = "capture-row";
      const title = document.createElement("strong"); title.textContent = item.title;
      const open = tbCaptureAction("Open", async () => {
        tbCloseCapturePreview();
        const version = tbPreviewVersion;
        let blob;
        try { blob = await tbReadCapture(item.id); } catch { status.textContent = "Capture unavailable"; return; }
        if (tbPreviewVersion !== version) return;
        tbCaptureUrl = URL.createObjectURL(blob);
        const viewer = document.createElement(item.kind === "video" ? "video" : "img");
        viewer.src = tbCaptureUrl;
        if (item.kind === "video") { viewer.controls = true; viewer.playsInline = true; }
        else viewer.alt = item.title;
        const link = document.createElement("a"); link.href = tbCaptureUrl;
        link.download = item.title + (item.kind === "image" ? ".jpg" : blob.type.includes("mp4") ? ".mp4" : ".webm");
        link.textContent = "Download";
        $("#profileMediaPreview").append(viewer, link, tbCaptureAction("Close preview", tbCloseCapturePreview));
      });
      const rename = tbCaptureAction("Rename", () => {
        const dialog = $("#profileCaptureRename");
        const form = dialog.querySelector("form");
        form.elements.title.value = item.title;
        form.onsubmit = (event) => {
          if (event.submitter.value !== "save") return;
          event.preventDefault();
          const title = form.elements.title.value.trim();
          if (title) void tbChangeCapture(item, { ...item, title }).then(() => dialog.close());
        };
        dialog.showModal();
      });
      const remove = tbCaptureAction("Delete", () => {
        const dialog = $("#profileCaptureDelete");
        const form = dialog.querySelector("form");
        form.onsubmit = (event) => {
          if (event.submitter.value !== "delete") return;
          event.preventDefault();
          tbCloseCapturePreview();
          void tbChangeCapture(item).then(() => dialog.close());
        };
        dialog.showModal();
      });
      row.append(title, open, rename, remove); host.append(row);
    }
  } catch { status.textContent = "Capture storage is unavailable"; }
}

async function tbChangeCapture(old, replacement) {
  try {
    const db = await tbMediaDb();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(["captures", "media"], "readwrite");
      const store = transaction.objectStore("captures");
      if (replacement) store.put(replacement);
      else { store.delete(old.id); transaction.objectStore("media").delete(old.id); }
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
    await tbRenderCaptures();
  } catch { $("#profileMediaStatus").textContent = "Could not update this capture"; }
}

function tbInitCaptures() {
  $("#captureScreenshot").addEventListener("click", tbTakeScreenshot);
  $("#captureRecord").addEventListener("click", tbToggleRecording);
  $("#profileMediaFilter").addEventListener("input", tbRenderCaptures);
  $("#profileMediaType").addEventListener("change", tbRenderCaptures);
  $("#profileMediaOrder").addEventListener("change", tbRenderCaptures);
}
