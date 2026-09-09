import * as pdfjsLib from "./node_modules/pdfjs-dist/build/pdf.min.mjs";
import { PDFDocument } from "./node_modules/pdf-lib/dist/pdf-lib.esm.js";

pdfjsLib.GlobalWorkerOptions.workerSrc =
  new URL("./node_modules/pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;

const $ = id => document.getElementById(id);
let pdfBytes = null, pdfDoc = null, pageImages = [], lots = [], folder = null;

$("openBtn").onclick = () => $("fileInput").click();
$("dropZone").onclick = e => { if (e.target === $("dropZone") || e.target.closest(".drop") === $("dropZone")) $("fileInput").click(); };
$("fileInput").onchange = e => e.target.files[0] && loadFile(e.target.files[0]);

["dragenter","dragover"].forEach(ev => $("dropZone").addEventListener(ev, e => { e.preventDefault(); $("dropZone").classList.add("drag"); }));
["dragleave","drop"].forEach(ev => $("dropZone").addEventListener(ev, e => { e.preventDefault(); $("dropZone").classList.remove("drag"); }));
$("dropZone").addEventListener("drop", e => {
  const f = [...e.dataTransfer.files].find(x => x.type === "application/pdf" || x.name.toLowerCase().endsWith(".pdf"));
  if (f) loadFile(f);
});
$("detectBtn").onclick = detectTours;
$("folderBtn").onclick = async () => {
  folder = await window.pdfApp.chooseFolder();
  if (folder) $("folderPath").textContent = folder;
  updateExport();
};
$("exportBtn").onclick = exportLots;

async function loadFile(file) {
  try {
    $("status").textContent = "Chargement du PDF…";
  const originalBuffer = await file.arrayBuffer();

// On conserve l'original sous forme d'ArrayBuffer pour pdf-lib
pdfBytes = originalBuffer;

// Copie indépendante donnée à PDF.js
const pdfJsBytes = new Uint8Array(originalBuffer.slice(0));

pdfDoc = await pdfjsLib.getDocument({
  data: pdfJsBytes
}).promise;
    pageImages = [];
    $("fileName").textContent = file.name;
    $("pageCount").textContent = `• ${pdfDoc.numPages} pages`;
    $("dropZone").classList.add("hidden");
    $("workspace").classList.remove("hidden");
    await renderPages();
    detectTours();
  } catch (err) {
    alert("Impossible de lire ce PDF : " + err.message);
  }
}

async function renderPages() {
  const container = $("pages"); container.innerHTML = "";
  for (let i=1; i<=pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const viewport = page.getViewport({scale: 0.75});
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width; canvas.height = viewport.height;
    await page.render({canvasContext: canvas.getContext("2d"), viewport}).promise;
    pageImages.push(canvas.toDataURL("image/jpeg", .85));
    const card = document.createElement("div");
    card.className = "pageCard"; card.dataset.page = i;
    card.innerHTML = `<div class="pageNum"><span>Page ${i}</span><span class="badge">PDF</span></div>`;
    card.prepend(canvas);
    card.onclick = () => card.classList.toggle("selected");
    container.appendChild(card);
  }
}

async function getPageText(n) {
  const page = await pdfDoc.getPage(n);
  const content = await page.getTextContent();
  return content.items.map(x => x.str).join(" ").replace(/\s+/g, " ").trim();
}

async function detectTours() {
  if (!pdfDoc) return;

  $("status").textContent = "Analyse des pages et détection des tournées…";

  const texts = [];

  for (let i = 1; i <= pdfDoc.numPages; i++) {
    texts.push(await getPageText(i));
  }

  // Liste des tournées reconnues automatiquement.
  // L'ordre dans cette liste n'a aucune importance :
  // l'ordre réel du PDF sera conservé.
  const tourNames = [
    "CARHAIX 1",
    "CARHAIX 2",
    "CARHAIX 3",
    "RENNES 1",
    "RENNES 2",
    "RENNES 3",
    "RENNES 4",
    "RENNES 5",
    "CAEN",
    "ANGERS",
    "NANTES 1",
    "NANTES 2",
    "NANTES 3"
  ];

  // Détecte la tournée présente sur chaque page.
  const detectedPages = texts.map((text) => {
    const normalizedText = text
      .toUpperCase()
      .replace(/\s+/g, " ")
      .trim();

    for (const name of tourNames) {
      const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`\\b${escapedName}\\b`, "i");

      if (re.test(normalizedText)) {
        return name;
      }
    }

    return null;
  });

  // Création des débuts de tournées.
  // Une tournée peut apparaître sur plusieurs pages consécutives :
  // on ne crée donc un nouveau lot que lorsque la tournée détectée change.
  const starts = [];
  let previousTour = null;

  detectedPages.forEach((tourName, index) => {
    if (tourName && tourName !== previousTour) {
      starts.push({
        page: index + 1,
        name: tourName
      });
    }

    if (tourName) {
      previousTour = tourName;
    }
  });

  lots = [];

  // Création des lots à partir des débuts détectés.
  for (let i = 0; i < starts.length; i++) {
    const startPage = starts[i].page;
    const nextStart = starts[i + 1]?.page ?? (pdfDoc.numPages + 1);

    const pages = [];

    for (let p = startPage; p < nextStart; p++) {
      pages.push(p);
    }

    lots.push({
      name: starts[i].name,
      pages
    });
  }

  // Si aucune tournée connue n'a été détectée,
  // on conserve le comportement actuel : un seul PDF.
  if (!lots.length) {
    lots = [{
      name: "PDF 1",
      pages: Array.from(
        { length: pdfDoc.numPages },
        (_, i) => i + 1
      )
    }];

    $("status").textContent =
      "Aucune tournée connue détectée : un lot unique a été créé. Vous pouvez modifier les pages manuellement.";

  } else {
    const assigned = new Set(
      lots.flatMap(l => l.pages)
    );

    const missing = Array.from(
      { length: pdfDoc.numPages },
      (_, i) => i + 1
    ).filter(p => !assigned.has(p));

    $("status").textContent =
      `${lots.length} tournée(s) détectée(s). ` +
      `${missing.length
        ? `Pages non affectées : ${missing.join(", ")}. `
        : "Toutes les pages sont affectées. "
      }Vérifiez avant export.`;
  }

  renderLots();
  updateExport();
}
function renderLots() {
  const c = $("lots"); c.innerHTML = "";
  lots.forEach((lot, idx) => {
    const div = document.createElement("div"); div.className="lot";
    div.innerHTML = `
      <div class="lotHead">
        <input value="${escapeHtml(lot.name)}" aria-label="Nom du PDF">
      </div>
      <div class="lotPages">
        Pages : <strong>${lot.pages.join(" • ")}</strong>
        <button type="button">Modifier</button>
      </div>`;
    const input = div.querySelector("input");
    input.oninput = () => { lots[idx].name = input.value; updateExport(); };
    div.querySelector("button").onclick = () => editLot(idx);
    c.appendChild(div);
  });
  updatePageHighlights();
}

function editLot(idx) {
  const raw = prompt(`Pages du PDF "${lots[idx].name}" (ex. 1,2,3 ou 1-3)`, lots[idx].pages.join(","));
  if (raw === null) return;
  try {
    const pages = parsePages(raw, pdfDoc.numPages);
    if (!pages.length) throw new Error();
    lots[idx].pages = pages;
    renderLots();
  } catch { alert("Format de pages invalide."); }
}

function parsePages(s, max) {
  const out = new Set();
  for (const part of s.split(",")) {
    const x=part.trim();
    if (!x) continue;
    if (x.includes("-")) {
      let [a,b]=x.split("-").map(Number); if (!Number.isInteger(a)||!Number.isInteger(b)) throw 0;
      if (a>b) [a,b]=[b,a];
      for(let p=a;p<=b;p++) if(p>=1&&p<=max) out.add(p);
    } else {
      const p=Number(x); if(!Number.isInteger(p)||p<1||p>max) throw 0; out.add(p);
    }
  }
  return [...out].sort((a,b)=>a-b);
}

function updatePageHighlights() {
  document.querySelectorAll(".pageCard").forEach(card => {
    const p=Number(card.dataset.page);
    card.classList.toggle("selected", lots.some(l=>l.pages.includes(p)));
  });
}

function updateExport() {
  $("exportBtn").disabled = !pdfBytes || !lots.length || !folder || lots.some(l=>!l.name.trim()||!l.pages.length);
}

async function exportLots() {
  if (!folder) {
    alert("Choisissez d'abord un dossier de destination.");
    return;
  }

  $("exportBtn").disabled = true;

   try {
  console.log("PDF export - taille :", pdfBytes?.byteLength);

const header = pdfBytes
  ? new TextDecoder().decode(new Uint8Array(pdfBytes).slice(0, 8))
  : "NULL";

console.log("PDF export - en-tête :", header);

const src = await PDFDocument.load(pdfBytes);

    for (let i = 0; i < lots.length; i++) {
      $("status").textContent =
        `Export ${i + 1}/${lots.length} : ${lots[i].name}…`;

      const out = await PDFDocument.create();

      const copied = await out.copyPages(
        src,
        lots[i].pages.map(p => p - 1)
      );

      copied.forEach(p => out.addPage(p));

      const bytes = await out.save();

      // Conversion explicite pour le transfert vers Electron
      const bytesArray = Array.from(bytes);

      await window.pdfApp.savePdf({
        suggestedName: `${sanitize(lots[i].name)}.pdf`,
        bytes: bytesArray,
        folder
      });
    }

    $("status").textContent =
      `✓ ${lots.length} PDF exporté(s) dans le dossier choisi.`;

  } catch (e) {
    alert("Erreur pendant l'export : " + e.message);
    $("status").textContent = "Export interrompu.";

  } finally {
    updateExport();
  }
}

function sanitize(s) { return s.replace(/[<>:"/\\|?*]/g,"_").trim() || "PDF"; }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
