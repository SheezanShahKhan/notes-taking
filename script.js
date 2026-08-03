const notebookList = document.getElementById("notebookList");
const newNotebookBtn = document.getElementById("newNotebookBtn");
const notebookTitle = document.getElementById("notebookTitle");
const notesArea = document.getElementById("notesArea");
const saveText = document.getElementById("saveText");
const taskInput = document.getElementById("taskInput");
const addTaskBtn = document.getElementById("addTask");
const activeTasks = document.getElementById("activeTasks");
const completedTasks = document.getElementById("completedTasks");
const fileInput = document.getElementById("fileInput");
const uploadFileBtn = document.getElementById("uploadFile");
const fileList = document.getElementById("fileList");
const canvas = document.getElementById("drawingCanvas");
const ctx = canvas.getContext("2d");
const clearCanvasBtn = document.getElementById("clearCanvas");
const penTool = document.getElementById("penTool");
const eraserTool = document.getElementById("eraserTool");
const colorPicker = document.getElementById("colorPicker");
const brushSize = document.getElementById("brushSize");
const brushValue = document.getElementById("brushValue");
const tabs = document.querySelectorAll(".tab");
const tabContents = document.querySelectorAll(".tab-content");

const STORAGE_KEY = "Notebook_App_V5";
const GRID_SIZE = 20;
const MAX_HISTORY = 60;

let notebooks = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
let currentNotebook = null;

let currentTool = "pen";
let currentColor = "#000000";
let currentSize = 3;

let objects = [];
let history = [];
let historyIndex = -1;
let selectedId = null;

let zoom = 1;
let panOffset = { x: 0, y: 0 };
let gridEnabled = false;
let snapEnabled = false;

let isPointerDown = false;
let drawingObj = null;
let startPt = null;
let dragMode = null;
let resizeHandle = null;
let dragStart = null;
let origSnapshot = null;
let panning = false;
let panStart = null;
let panOffsetStart = null;

let uidCounter = 0;
function uid() {
  return "obj_" + Date.now().toString(36) + "_" + uidCounter++;
}
function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((btn) => btn.classList.remove("active"));
    tabContents.forEach((page) => page.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.tab).classList.add("active");
    if (tab.dataset.tab === "canvas") {
      resizeCanvas();
    }
  });
});

function saveNotebooks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notebooks));
}
function showSaveStatus() {
  saveText.textContent = "Saving...";
  saveNotebooks();
  setTimeout(() => {
    saveText.textContent = "Saved";
  }, 300);
}

function createNotebook(name = "Untitled Notebook") {
  const notebook = {
    id: Date.now(),
    title: name,
    notes: "",
    tasks: [],
    files: [],
    canvasObjects: [],
  };
  notebooks.unshift(notebook);
  showSaveStatus();
  renderNotebooks();
  loadNotebook(notebook.id);
}

function renderNotebooks() {
  notebookList.innerHTML = "";
  notebooks.forEach((book) => {
    const item = document.createElement("div");
    item.className = "notebook";
    if (currentNotebook && currentNotebook.id === book.id) {
      item.classList.add("active");
    }
    const title = document.createElement("span");
    title.textContent = "📒 " + book.title;
    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete-btn";
    deleteBtn.textContent = "🗑";
    deleteBtn.onclick = (e) => {
      e.stopPropagation();
      if (confirm(`Delete "${book.title}" ?`)) {
        deleteNotebook(book.id);
      }
    };
    item.append(title, deleteBtn);
    item.onclick = () => loadNotebook(book.id);
    notebookList.appendChild(item);
  });
}

function loadNotebook(id) {
  currentNotebook = notebooks.find((book) => book.id === id);
  if (!currentNotebook) return;
  if (!currentNotebook.canvasObjects) currentNotebook.canvasObjects = [];
  notebookTitle.value = currentNotebook.title;
  notesArea.value = currentNotebook.notes;
  renderNotebooks();
  renderTasks();
  renderFiles();
  loadCanvasForNotebook();
}

function deleteNotebook(id) {
  notebooks = notebooks.filter((book) => book.id !== id);
  if (notebooks.length === 0) {
    createNotebook("My Notebook");
    return;
  }
  showSaveStatus();
  renderNotebooks();
  loadNotebook(notebooks[0].id);
}

newNotebookBtn.addEventListener("click", () => createNotebook());
notebookTitle.addEventListener("input", () => {
  if (!currentNotebook) return;
  currentNotebook.title = notebookTitle.value.trim() || "Untitled Notebook";
  renderNotebooks();
  showSaveStatus();
});
notesArea.addEventListener("input", () => {
  if (!currentNotebook) return;
  currentNotebook.notes = notesArea.value;
  showSaveStatus();
});
notesArea.addEventListener("blur", showSaveStatus);
taskInput.addEventListener("blur", showSaveStatus);

addTaskBtn.addEventListener("click", addTask);
taskInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") addTask();
});
function addTask() {
  if (!currentNotebook) return;
  const text = taskInput.value.trim();
  if (text === "") return;
  currentNotebook.tasks.push({ text, completed: false });
  taskInput.value = "";
  renderTasks();
  showSaveStatus();
}
function renderTasks() {
  if (!currentNotebook) return;
  activeTasks.innerHTML = "";
  completedTasks.innerHTML = "";
  currentNotebook.tasks.forEach((task, index) => {
    const li = document.createElement("li");
    li.className = "task-item";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.completed;
    checkbox.onchange = () => toggleTask(index);
    const span = document.createElement("span");
    span.textContent = task.text;
    if (task.completed) span.classList.add("completed");
    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete-task";
    deleteBtn.textContent = "🗑";
    deleteBtn.onclick = () => deleteTask(index);
    li.appendChild(checkbox);
    li.appendChild(span);
    li.appendChild(deleteBtn);
    (task.completed ? completedTasks : activeTasks).appendChild(li);
  });
}
function toggleTask(index) {
  if (!currentNotebook) return;
  currentNotebook.tasks[index].completed =
    !currentNotebook.tasks[index].completed;
  renderTasks();
  showSaveStatus();
}
function deleteTask(index) {
  if (!currentNotebook) return;
  currentNotebook.tasks.splice(index, 1);
  renderTasks();
  showSaveStatus();
}

uploadFileBtn.addEventListener("click", () => {
  if (!currentNotebook) return;
  if (fileInput.files.length === 0) {
    alert("Select file(s)");
    return;
  }
  Array.from(fileInput.files).forEach((file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      currentNotebook.files.push({
        id: Date.now() + Math.random(),
        name: file.name,
        type: file.type,
        size: file.size,
        data: e.target.result,
      });
      renderFiles();
      showSaveStatus();
    };
    reader.readAsDataURL(file);
  });
  fileInput.value = "";
});
fileInput.addEventListener("change", () => {
  saveText.textContent =
    fileInput.files.length > 0
      ? `${fileInput.files.length} file(s) selected`
      : "Saved";
});
function renderFiles() {
  if (!currentNotebook) return;
  fileList.innerHTML = "";
  currentNotebook.files.forEach((file, index) => {
    const item = document.createElement("div");
    item.className = "file-item";
    const info = document.createElement("div");
    info.className = "file-info";
    info.innerHTML = `<span>📄</span><div><strong>${file.name}</strong><br><small>${formatSize(file.size)}</small></div>`;
    const actions = document.createElement("div");
    actions.className = "file-actions";
    const download = document.createElement("a");
    download.href = file.data;
    download.download = file.name;
    download.textContent = "Download";
    const remove = document.createElement("button");
    remove.textContent = "🗑";
    remove.onclick = () => deleteFile(index);
    actions.appendChild(download);
    actions.appendChild(remove);
    item.appendChild(info);
    item.appendChild(actions);
    fileList.appendChild(item);
  });
}
function deleteFile(index) {
  if (!currentNotebook) return;
  currentNotebook.files.splice(index, 1);
  renderFiles();
  showSaveStatus();
}
function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function buildExtraCanvasControls() {
  const toolbar = document.querySelector(".canvas-toolbar");
  const style = document.createElement("style");
  style.textContent = `
    .canvas-toolbar button.tool-active{background:#1d4775;box-shadow:inset 0 0 0 2px #7fb0e8;}
    .canvas-toolbar .sep{width:1px;height:28px;background:#ddd;margin:0 2px;}
    .canvas-toolbar .zoom-label{min-width:48px;text-align:center;font-weight:600;color:#444;}
    .canvas-text-input{position:absolute;border:2px solid #2d5f95;background:#fff;font-family:Inter,sans-serif;padding:4px 6px;outline:none;z-index:50;border-radius:4px;min-width:120px;min-height:28px;}
  `;
  document.head.appendChild(style);

  function makeBtn(id, label, title) {
    const b = document.createElement("button");
    b.id = id;
    b.textContent = label;
    if (title) b.title = title;
    toolbar.insertBefore(b, clearCanvasBtn);
    return b;
  }
  function makeSep() {
    const s = document.createElement("span");
    s.className = "sep";
    toolbar.insertBefore(s, clearCanvasBtn);
  }

  makeSep();
  const selectBtn = makeBtn("selectTool", "↖ Select", "Selection tool");
  const rectBtn = makeBtn("rectTool", "▭ Rect", "Rectangle");
  const ellipseBtn = makeBtn("ellipseTool", "◯ Circle", "Ellipse");
  const lineBtn = makeBtn("lineTool", "／ Line", "Line");
  const arrowBtn = makeBtn("arrowTool", "→ Arrow", "Arrow");
  const triangleBtn = makeBtn("triangleTool", "△ Triangle", "Triangle");
  const diamondBtn = makeBtn("diamondTool", "◇ Diamond", "Diamond");
  const hexagonBtn = makeBtn("hexagonTool", "⬡ Hexagon", "Hexagon");
  const textBtn = makeBtn("textTool", "T Text", "Text");
  const panBtn = makeBtn("panTool", "✋ Pan", "Pan canvas");
  makeSep();
  const undoBtn = makeBtn("undoBtn", "↺ Undo", "Undo (Ctrl+Z)");
  const redoBtn = makeBtn("redoBtn", "↻ Redo", "Redo (Ctrl+Y)");
  makeSep();
  const bringForwardBtn = makeBtn(
    "bringForwardBtn",
    "⬆ Forward",
    "Bring forward",
  );
  const sendBackwardBtn = makeBtn(
    "sendBackwardBtn",
    "⬇ Backward",
    "Send backward",
  );
  const deleteSelectedBtn = makeBtn(
    "deleteSelectedBtn",
    "✕ Delete",
    "Delete selected",
  );
  makeSep();
  const gridBtn = makeBtn("gridToggle", "▦ Grid", "Toggle grid");
  const snapBtn = makeBtn("snapToggle", "⌗ Snap", "Toggle snap to grid");
  makeSep();
  const zoomOutBtn = makeBtn("zoomOutBtn", "－", "Zoom out");
  const zoomLabel = document.createElement("span");
  zoomLabel.id = "zoomLabel";
  zoomLabel.className = "zoom-label";
  zoomLabel.textContent = "100%";
  toolbar.insertBefore(zoomLabel, clearCanvasBtn);
  const zoomInBtn = makeBtn("zoomInBtn", "＋", "Zoom in");
  const zoomResetBtn = makeBtn(
    "zoomResetBtn",
    "Reset View",
    "Reset zoom & pan",
  );
  makeSep();
  const exportPngBtn = makeBtn("exportPngBtn", "⬇ PNG", "Export as PNG");
  const exportJsonBtn = makeBtn("exportJsonBtn", "⬇ JSON", "Export as JSON");
  const importJsonBtn = makeBtn("importJsonBtn", "⬆ Import", "Import JSON");
  const importJsonInput = document.createElement("input");
  importJsonInput.type = "file";
  importJsonInput.accept = "application/json";
  importJsonInput.style.display = "none";
  toolbar.appendChild(importJsonInput);

  toolButtonMap = {
    pen: penTool,
    eraser: eraserTool,
    select: selectBtn,
    rect: rectBtn,
    ellipse: ellipseBtn,
    line: lineBtn,
    arrow: arrowBtn,
    triangle: triangleBtn,
    diamond: diamondBtn,
    hexagon: hexagonBtn,
    text: textBtn,
    pan: panBtn,
  };
  Object.keys(toolButtonMap).forEach((name) => {
    toolButtonMap[name].addEventListener("click", () => setTool(name));
  });

  undoBtn.addEventListener("click", undo);
  redoBtn.addEventListener("click", redo);
  bringForwardBtn.addEventListener("click", bringForward);
  sendBackwardBtn.addEventListener("click", sendBackward);
  deleteSelectedBtn.addEventListener("click", deleteSelected);
  gridBtn.addEventListener("click", () => {
    gridEnabled = !gridEnabled;
    gridBtn.classList.toggle("tool-active", gridEnabled);
    render();
  });
  snapBtn.addEventListener("click", () => {
    snapEnabled = !snapEnabled;
    snapBtn.classList.toggle("tool-active", snapEnabled);
  });
  zoomOutBtn.addEventListener("click", () => setZoom(zoom / 1.2));
  zoomInBtn.addEventListener("click", () => setZoom(zoom * 1.2));
  zoomResetBtn.addEventListener("click", () => {
    zoom = 1;
    panOffset = { x: 0, y: 0 };
    updateZoomLabel();
    render();
  });
  exportPngBtn.addEventListener("click", exportPNG);
  exportJsonBtn.addEventListener("click", exportCanvasJSON);
  importJsonBtn.addEventListener("click", () => importJsonInput.click());
  importJsonInput.addEventListener("change", () => {
    if (importJsonInput.files.length > 0)
      importCanvasJSON(importJsonInput.files[0]);
    importJsonInput.value = "";
  });
}

let toolButtonMap = {};

function setTool(name) {
  currentTool = name;
  Object.values(toolButtonMap).forEach((b) =>
    b.classList.remove("tool-active"),
  );
  if (toolButtonMap[name]) toolButtonMap[name].classList.add("tool-active");
  selectedId = null;
  canvas.style.cursor =
    name === "select"
      ? "default"
      : name === "pan"
        ? "grab"
        : name === "text"
          ? "text"
          : "crosshair";
  render();
}

function updateZoomLabel() {
  const label = document.getElementById("zoomLabel");
  if (label) label.textContent = Math.round(zoom * 100) + "%";
}
function setZoom(z) {
  zoom = Math.min(5, Math.max(0.2, z));
  updateZoomLabel();
  render();
}

function screenToWorld(sx, sy) {
  return { x: (sx - panOffset.x) / zoom, y: (sy - panOffset.y) / zoom };
}
function worldToScreen(wx, wy) {
  return { x: wx * zoom + panOffset.x, y: wy * zoom + panOffset.y };
}
function getScreenPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}
function snapVal(v) {
  return snapEnabled ? Math.round(v / GRID_SIZE) * GRID_SIZE : v;
}

function resizeCanvas() {
  const wrapper = document.querySelector(".canvas-wrapper");
  const dpr = window.devicePixelRatio || 1;
  const w = wrapper.clientWidth;
  const h = wrapper.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  render();
}

function loadCanvasForNotebook() {
  objects = currentNotebook.canvasObjects
    ? clone(currentNotebook.canvasObjects)
    : [];
  history = [clone(objects)];
  historyIndex = 0;
  selectedId = null;
  zoom = 1;
  panOffset = { x: 0, y: 0 };
  updateZoomLabel();
  resizeCanvas();
}
function saveCanvasState() {
  if (!currentNotebook) return;
  currentNotebook.canvasObjects = clone(objects);
  showSaveStatus();
}

function pushHistory() {
  history = history.slice(0, historyIndex + 1);
  history.push(clone(objects));
  if (history.length > MAX_HISTORY) history.shift();
  historyIndex = history.length - 1;
}
function undo() {
  if (historyIndex <= 0) return;
  historyIndex--;
  objects = clone(history[historyIndex]);
  selectedId = null;
  saveCanvasState();
  render();
}
function redo() {
  if (historyIndex >= history.length - 1) return;
  historyIndex++;
  objects = clone(history[historyIndex]);
  selectedId = null;
  saveCanvasState();
  render();
}

function strokePath(c, points) {
  c.beginPath();
  c.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) c.lineTo(points[i].x, points[i].y);
  c.stroke();
}
function drawPolygon(c, pts) {
  c.beginPath();
  c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
  c.closePath();
  c.stroke();
}
function drawArrow(c, x1, y1, x2, y2, lw, color) {
  const headLen = Math.max(10, lw * 3);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
  c.beginPath();
  c.moveTo(x2, y2);
  c.lineTo(
    x2 - headLen * Math.cos(angle - Math.PI / 6),
    y2 - headLen * Math.sin(angle - Math.PI / 6),
  );
  c.lineTo(
    x2 - headLen * Math.cos(angle + Math.PI / 6),
    y2 - headLen * Math.sin(angle + Math.PI / 6),
  );
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
function trianglePoints(o) {
  return [
    { x: o.x + o.w / 2, y: o.y },
    { x: o.x + o.w, y: o.y + o.h },
    { x: o.x, y: o.y + o.h },
  ];
}
function diamondPoints(o) {
  return [
    { x: o.x + o.w / 2, y: o.y },
    { x: o.x + o.w, y: o.y + o.h / 2 },
    { x: o.x + o.w / 2, y: o.y + o.h },
    { x: o.x, y: o.y + o.h / 2 },
  ];
}
function hexagonPoints(o) {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const rx = o.w / 2;
  const ry = o.h / 2;
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push({ x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) });
  }
  return pts;
}

function drawObjectOn(c, o) {
  c.save();
  c.lineWidth = o.lineWidth;
  c.strokeStyle = o.color;
  c.fillStyle = o.color;
  c.lineCap = "round";
  c.lineJoin = "round";
  switch (o.type) {
    case "pen":
      c.globalCompositeOperation = "source-over";
      if (o.points.length > 1) strokePath(c, o.points);
      break;
    case "eraser":
      c.globalCompositeOperation = "destination-out";
      if (o.points.length > 1) strokePath(c, o.points);
      break;
    case "rect":
      c.strokeRect(o.x, o.y, o.w, o.h);
      break;
    case "ellipse":
      c.beginPath();
      c.ellipse(
        o.x + o.w / 2,
        o.y + o.h / 2,
        Math.abs(o.w / 2),
        Math.abs(o.h / 2),
        0,
        0,
        Math.PI * 2,
      );
      c.stroke();
      break;
    case "line":
      c.beginPath();
      c.moveTo(o.x, o.y);
      c.lineTo(o.x + o.w, o.y + o.h);
      c.stroke();
      break;
    case "arrow":
      drawArrow(c, o.x, o.y, o.x + o.w, o.y + o.h, o.lineWidth, o.color);
      break;
    case "triangle":
      drawPolygon(c, trianglePoints(o));
      break;
    case "diamond":
      drawPolygon(c, diamondPoints(o));
      break;
    case "hexagon":
      drawPolygon(c, hexagonPoints(o));
      break;
    case "text":
      c.font = `${o.fontSize}px Inter, sans-serif`;
      c.textBaseline = "top";
      c.fillText(o.text, o.x, o.y);
      break;
  }
  c.restore();
}

function getNormalizedBBox(o) {
  if (o.type === "pen" || o.type === "eraser") {
    const xs = o.points.map((p) => p.x);
    const ys = o.points.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  if (o.type === "text") {
    ctx.save();
    ctx.font = `${o.fontSize}px Inter, sans-serif`;
    const w = ctx.measureText(o.text).width;
    ctx.restore();
    return { x: o.x, y: o.y, w: w, h: o.fontSize };
  }
  const x = o.w < 0 ? o.x + o.w : o.x;
  const y = o.h < 0 ? o.y + o.h : o.y;
  return { x, y, w: Math.abs(o.w), h: Math.abs(o.h) };
}
function getHandlePositions(o) {
  if (o.type === "line" || o.type === "arrow") {
    return { start: { x: o.x, y: o.y }, end: { x: o.x + o.w, y: o.y + o.h } };
  }
  const b = getNormalizedBBox(o);
  return {
    nw: { x: b.x, y: b.y },
    ne: { x: b.x + b.w, y: b.y },
    sw: { x: b.x, y: b.y + b.h },
    se: { x: b.x + b.w, y: b.y + b.h },
  };
}
function hitHandle(o, screenPt) {
  if (o.type === "pen" || o.type === "eraser" || o.type === "text") return null;
  const handles = getHandlePositions(o);
  for (const [name, pos] of Object.entries(handles)) {
    const s = worldToScreen(pos.x, pos.y);
    if (Math.hypot(s.x - screenPt.x, s.y - screenPt.y) < 10) return name;
  }
  return null;
}
function hitTestObject(world) {
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i];
    const b = getNormalizedBBox(o);
    const pad = 6 / zoom;
    if (
      world.x >= b.x - pad &&
      world.x <= b.x + b.w + pad &&
      world.y >= b.y - pad &&
      world.y <= b.y + b.h + pad
    ) {
      return o;
    }
  }
  return null;
}

function drawGrid() {
  if (!gridEnabled) return;
  const dpr = window.devicePixelRatio || 1;
  const topLeft = screenToWorld(0, 0);
  const bottomRight = screenToWorld(canvas.width / dpr, canvas.height / dpr);
  ctx.save();
  ctx.strokeStyle = "#e5e9f0";
  ctx.lineWidth = 1 / zoom;
  const startX = Math.floor(topLeft.x / GRID_SIZE) * GRID_SIZE;
  const startY = Math.floor(topLeft.y / GRID_SIZE) * GRID_SIZE;
  for (let x = startX; x <= bottomRight.x; x += GRID_SIZE) {
    ctx.beginPath();
    ctx.moveTo(x, topLeft.y);
    ctx.lineTo(x, bottomRight.y);
    ctx.stroke();
  }
  for (let y = startY; y <= bottomRight.y; y += GRID_SIZE) {
    ctx.beginPath();
    ctx.moveTo(topLeft.x, y);
    ctx.lineTo(bottomRight.x, y);
    ctx.stroke();
  }
  ctx.restore();
}
function drawSelection(o) {
  const b = getNormalizedBBox(o);
  ctx.save();
  ctx.strokeStyle = "#2d5f95";
  ctx.lineWidth = 1 / zoom;
  ctx.setLineDash([6 / zoom, 4 / zoom]);
  ctx.strokeRect(
    b.x - 4 / zoom,
    b.y - 4 / zoom,
    b.w + 8 / zoom,
    b.h + 8 / zoom,
  );
  ctx.setLineDash([]);
  const handles = getHandlePositions(o);
  ctx.fillStyle = "#2d5f95";
  Object.values(handles).forEach((p) => {
    ctx.fillRect(p.x - 4 / zoom, p.y - 4 / zoom, 8 / zoom, 8 / zoom);
  });
  ctx.restore();
}

function render() {
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(
    zoom * dpr,
    0,
    0,
    zoom * dpr,
    panOffset.x * dpr,
    panOffset.y * dpr,
  );
  drawGrid();
  objects.forEach((o) => drawObjectOn(ctx, o));
  if (drawingObj) drawObjectOn(ctx, drawingObj);
  if (selectedId) {
    const obj = objects.find((o) => o.id === selectedId);
    if (obj) drawSelection(obj);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function applyMove(obj, orig, dx, dy) {
  if (obj.type === "pen" || obj.type === "eraser") {
    obj.points = orig.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
  } else {
    obj.x = snapVal(orig.x + dx);
    obj.y = snapVal(orig.y + dy);
  }
}
function applyResize(obj, orig, handle, world) {
  if (obj.type === "pen" || obj.type === "eraser" || obj.type === "text")
    return;
  const wx = snapVal(world.x);
  const wy = snapVal(world.y);
  if (obj.type === "line" || obj.type === "arrow") {
    if (handle === "start") {
      const ex = orig.x + orig.w;
      const ey = orig.y + orig.h;
      obj.x = wx;
      obj.y = wy;
      obj.w = ex - wx;
      obj.h = ey - wy;
    } else {
      obj.x = orig.x;
      obj.y = orig.y;
      obj.w = wx - orig.x;
      obj.h = wy - orig.y;
    }
    return;
  }
  let x = orig.x,
    y = orig.y,
    w = orig.w,
    h = orig.h;
  const right = orig.x + orig.w;
  const bottom = orig.y + orig.h;
  if (handle === "nw") {
    x = wx;
    y = wy;
    w = right - wx;
    h = bottom - wy;
  } else if (handle === "ne") {
    y = wy;
    w = wx - orig.x;
    h = bottom - wy;
  } else if (handle === "sw") {
    x = wx;
    w = right - wx;
    h = wy - orig.y;
  } else if (handle === "se") {
    w = wx - orig.x;
    h = wy - orig.y;
  }
  obj.x = x;
  obj.y = y;
  obj.w = w;
  obj.h = h;
}

function bringForward() {
  if (!selectedId) return;
  const i = objects.findIndex((o) => o.id === selectedId);
  if (i >= 0 && i < objects.length - 1) {
    [objects[i], objects[i + 1]] = [objects[i + 1], objects[i]];
    pushHistory();
    saveCanvasState();
    render();
  }
}
function sendBackward() {
  if (!selectedId) return;
  const i = objects.findIndex((o) => o.id === selectedId);
  if (i > 0) {
    [objects[i], objects[i - 1]] = [objects[i - 1], objects[i]];
    pushHistory();
    saveCanvasState();
    render();
  }
}
function deleteSelected() {
  if (!selectedId) return;
  objects = objects.filter((o) => o.id !== selectedId);
  selectedId = null;
  pushHistory();
  saveCanvasState();
  render();
}

function createTextInput(screenPt, world) {
  const input = document.createElement("textarea");
  input.className = "canvas-text-input";
  const rect = canvas.getBoundingClientRect();
  input.style.left = rect.left + screenPt.x + "px";
  input.style.top = rect.top + screenPt.y + "px";
  input.style.color = currentColor;
  const fontSize = Math.max(14, currentSize * 4);
  input.style.fontSize = fontSize + "px";
  document.body.appendChild(input);
  input.focus();
  let committed = false;
  function commit() {
    if (committed) return;
    committed = true;
    const val = input.value.trim();
    if (document.body.contains(input)) document.body.removeChild(input);
    if (val) {
      objects.push({
        id: uid(),
        type: "text",
        x: world.x,
        y: world.y,
        text: val,
        color: currentColor,
        fontSize: fontSize,
        lineWidth: currentSize,
      });
      pushHistory();
      saveCanvasState();
      render();
    }
  }
  input.addEventListener("blur", commit);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      input.blur();
    }
    if (e.key === "Escape") {
      committed = true;
      if (document.body.contains(input)) document.body.removeChild(input);
    }
  });
}

canvas.addEventListener("pointerdown", (e) => {
  if (!currentNotebook) return;
  canvas.setPointerCapture(e.pointerId);
  const screenPt = getScreenPos(e);
  const world = screenToWorld(screenPt.x, screenPt.y);

  if (e.button === 1 || currentTool === "pan") {
    panning = true;
    panStart = { x: e.clientX, y: e.clientY };
    panOffsetStart = { ...panOffset };
    canvas.style.cursor = "grabbing";
    return;
  }

  if (currentTool === "select") {
    if (selectedId) {
      const obj = objects.find((o) => o.id === selectedId);
      if (obj) {
        const handle = hitHandle(obj, screenPt);
        if (handle) {
          dragMode = "resize";
          resizeHandle = handle;
          origSnapshot = clone(obj);
          dragStart = world;
          return;
        }
      }
    }
    const hit = hitTestObject(world);
    if (hit) {
      selectedId = hit.id;
      dragMode = "move";
      origSnapshot = clone(hit);
      dragStart = world;
    } else {
      selectedId = null;
    }
    render();
    return;
  }

  if (currentTool === "text") {
    createTextInput(screenPt, world);
    return;
  }

  isPointerDown = true;
  const sx = snapVal(world.x);
  const sy = snapVal(world.y);
  startPt = { x: sx, y: sy };
  if (currentTool === "pen" || currentTool === "eraser") {
    drawingObj = {
      id: uid(),
      type: currentTool,
      points: [world],
      color: currentColor,
      lineWidth: currentSize,
    };
  } else {
    drawingObj = {
      id: uid(),
      type: currentTool,
      x: sx,
      y: sy,
      w: 0,
      h: 0,
      color: currentColor,
      lineWidth: currentSize,
    };
  }
});

canvas.addEventListener("pointermove", (e) => {
  const screenPt = getScreenPos(e);
  const world = screenToWorld(screenPt.x, screenPt.y);

  if (panning) {
    panOffset.x = panOffsetStart.x + (e.clientX - panStart.x);
    panOffset.y = panOffsetStart.y + (e.clientY - panStart.y);
    render();
    return;
  }

  if (dragMode === "move" && selectedId) {
    const obj = objects.find((o) => o.id === selectedId);
    if (obj)
      applyMove(
        obj,
        origSnapshot,
        world.x - dragStart.x,
        world.y - dragStart.y,
      );
    render();
    return;
  }
  if (dragMode === "resize" && selectedId) {
    const obj = objects.find((o) => o.id === selectedId);
    if (obj) applyResize(obj, origSnapshot, resizeHandle, world);
    render();
    return;
  }

  if (!isPointerDown || !drawingObj) return;
  if (currentTool === "pen" || currentTool === "eraser") {
    drawingObj.points.push(world);
  } else {
    const sx = snapVal(world.x);
    const sy = snapVal(world.y);
    const w = sx - startPt.x;
    const h = sy - startPt.y;
    if (currentTool === "line" || currentTool === "arrow") {
      drawingObj.x = startPt.x;
      drawingObj.y = startPt.y;
      drawingObj.w = w;
      drawingObj.h = h;
    } else {
      drawingObj.x = Math.min(startPt.x, sx);
      drawingObj.y = Math.min(startPt.y, sy);
      drawingObj.w = Math.abs(w);
      drawingObj.h = Math.abs(h);
    }
  }
  render();
});

function finishPointer() {
  if (panning) {
    panning = false;
    canvas.style.cursor = currentTool === "pan" ? "grab" : canvas.style.cursor;
    return;
  }
  if (dragMode) {
    dragMode = null;
    resizeHandle = null;
    pushHistory();
    saveCanvasState();
    render();
    return;
  }
  if (!isPointerDown) return;
  isPointerDown = false;
  if (drawingObj) {
    if (currentTool === "pen" || currentTool === "eraser") {
      if (drawingObj.points.length > 1) objects.push(drawingObj);
    } else if (Math.abs(drawingObj.w) > 2 || Math.abs(drawingObj.h) > 2) {
      objects.push(drawingObj);
    }
    drawingObj = null;
    pushHistory();
    saveCanvasState();
  }
  render();
}
canvas.addEventListener("pointerup", finishPointer);
canvas.addEventListener("pointercancel", finishPointer);

canvas.addEventListener(
  "wheel",
  (e) => {
    if (!currentNotebook) return;
    e.preventDefault();
    const screenPt = getScreenPos(e);
    const worldBefore = screenToWorld(screenPt.x, screenPt.y);
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    zoom = Math.min(5, Math.max(0.2, zoom * factor));
    const worldAfter = screenToWorld(screenPt.x, screenPt.y);
    panOffset.x += (worldAfter.x - worldBefore.x) * zoom;
    panOffset.y += (worldAfter.y - worldBefore.y) * zoom;
    updateZoomLabel();
    render();
  },
  { passive: false },
);

colorPicker.addEventListener("input", (e) => {
  currentColor = e.target.value;
});
brushSize.addEventListener("input", (e) => {
  currentSize = Number(e.target.value);
  brushValue.textContent = currentSize + "px";
});
clearCanvasBtn.addEventListener("click", () => {
  if (!currentNotebook) return;
  objects = [];
  selectedId = null;
  pushHistory();
  saveCanvasState();
  render();
});

function exportPNG() {
  if (!currentNotebook) return;
  const off = document.createElement("canvas");
  off.width = canvas.width;
  off.height = canvas.height;
  const octx = off.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  octx.setTransform(
    zoom * dpr,
    0,
    0,
    zoom * dpr,
    panOffset.x * dpr,
    panOffset.y * dpr,
  );
  objects.forEach((o) => drawObjectOn(octx, o));
  const url = off.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = `${currentNotebook.title}-canvas.png`;
  a.click();
}
function exportCanvasJSON() {
  if (!currentNotebook) return;
  const data = JSON.stringify(objects, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${currentNotebook.title}-canvas.json`;
  a.click();
  URL.revokeObjectURL(url);
}
function importCanvasJSON(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!Array.isArray(parsed)) throw new Error("invalid");
      objects = parsed;
      selectedId = null;
      pushHistory();
      saveCanvasState();
      render();
    } catch {
      alert("Invalid canvas JSON file.");
    }
  };
  reader.readAsText(file);
}

function exportNotebook() {
  if (!currentNotebook) return;
  const data = JSON.stringify(currentNotebook, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${currentNotebook.title}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
function importNotebook(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const notebook = JSON.parse(e.target.result);
      notebook.id = Date.now();
      if (!notebook.canvasObjects) notebook.canvasObjects = [];
      notebooks.unshift(notebook);
      renderNotebooks();
      loadNotebook(notebook.id);
      showSaveStatus();
    } catch {
      alert("Invalid notebook file.");
    }
  };
  reader.readAsText(file);
}

document.addEventListener("keydown", (e) => {
  const tag = document.activeElement ? document.activeElement.tagName : "";
  const typing = tag === "INPUT" || tag === "TEXTAREA";
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    showSaveStatus();
    return;
  }
  if (typing) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (
    (e.ctrlKey || e.metaKey) &&
    (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))
  ) {
    e.preventDefault();
    redo();
  } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
    e.preventDefault();
    deleteSelected();
  }
});

window.addEventListener("beforeunload", () => saveNotebooks());
window.addEventListener("storage", () => {
  notebooks = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  if (notebooks.length === 0) {
    createNotebook("My Notebook");
    return;
  }
  renderNotebooks();
  loadNotebook(notebooks[0].id);
});
window.addEventListener("resize", resizeCanvas);
setInterval(() => {
  if (currentNotebook) saveNotebooks();
}, 30000);

buildExtraCanvasControls();
setTool("pen");
brushValue.textContent = brushSize.value + "px";
currentColor = colorPicker.value;
currentSize = Number(brushSize.value);

if (notebooks.length === 0) {
  createNotebook("My Notebook");
} else {
  renderNotebooks();
  loadNotebook(notebooks[0].id);
}
