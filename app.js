// Kia PV5 technische Basisdaten (Quellen: Kia DE 2026, EV-Database, ADAC)
const MODELS = {
  "71": {
    netKwh: 67.0,       // 71,2 kWh brutto
    avgDcKw: 85,        // Ø Ladeleistung 10–80 % (~33 Min. für 46,9 kWh)
    defaultPrice: 42690 // Listenpreis Passenger 71,2 kWh
  },
  "51": {
    netKwh: 48.5,       // 51,5 kWh brutto
    avgDcKw: 75,        // Ø Ladeleistung 10–80 % (~27 Min. für 34,0 kWh)
    defaultPrice: 38690 // Listenpreis Passenger 51,5 kWh
  }
};

// Realistischer Grundverbrauch Kia PV5 (kWh/100 km ohne Nebenverbraucher)
function highwayConsumption(speedKmh) {
  // Van-Aerodynamik: 90->18.0, 110->22.2, 120->24.8, 130->27.8, 135->29.5
  return 11.2 + 0.00084 * speedKmh * speedKmh + 0.015 * speedKmh;
}
const LAND_BASE_KWH = 16.5;   // Landstraße (~70 km/h Ø)
const STADT_BASE_KWH = 14.5;  // Stadt (~32 km/h Ø, starke Rekuperation)

const $ = (id) => document.getElementById(id);

function formatDuration(hours) {
  const totalMin = Math.round(hours * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h} Std. ${m} Min.` : `${m} Min.`;
}

function calculate() {
  const model = MODELS[$("variante").value];
  const distKm = Math.max(1, parseFloat($("distanz").value) || 0);
  const speed = parseFloat($("speed").value) || 120;
  $("speedVal").textContent = `${speed} km/h`;

  // Streckenanteile normieren (falls Summe != 100)
  const rawA = Math.max(0, parseFloat($("pctAutobahn").value) || 0);
  const rawL = Math.max(0, parseFloat($("pctLand").value) || 0);
  const rawS = Math.max(0, parseFloat($("pctStadt").value) || 0);
  const sum = rawA + rawL + rawS || 100;
  const shareA = rawA / sum;
  const shareL = rawL / sum;
  const shareS = rawS / sum;

  const kmA = distKm * shareA;
  const kmL = distKm * shareL;
  const kmS = distKm * shareS;

  // Realistische Durchschnittsgeschwindigkeiten je Straßentyp
  const vA = speed * 0.92; // Autobahn inkl. Baustellen/Verkehr
  const vL = 70;           // Landstraße inkl. Ortsdurchfahrten
  const vS = 32;           // Stadtverkehr inkl. Ampeln

  const hoursA = kmA / vA;
  const hoursL = kmL / vL;
  const hoursS = kmS / vS;
  const driveHours = hoursA + hoursL + hoursS;

  // Zusatzverbraucher in kW -> verbrauchen Energie proportional zur Fahrzeit!
  let auxKw = 0;
  if ($("ac").checked) auxKw += 1.0;
  if ($("heizung").checked) auxKw += 2.5;
  if ($("sitzheizung").checked) auxKw += 0.15;

  // Verbrauch je Segment (inkl. zeitabhängiger Nebenverbraucher)
  const consA = highwayConsumption(speed) + (auxKw * 100) / vA;
  const consL = LAND_BASE_KWH + (auxKw * 100) / vL;
  const consS = STADT_BASE_KWH + (auxKw * 100) / vS;

  const totalEnergyKwh = (kmA * consA + kmL * consL + kmS * consS) / 100;
  const kwhPer100 = (totalEnergyKwh / distKm) * 100;

  // Nutzbare Energie: Start 100 % -> Ziel/Stopp mind. 10 %
  const firstLegKwh = model.netKwh * 0.90;
  const chargeWindowKwh = model.netKwh * 0.70; // 10 % -> 80 %
  const maxRangeKm = (firstLegKwh / kwhPer100) * 100;

  // Ladestopps & Ladezeit
  let stops = 0;
  let dcEnergyKwh = 0;
  let chargeHours = 0;

  if (totalEnergyKwh > firstLegKwh) {
    const neededAfterStart = totalEnergyKwh - firstLegKwh;
    stops = Math.ceil(neededAfterStart / chargeWindowKwh);
    dcEnergyKwh = neededAfterStart;
    // Pro Stopp: reine Ladezeit + 4 Min. An-/Abstecken
    chargeHours = (dcEnergyKwh / model.avgDcKw) + (stops * 4) / 60;
  }

  const totalHours = driveHours + chargeHours;
  const effectiveSpeed = distKm / totalHours;

  // Stromkosten (inkl. ~8 % Ladeverluste)
  const preisAc = parseFloat($("preisAc").value) || 0.35;
  const preisDc = parseFloat($("preisDc").value) || 0.55;
  const acEnergyKwh = Math.min(totalEnergyKwh, firstLegKwh);
  const stromKosten = (acEnergyKwh * preisAc + dcEnergyKwh * preisDc) * 1.08;

  // Fahrzeugkosten / Wertverlust pro km (Restwert dynamisch nach Haltedauer: 0,84^Jahre, mind. 5 %)
  const kaufpreis = parseFloat($("kaufpreis").value) || model.defaultPrice;
  const haltedauer = Math.max(1, parseFloat($("haltedauer").value) || 15);
  const jahresKm = Math.max(1000, parseFloat($("jahresKm").value) || 15000);
  const pv5FixJahr = Math.max(0, parseFloat($("pv5FixJahr").value) || 0);
  const gesamtKmHaltung = haltedauer * jahresKm;

  const restwertFaktor = Math.max(0.05, Math.pow(0.85, haltedauer));
  const wertverlustGesamt = kaufpreis * (1 - restwertFaktor);
  const wertverlustProKm = wertverlustGesamt / gesamtKmHaltung;
  const pv5FixProKm = pv5FixJahr / jahresKm;
  const fixUndWartungProKm = wertverlustProKm + pv5FixProKm + 0.04;

  const stromProKm = stromKosten / distKm;
  const gesamtProKm = stromProKm + fixUndWartungProKm;
  const reisekostenGesamt = gesamtProKm * distKm;
  const kostenProStunde = reisekostenGesamt / totalHours;

  // Vergleich: Alter Diesel (9 l/100 km, 2 €/l, 2.000 € Reparatur/Jahr, Steuer+Vers.)
  const dieselL = Math.max(0, parseFloat($("dieselVerbrauch").value) || 0);
  const dieselPreis = Math.max(0, parseFloat($("dieselPreis").value) || 0);
  const dieselRepJahr = Math.max(0, parseFloat($("dieselReparatur").value) || 0);
  const dieselFixJahr = Math.max(0, parseFloat($("dieselFixJahr").value) || 0);
  const dieselSpritProKm = (dieselL / 100) * dieselPreis;
  const dieselFixUndRepProKm = (dieselRepJahr + dieselFixJahr) / jahresKm;
  const dieselProKm = dieselSpritProKm + dieselFixUndRepProKm;
  const dieselFahrt = dieselProKm * distKm;
  const dieselSpritFahrt = dieselSpritProKm * distKm;

  // Differenz Einzelfahrt (positiv = PV5 günstiger)
  const diffFahrt = dieselFahrt - reisekostenGesamt;

  // Jahresvergleich auf Basis Alltags-Mix (19,0 kWh/100 km, 80 % AC / 20 % DC, inkl. 8 % Ladeverluste)
  const pv5AlltagStromPreis = 0.80 * preisAc + 0.20 * preisDc;
  const pv5AlltagStromJahr = (jahresKm / 100) * 19.0 * pv5AlltagStromPreis * 1.08;
  const pv5JahrGesamt = pv5AlltagStromJahr + (wertverlustGesamt / haltedauer) + pv5FixJahr + (jahresKm * 0.04);
  const dieselJahrGesamt = (jahresKm * dieselSpritProKm) + dieselRepJahr + dieselFixJahr;
  const diffJahr = dieselJahrGesamt - pv5JahrGesamt;

  // Ausgabe aktualisieren
  $("outVerbrauch").textContent = `${kwhPer100.toFixed(1)} kWh/100 km`;
  $("outVerbrauchDetail").textContent = `AB ${consA.toFixed(1)} · Land ${consL.toFixed(1)} · Stadt ${consS.toFixed(1)}`;
  $("outReichweite").textContent = `${Math.round(maxRangeKm)} km`;
  $("outStopps").textContent = stops === 0 ? "Kein Stopp nötig" : `${stops} ${stops === 1 ? "Stopp" : "Stopps"}`;
  $("outLadezeit").textContent = stops === 0
    ? "Direktfahrt möglich"
    : `Ladezeit: ${formatDuration(chargeHours)} (Ø ${Math.round((chargeHours * 60) / stops)} Min./Stopp)`;
  $("outZeit").textContent = formatDuration(totalHours);
  $("outSchnitt").textContent = `Fahrt: ${formatDuration(driveHours)} · Ø ${Math.round(effectiveSpeed)} km/h`;
  $("outReisekosten").textContent = `${reisekostenGesamt.toFixed(2)} €`;
  $("outStromkosten").textContent = `Strom: ${stromKosten.toFixed(2)} € · Fahrzeug: ${(fixUndWartungProKm * distKm).toFixed(2)} €`;
  $("outKmKosten").textContent = `${gesamtProKm.toFixed(2)} €/km`;
  $("outStundenKosten").textContent = `${kostenProStunde.toFixed(2)} €/Std. (Strom: ${stromProKm.toFixed(2)} €/km)`;

  $("outDieselFahrt").textContent = `${dieselFahrt.toFixed(2)} € (${dieselProKm.toFixed(2)} €/km)`;
  $("outDieselDetail").textContent = `Sprit: ${dieselSpritFahrt.toFixed(2)} € · Rep./Fix: ${(dieselFixUndRepProKm * distKm).toFixed(2)} €`;
  $("outDiffFahrt").textContent = diffFahrt >= 0
    ? `Nur diese Reise: PV5 spart ${diffFahrt.toFixed(2)} €`
    : `Nur diese Reise: Diesel spart ${Math.abs(diffFahrt).toFixed(2)} €`;
  $("outDiffJahr").textContent = diffJahr >= 0
    ? `Alltag: PV5 spart ~${Math.round(diffJahr)} €/J. (${Math.round(diffJahr * haltedauer)} € / ${haltedauer} J.)`
    : `Alltag: Diesel spart ~${Math.round(Math.abs(diffJahr))} €/J. (${Math.round(Math.abs(diffJahr) * haltedauer)} € / ${haltedauer} J.)`;
  $("outAnnahmen").textContent =
    `Annahmen: Start 100 % SoC, Laden 10→80 % (Ø ${model.avgDcKw} kW DC), Ziel mind. 10 %. Restwert nach ${haltedauer} J.: ca. ${Math.round(restwertFaktor * 100)} % (${Math.round(kaufpreis * restwertFaktor)} €) + 0,04 €/km Wartung/Reifen. Jahreskosten: PV5 ~${Math.round(pv5JahrGesamt)} € vs. Diesel ~${Math.round(dieselJahrGesamt)} €.`;

  // 5. Mobilitäts-Vergleich: Fahrrad vs. Zug vs. Kia PV5 (abhängig von Personenanzahl)
  const personen = Math.max(1, parseInt($("personen").value, 10) || 1);
  const zugPreis100 = Math.max(0, parseFloat($("zugPreis100").value) || 0);
  const radPreis = Math.max(0, parseFloat($("radPreis").value) || 0);
  const radJahre = Math.max(1, parseFloat($("radJahre").value) || 20);
  const radWartung = Math.max(0, parseFloat($("radWartung").value) || 0);
  const radKmJahr = Math.max(100, parseFloat($("radKmJahr").value) || 6000);
  const pv5Modus = $("pv5Modus").value;

  const radProKmPers = (radPreis / radJahre + radWartung) / radKmJahr;
  const radGesamt = radProKmPers * distKm * personen;
  const radStunden = distKm / 20;

  const zugGesamt = (distKm / 100) * zugPreis100 * personen;
  const pv5GrenzGesamt = stromKosten + distKm * 0.04;
  const pv5Vergleich = pv5Modus === "grenz" ? pv5GrenzGesamt : reisekostenGesamt;

  $("outMobRad").textContent = `${radGesamt.toFixed(2)} €`;
  $("outMobRadDetail").textContent = `${(radGesamt / personen).toFixed(2)} €/Pers. (${radProKmPers.toFixed(3)} €/km) · ~${formatDuration(radStunden)}`;
  $("outMobZug").textContent = `${zugGesamt.toFixed(2)} €`;
  $("outMobZugDetail").textContent = `${(zugGesamt / personen).toFixed(2)} €/Pers. (${(zugPreis100 / 100).toFixed(2)} €/km)`;
  $("outMobPv5").textContent = `${pv5Vergleich.toFixed(2)} €`;
  $("outMobPv5Detail").textContent = `${(pv5Vergleich / personen).toFixed(2)} €/Pers. (${(pv5Vergleich / distKm).toFixed(2)} €/km · ${pv5Modus === "grenz" ? "Grenzkosten" : "Vollkosten"})`;

  const options = [
    { id: "kpiRad", name: "Fahrrad", cost: radGesamt },
    { id: "kpiZug", name: "Zug (Bahn)", cost: zugGesamt },
    { id: "kpiPv5", name: "Kia PV5", cost: pv5Vergleich }
  ];
  options.sort((a, b) => a.cost - b.cost);
  const winner = options[0];
  options.forEach((o) => $(o.id).classList.toggle("highlight", o.id === winner.id));

  const radHinweis = distKm > 80 && winner.id === "kpiRad"
    ? ` (Hinweis: ${distKm} km sind per Rad eher Mehrtagestour – für Motorisierte ist ${options[1].name} mit ${options[1].cost.toFixed(2)} € günstiger)`
    : "";
  $("mobSieger").textContent = `Am günstigsten (${personen} ${personen === 1 ? "Person" : "Personen"}, ${distKm} km): ${winner.name} mit ${winner.cost.toFixed(2)} €${radHinweis}`;
}

// Kostenloses Geocoding (Nominatim) + Routing (OSRM inkl. Steps für Autobahn/Land/Stadt)
async function geocode(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { "Accept-Language": "de" } });
  const data = await res.json();
  if (!data.length) throw new Error(`Ort nicht gefunden: ${query}`);
  return { lat: data[0].lat, lon: data[0].lon, name: data[0].display_name.split(",")[0] };
}

function classifyRoadShares(steps) {
  let dA = 0, dL = 0, dS = 0;
  for (const s of steps) {
    const dist = s.distance || 0;
    const dur = s.duration || 0;
    if (dist <= 0) continue;
    const speedKmh = dur > 0 ? (dist / dur) * 3.6 : 50;
    const ref = (s.ref || "").toUpperCase();
    // Autobahn: A-Nummer oder hohes Tempo (>= 85 km/h)
    if (/^A\s?\d/.test(ref) || speedKmh >= 85) {
      dA += dist;
    } else if (speedKmh >= 50) {
      dL += dist;
    } else {
      dS += dist;
    }
  }
  const total = dA + dL + dS || 1;
  const pA = Math.round((dA / total) * 100);
  const pL = Math.round((dL / total) * 100);
  const pS = Math.max(0, 100 - pA - pL);
  return { pA, pL, pS };
}

async function fetchRoute() {
  const start = $("start").value.trim();
  const ziel = $("ziel").value.trim();
  const status = $("routeStatus");
  const btn = $("routeBtn");
  if (!start || !ziel) return;

  btn.disabled = true;
  status.textContent = "Suche Route & Streckenprofil über OpenStreetMap…";
  try {
    const [p1, p2] = await Promise.all([geocode(start), geocode(ziel)]);
    const routeUrl = `https://router.project-osrm.org/route/v1/driving/${p1.lon},${p1.lat};${p2.lon},${p2.lat}?overview=false&steps=true`;
    const res = await fetch(routeUrl);
    const data = await res.json();
    if (!data.routes?.length) throw new Error("Keine Straßenroute gefunden.");
    const route = data.routes[0];
    const km = Math.round(route.distance / 1000);
    const steps = route.legs.flatMap((leg) => leg.steps || []);
    const { pA, pL, pS } = classifyRoadShares(steps);

    $("distanz").value = km;
    $("pctAutobahn").value = pA;
    $("pctLand").value = pL;
    $("pctStadt").value = pS;
    status.textContent = `Route: ${p1.name} → ${p2.name} (${km} km · ${pA}% AB, ${pL}% Land, ${pS}% Stadt).`;
    calculate();
  } catch (err) {
    status.textContent = `Hinweis: ${err.message} – Distanz & Anteile können direkt eingegeben werden.`;
  } finally {
    btn.disabled = false;
  }
}

// Beispieladressen (persönliche Orte werden ausschließlich lokal im Browser via localStorage gespeichert)
const STORAGE_KEY = "kia_pv5_addresses_v1";
const DEFAULT_ADDRESSES = [
  { label: "Home", address: "München" },
  { label: "Arbeiten", address: "Augsburg" },
  { label: "Wochenende", address: "Garmisch-Partenkirchen" },
  { label: "Urlaub", address: "Hamburg" }
];

function loadAddresses() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved) && saved.length) return saved;
  } catch {}
  return DEFAULT_ADDRESSES.map((a) => ({ ...a }));
}

let addresses = loadAddresses();

function saveAddresses() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(addresses));
    const hint = $("addrSavedHint");
    if (hint) {
      hint.textContent = "Lokal gespeichert ✓";
      setTimeout(() => { hint.textContent = ""; }, 2000);
    }
  } catch {}
}

function renderAddresses() {
  // Dropdowns für Start & Ziel befüllen
  for (const selId of ["startPreset", "zielPreset"]) {
    const sel = $(selId);
    sel.innerHTML = `<option value="">– Gespeicherte Adresse wählen –</option>` +
      addresses.map((a, i) => `<option value="${i}">${a.label}: ${a.address}</option>`).join("");
  }

  // Schnellwahl-Chips (setzt Ziel & berechnet Route direkt ab aktuellem Start)
  const chips = $("quickChips");
  chips.innerHTML = "";
  addresses.forEach((a, i) => {
    if (i === 0) return; // Home ist Standard-Start
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.textContent = `→ ${a.label}`;
    btn.title = a.address;
    btn.addEventListener("click", () => {
      if (!$("start").value.trim() && addresses[0]) $("start").value = addresses[0].address;
      $("ziel").value = a.address;
      fetchRoute();
    });
    chips.appendChild(btn);
  });

  // Editor-Zeilen rendern
  const list = $("addrList");
  list.innerHTML = "";
  addresses.forEach((a, i) => {
    const row = document.createElement("div");
    row.className = "addr-row";

    const inpLabel = document.createElement("input");
    inpLabel.type = "text";
    inpLabel.value = a.label;
    inpLabel.placeholder = "Name (z. B. Home)";
    inpLabel.addEventListener("change", () => {
      addresses[i].label = inpLabel.value.trim() || "Ort";
      saveAddresses();
      renderAddresses();
    });

    const inpAddr = document.createElement("input");
    inpAddr.type = "text";
    inpAddr.value = a.address;
    inpAddr.placeholder = "Adresse / Ort";
    inpAddr.addEventListener("change", () => {
      addresses[i].address = inpAddr.value.trim();
      saveAddresses();
      renderAddresses();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-secondary";
    delBtn.textContent = "✕";
    delBtn.title = "Löschen";
    delBtn.addEventListener("click", () => {
      addresses.splice(i, 1);
      saveAddresses();
      renderAddresses();
    });

    row.append(inpLabel, inpAddr, delBtn);
    list.appendChild(row);
  });
}

// Events
$("startPreset").addEventListener("change", (e) => {
  const item = addresses[e.target.value];
  if (item) { $("start").value = item.address; e.target.value = ""; }
});
$("zielPreset").addEventListener("change", (e) => {
  const item = addresses[e.target.value];
  if (item) { $("ziel").value = item.address; e.target.value = ""; fetchRoute(); }
});
$("addrEditBtn").addEventListener("click", () => {
  const ed = $("addrEditor");
  const hidden = ed.classList.toggle("hidden");
  $("addrEditBtn").textContent = hidden ? "Adressen bearbeiten" : "Fertig";
});
$("addrAddBtn").addEventListener("click", () => {
  addresses.push({ label: `Ort ${addresses.length + 1}`, address: "" });
  saveAddresses();
  renderAddresses();
});
function showAddrHint(msg) {
  const hint = $("addrSavedHint");
  if (!hint) return;
  hint.textContent = msg;
  setTimeout(() => { if (hint.textContent === msg) hint.textContent = ""; }, 3000);
}

$("addrExportBtn").addEventListener("click", async () => {
  const code = JSON.stringify(addresses);
  const box = $("addrIoBox");
  const ta = $("addrCodeInput");
  box.classList.remove("hidden");
  ta.value = code;
  ta.focus();
  ta.select();
  try {
    await navigator.clipboard.writeText(code);
    showAddrHint("Export-Code kopiert ✓");
  } catch {
    showAddrHint("Code unten markiert – einfach kopieren");
  }
});
$("addrImportBtn").addEventListener("click", () => {
  const box = $("addrIoBox");
  const ta = $("addrCodeInput");
  box.classList.remove("hidden");
  ta.value = "";
  ta.focus();
});
$("addrIoCloseBtn").addEventListener("click", () => {
  $("addrIoBox").classList.add("hidden");
});
$("addrApplyBtn").addEventListener("click", () => {
  const raw = $("addrCodeInput").value.trim();
  if (!raw) { showAddrHint("Bitte Code einfügen"); return; }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.length) throw new Error();
    const cleaned = parsed
      .filter((x) => x && typeof x.label === "string" && typeof x.address === "string")
      .map((x) => ({ label: x.label.trim() || "Ort", address: x.address.trim() }));
    if (!cleaned.length) throw new Error();
    addresses = cleaned;
    saveAddresses();
    renderAddresses();
    if (addresses[0]?.address) $("start").value = addresses[0].address;
    $("addrIoBox").classList.add("hidden");
    showAddrHint(`${cleaned.length} Orte lokal importiert ✓`);
  } catch {
    showAddrHint("Ungültiger Code – bitte komplettes [...] einfügen");
  }
});
$("addrResetBtn").addEventListener("click", () => {
  addresses = DEFAULT_ADDRESSES.map((a) => ({ ...a }));
  saveAddresses();
  renderAddresses();
});

$("variante").addEventListener("change", () => {
  $("kaufpreis").value = MODELS[$("variante").value].defaultPrice;
  calculate();
});
$("routeBtn").addEventListener("click", fetchRoute);
$("mobToggleBtn").addEventListener("click", () => {
  const card = $("mobCard");
  const isHidden = card.classList.toggle("hidden");
  $("mobToggleBtn").textContent = isHidden
    ? "Mobilitäts-Kostenrechner: Fahrrad vs. Zug vs. PV5 ▾"
    : "Mobilitäts-Kostenrechner ausblenden ▴";
});

[
  "distanz", "pctAutobahn", "pctLand", "pctStadt",
  "speed", "ac", "heizung", "sitzheizung",
  "kaufpreis", "haltedauer", "jahresKm", "preisAc", "preisDc", "pv5FixJahr",
  "dieselVerbrauch", "dieselPreis", "dieselReparatur", "dieselFixJahr",
  "personen", "zugPreis100", "pv5Modus", "radPreis", "radJahre", "radWartung", "radKmJahr"
].forEach((id) => $(id).addEventListener("input", calculate));
$("pv5Modus").addEventListener("change", calculate);

renderAddresses();
calculate();
