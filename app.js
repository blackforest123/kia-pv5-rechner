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

function highwayConsumption(speedKmh) {
  return 11.2 + 0.00084 * speedKmh * speedKmh + 0.015 * speedKmh;
}
const LAND_BASE_KWH = 16.5;
const STADT_BASE_KWH = 14.5;

const $ = (id) => document.getElementById(id);
const num = (id, fallback = 0) => {
  const v = parseFloat($(id).value);
  return Number.isFinite(v) ? v : fallback;
};

function formatDuration(hours) {
  const totalMin = Math.round(hours * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h} Std. ${m} Min.` : `${m} Min.`;
}

function defaultResidualPct(years) {
  return Math.round(Math.max(0.05, Math.pow(0.85, years)) * 100);
}

// Alle editierbaren Profil-Felder (werden lokal im Browser gespeichert & per Import/Export geteilt)
const PROFILE_FIELDS = [
  "eAutoName", "variante", "speed", "kaufpreis", "haltedauer", "restwertPct", "jahresKm",
  "preisAc", "preisDc", "pv5Vers", "pv5Steuer", "pv5Wartung", "pv5Reifen", "pv5Thg",
  "dieselKaufpreis", "dieselHaltedauer", "dieselRestwertPct",
  "dieselVerbrauch", "dieselPreis", "dieselReparatur", "dieselReifen", "dieselVers", "dieselSteuer",
  "personen", "zugPreis100", "pv5Modus", "radPreis", "radJahre", "radWartung", "radVers",
  "radKmJahr", "radSpeed", "zugSpeed",
  "autoAktiv", "einkommenMonat", "mobSchrankePct", "mobMaxEuro", "etfPlanMonat", "etfRendite", "zugJahrBudget", "co2Budget", "oekoStromPct", "zugKmJahr",
  "profRadTagKm", "profRadTage", "profSonstKm", "profUmlandMonat", "profUmlandKm",
  "profUrlaubJahr", "profUrlaubKm", "profAutoSync", "chargerFilter"
];
const PROFILE_STORAGE_KEY = "kia_pv5_profile_v1";
const ADDR_STORAGE_KEY = "kia_pv5_addresses_v1";

const DEFAULT_ADDRESSES = [
  { label: "Home", address: "Frankfurt am Main" },
  { label: "Arbeiten", address: "Mainz" },
  { label: "Wochenende", address: "Köln" },
  { label: "Urlaub", address: "Hamburg" }
];

function loadAddresses() {
  try {
    const saved = JSON.parse(localStorage.getItem(ADDR_STORAGE_KEY));
    if (Array.isArray(saved) && saved.length) return saved;
  } catch {}
  return DEFAULT_ADDRESSES.map((a) => ({ ...a }));
}

let addresses = loadAddresses();
let isRoundTrip = false;
let mapInstance = null;
let mapLayerGroup = null;
let lastRouteGeo = null;
let lastTripPlan = { stops: 0, distKm: 190, firstLegKm: 250, chargeLegKm: 195, avgStopMin: 30 };

function saveAddresses() {
  try {
    localStorage.setItem(ADDR_STORAGE_KEY, JSON.stringify(addresses));
    showHint("addrSavedHint", "Lokal gespeichert ✓");
  } catch {}
}

function readField(id) {
  const el = $(id);
  return el.type === "checkbox" ? el.checked : el.value;
}

function writeField(id, val) {
  const el = $(id);
  if (!el) return;
  if (el.type === "checkbox") el.checked = Boolean(val);
  else el.value = val;
}

function getProfileObject() {
  const fields = {};
  PROFILE_FIELDS.forEach((id) => { fields[id] = readField(id); });
  return { version: 1, fields, addresses };
}

function saveProfileLocal() {
  try {
    const fields = {};
    PROFILE_FIELDS.forEach((id) => { fields[id] = readField(id); });
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(fields));
  } catch {}
}

function loadProfileLocal() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY));
    if (saved && typeof saved === "object") {
      PROFILE_FIELDS.forEach((id) => {
        if (saved[id] !== undefined) writeField(id, saved[id]);
      });
    }
  } catch {}
}

function applyProfileImport(raw) {
  const parsed = JSON.parse(raw.trim());
  let importedParts = [];

  if (Array.isArray(parsed)) {
    const cleaned = parsed
      .filter((x) => x && typeof x.label === "string" && typeof x.address === "string")
      .map((x) => ({ label: x.label.trim() || "Ort", address: x.address.trim() }));
    if (!cleaned.length) throw new Error();
    addresses = cleaned;
    saveAddresses();
    renderAddresses();
    if (addresses[0]?.address) $("start").value = addresses[0].address;
    return `${cleaned.length} Orte importiert ✓`;
  }

  if (parsed && typeof parsed === "object") {
    const fieldSource = parsed.fields && typeof parsed.fields === "object" ? parsed.fields : parsed;
    let fieldCount = 0;
    PROFILE_FIELDS.forEach((id) => {
      if (fieldSource[id] !== undefined && $(id)) {
        writeField(id, fieldSource[id]);
        fieldCount++;
      }
    });
    if (fieldCount > 0) {
      saveProfileLocal();
      importedParts.push(`${fieldCount} Profilwerte`);
    }
    if (Array.isArray(parsed.addresses) && parsed.addresses.length) {
      const cleaned = parsed.addresses
        .filter((x) => x && typeof x.label === "string" && typeof x.address === "string")
        .map((x) => ({ label: x.label.trim() || "Ort", address: x.address.trim() }));
      if (cleaned.length) {
        addresses = cleaned;
        saveAddresses();
        renderAddresses();
        if (addresses[0]?.address) $("start").value = addresses[0].address;
        importedParts.push(`${cleaned.length} Orte`);
      }
    }
    if (!importedParts.length) throw new Error();
    calculate();
    return `Importiert: ${importedParts.join(" + ")} ✓`;
  }
  throw new Error();
}

function showHint(elId, msg) {
  const el = $(elId);
  if (!el) return;
  el.textContent = msg;
  setTimeout(() => { if (el.textContent === msg) el.textContent = ""; }, 3500);
}

function computeUsageProfile(forceApply = false) {
  const radTag = Math.max(0, num("profRadTagKm", 10));
  const radTage = Math.max(0, num("profRadTage", 220));
  const sonstKm = Math.max(0, num("profSonstKm", 1500));
  const umlandM = Math.max(0, num("profUmlandMonat", 2));
  const umlandKm = Math.max(0, num("profUmlandKm", 100));
  const urlaubJ = Math.max(0, num("profUrlaubJahr", 2));
  const urlaubKm = Math.max(0, num("profUrlaubKm", 400));

  const umlandJahrKm = Math.round(umlandM * 12 * umlandKm * 2);
  const urlaubJahrKm = Math.round(urlaubJ * urlaubKm * 2);
  const pkwJahrKm = Math.max(1000, umlandJahrKm + urlaubJahrKm + sonstKm);
  const radJahrKm = Math.max(200, Math.round(radTag * radTage));

  $("outProfSummary").textContent =
    `Profil-Summe: PKW ${pkwJahrKm.toLocaleString("de-DE")} km/J. (Umland ${umlandJahrKm.toLocaleString("de-DE")} + Urlaub ${urlaubJahrKm.toLocaleString("de-DE")} + Sonst. ${sonstKm.toLocaleString("de-DE")}) · Fahrrad ${radJahrKm.toLocaleString("de-DE")} km/J.`;

  if (forceApply || $("profAutoSync").checked) {
    $("jahresKm").value = pkwJahrKm;
    $("radKmJahr").value = radJahrKm;
  }
}

function calculate() {
  computeUsageProfile(false);

  const model = MODELS[$("variante").value];
  const singleDistKm = Math.max(1, num("distanz", 100));
  const distKm = isRoundTrip ? singleDistKm * 2 : singleDistKm;
  const speed = num("speed", 120);
  $("speedVal").textContent = `${speed} km/h`;

  // Streckenanteile
  const rawA = Math.max(0, num("pctAutobahn", 0));
  const rawL = Math.max(0, num("pctLand", 0));
  const rawS = Math.max(0, num("pctStadt", 0));
  const sum = rawA + rawL + rawS || 100;
  const shareA = rawA / sum;
  const shareL = rawL / sum;
  const shareS = rawS / sum;
  const kmA = distKm * shareA;
  const kmL = distKm * shareL;
  const kmS = distKm * shareS;

  $("barA").style.width = `${(shareA * 100).toFixed(1)}%`;
  $("barL").style.width = `${(shareL * 100).toFixed(1)}%`;
  $("barS").style.width = `${(shareS * 100).toFixed(1)}%`;

  // Realistische Fahrzeit
  const vA = speed * 0.92;
  const vL = 70;
  const vS = 32;
  const driveHours = kmA / vA + kmL / vL + kmS / vS;

  // Nebenverbraucher
  let auxKw = 0;
  if ($("ac").checked) auxKw += 1.0;
  if ($("heizung").checked) auxKw += 2.5;
  if ($("sitzheizung").checked) auxKw += 0.15;

  const consA = highwayConsumption(speed) + (auxKw * 100) / vA;
  const consL = LAND_BASE_KWH + (auxKw * 100) / vL;
  const consS = STADT_BASE_KWH + (auxKw * 100) / vS;

  const totalEnergyKwh = (kmA * consA + kmL * consL + kmS * consS) / 100;
  const kwhPer100 = (totalEnergyKwh / distKm) * 100;

  // Reichweite & Ladestopps
  const firstLegKwh = model.netKwh * 0.90;
  const chargeWindowKwh = model.netKwh * 0.70;
  const maxRangeKm = (firstLegKwh / kwhPer100) * 100;

  let stops = 0;
  let dcEnergyKwh = 0;
  let chargeHours = 0;

  if (totalEnergyKwh > firstLegKwh) {
    const neededAfterStart = totalEnergyKwh - firstLegKwh;
    stops = Math.ceil(neededAfterStart / chargeWindowKwh);
    dcEnergyKwh = neededAfterStart;
    chargeHours = (dcEnergyKwh / model.avgDcKw) + (stops * 4) / 60;
  }

  const totalHours = driveHours + chargeHours;
  const effectiveSpeed = distKm / totalHours;

  // Stromkosten (inkl. 8 % Ladeverluste)
  const preisAc = Math.max(0, num("preisAc", 0.35));
  const preisDc = Math.max(0, num("preisDc", 0.55));
  const acEnergyKwh = Math.min(totalEnergyKwh, firstLegKwh);
  const stromKosten = (acEnergyKwh * preisAc + dcEnergyKwh * preisDc) * 1.08;

  // Kia PV5 editierbare Kostenarten
  const kaufpreis = Math.max(0, num("kaufpreis", model.defaultPrice));
  const haltedauer = Math.max(1, num("haltedauer", 15));
  const restwertPct = Math.min(90, Math.max(0, num("restwertPct", 9)));
  const jahresKm = Math.max(1000, num("jahresKm", 15000));

  const pv5Vers = Math.max(0, num("pv5Vers", 700));
  const pv5Steuer = Math.max(0, num("pv5Steuer", 40));
  const pv5Wartung = Math.max(0, num("pv5Wartung", 250));
  const pv5Reifen = Math.max(0, num("pv5Reifen", 200));
  const pv5Thg = Math.max(0, num("pv5Thg", 80));

  const restwertEuro = kaufpreis * (restwertPct / 100);
  const wertverlustJahr = (kaufpreis - restwertEuro) / haltedauer;
  const pv5OhneStromJahr = wertverlustJahr + pv5Vers + pv5Steuer + pv5Wartung + pv5Reifen - pv5Thg;
  const pv5OhneStromProKm = pv5OhneStromJahr / jahresKm;

  const stromProKm = stromKosten / distKm;
  const gesamtProKm = stromProKm + pv5OhneStromProKm;
  const reisekostenGesamt = gesamtProKm * distKm;
  const kostenProStunde = reisekostenGesamt / totalHours;

  // PV5 Alltags-Jahreskosten (19 kWh/100 km, 80 % AC / 20 % DC, inkl. 8 % Ladeverluste)
  const pv5AlltagStromPreis = 0.80 * preisAc + 0.20 * preisDc;
  const pv5AlltagStromJahr = (jahresKm / 100) * 19.0 * pv5AlltagStromPreis * 1.08;
  const pv5JahrGesamt = pv5AlltagStromJahr + pv5OhneStromJahr;

  // Alter Diesel editierbare Kostenarten (inkl. Anschaffung/Marktwert & Haltedauer)
  const dieselKaufpreis = Math.max(0, num("dieselKaufpreis", 5000));
  const dieselHaltedauer = Math.max(1, num("dieselHaltedauer", 5));
  const dieselRestwertPct = Math.min(90, Math.max(0, num("dieselRestwertPct", 10)));
  const dieselWertverlustJahr = (dieselKaufpreis * (1 - dieselRestwertPct / 100)) / dieselHaltedauer;

  const dieselL = Math.max(0, num("dieselVerbrauch", 9));
  const dieselPreis = Math.max(0, num("dieselPreis", 2.0));
  const dieselRep = Math.max(0, num("dieselReparatur", 2000));
  const dieselReifen = Math.max(0, num("dieselReifen", 180));
  const dieselVers = Math.max(0, num("dieselVers", 520));
  const dieselSteuer = Math.max(0, num("dieselSteuer", 380));

  const dieselSpritProKm = (dieselL / 100) * dieselPreis;
  const dieselFixJahr = dieselWertverlustJahr + dieselRep + dieselReifen + dieselVers + dieselSteuer;
  const dieselProKm = dieselSpritProKm + dieselFixJahr / jahresKm;
  const dieselFahrt = dieselProKm * distKm;
  const dieselSpritFahrt = dieselSpritProKm * distKm;
  const dieselJahrGesamt = jahresKm * dieselSpritProKm + dieselFixJahr;

  const diffFahrt = dieselFahrt - reisekostenGesamt;
  const diffJahr = dieselJahrGesamt - pv5JahrGesamt;

  const evName = ($("eAutoName")?.value || "").trim() || "E-Auto";
  $("lblEvReisekosten").textContent = `Reisekosten ${evName}`;
  $("lblEvKmKosten").textContent = `${evName} Kosten pro km / Std.`;
  $("lblEvDiff").textContent = `Differenz ${evName} vs. Diesel`;
  $("lblEvCostSummary").textContent = `Kosten-Details bearbeiten: ${evName}`;
  $("autoAktiv").options[0].text = evName;

  // Haupt-KPIs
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
  $("outStromkosten").textContent = `Strom: ${stromKosten.toFixed(2)} € · Fahrzeug: ${(pv5OhneStromProKm * distKm).toFixed(2)} €`;
  $("outKmKosten").textContent = `${gesamtProKm.toFixed(2)} €/km`;
  $("outStundenKosten").textContent = `${kostenProStunde.toFixed(2)} €/Std. (Strom: ${stromProKm.toFixed(2)} €/km)`;

  $("outDieselFahrt").textContent = `${dieselFahrt.toFixed(2)} € (${dieselProKm.toFixed(2)} €/km)`;
  $("outDieselDetail").textContent = `Sprit: ${dieselSpritFahrt.toFixed(2)} € · Rep./Fix: ${((dieselFixJahr / jahresKm) * distKm).toFixed(2)} €`;
  $("outDiffFahrt").textContent = diffFahrt >= 0
    ? `Nur diese Reise: ${evName} spart ${diffFahrt.toFixed(2)} €`
    : `Nur diese Reise: Diesel spart ${Math.abs(diffFahrt).toFixed(2)} €`;
  $("outDiffJahr").textContent = diffJahr >= 0
    ? `Alltag: ${evName} spart ~${Math.round(diffJahr)} €/J. (${Math.round(diffJahr * haltedauer)} € / ${haltedauer} J.)`
    : `Alltag: Diesel spart ~${Math.round(Math.abs(diffJahr))} €/J. (${Math.round(Math.abs(diffJahr) * haltedauer)} € / ${haltedauer} J.)`;
  $("outAnnahmen").textContent =
    `Annahmen: Start 100 % SoC, Laden 10→80 % (Ø ${model.avgDcKw} kW DC), Ziel mind. 10 %. Restwert nach ${haltedauer} J.: ${restwertPct} % (${Math.round(restwertEuro)} €). Jahreskosten Alltag: ${evName} ~${Math.round(pv5JahrGesamt)} € (${Math.round(pv5JahrGesamt / 12)} €/M.) vs. Diesel ~${Math.round(dieselJahrGesamt)} € (${Math.round(dieselJahrGesamt / 12)} €/M.).`;

  // 5. Mobilitäts-Vergleich & Kostenaufschlüsselung
  const personen = Math.max(1, parseInt($("personen").value, 10) || 1);
  const zugPreis100 = Math.max(0, num("zugPreis100", 12));
  const zugSpeed = Math.max(20, num("zugSpeed", 90));
  const radPreis = Math.max(0, num("radPreis", 4000));
  const radJahre = Math.max(1, num("radJahre", 20));
  const radWartung = Math.max(0, num("radWartung", 150));
  const radVers = Math.max(0, num("radVers", 0));
  const radKmJahr = Math.max(100, num("radKmJahr", 6000));
  const radSpeed = Math.max(5, num("radSpeed", 20));
  const pv5Modus = $("pv5Modus").value;

  const radJahrProPers = radPreis / radJahre + radWartung + radVers;
  const radProKmPers = radJahrProPers / radKmJahr;
  const radFahrt = radProKmPers * distKm * personen;
  const radJahr = radJahrProPers * personen;
  const radHours = distKm / radSpeed;

  const zugProKmPers = zugPreis100 / 100;
  const zugFahrt = zugProKmPers * distKm * personen;
  const zugJahr = zugProKmPers * jahresKm * personen;
  const zugHours = distKm / zugSpeed;

  const pv5GrenzProKm = stromProKm + (pv5Wartung + pv5Reifen) / jahresKm;
  const pv5MobFahrt = pv5Modus === "grenz" ? pv5GrenzProKm * distKm : reisekostenGesamt;
  const pv5MobJahr = pv5Modus === "grenz" ? pv5AlltagStromJahr + pv5Wartung + pv5Reifen : pv5JahrGesamt;
  const pv5MobLabel = pv5Modus === "grenz" ? `${evName} (Grenzk.)` : `${evName} (Vollk.)`;

  const rows = [
    {
      name: "Fahrrad",
      sub: `${formatDuration(radHours)} · ${personen} P.`,
      fahrt: radFahrt,
      proKm: radProKmPers * personen,
      jahr: radJahr,
      proStd: radFahrt / radHours
    },
    {
      name: "Zug (Bahn)",
      sub: `${formatDuration(zugHours)} · ${personen} P.`,
      fahrt: zugFahrt,
      proKm: zugProKmPers * personen,
      jahr: zugJahr,
      proStd: zugFahrt / zugHours
    },
    {
      name: pv5MobLabel,
      sub: `${formatDuration(totalHours)} · ${(pv5MobFahrt / personen).toFixed(2)} €/P.`,
      fahrt: pv5MobFahrt,
      proKm: pv5MobFahrt / distKm,
      jahr: pv5MobJahr,
      proStd: pv5MobFahrt / totalHours
    },
    {
      name: "Alter Diesel",
      sub: `${formatDuration(driveHours)} · ${(dieselFahrt / personen).toFixed(2)} €/P.`,
      fahrt: dieselFahrt,
      proKm: dieselProKm,
      jahr: dieselJahrGesamt,
      proStd: dieselFahrt / driveHours
    }
  ];

  const sorted = [...rows].sort((a, b) => a.fahrt - b.fahrt);
  const winner = sorted[0];
  const radHinweis = distKm > 80 && winner.name === "Fahrrad"
    ? ` (Motorisiert am günstigsten: ${sorted[1].name} mit ${sorted[1].fahrt.toFixed(2)} €)`
    : "";
  $("mobSieger").textContent = `Am günstigsten (${personen} ${personen === 1 ? "Person" : "Personen"}, ${distKm} km): ${winner.name} mit ${winner.fahrt.toFixed(2)} €${radHinweis}`;

  $("mobTableBody").innerHTML = rows.map((r) => `
    <tr class="${r.name === winner.name ? "row-winner" : ""}">
      <td>${r.name}<small>${r.sub}</small></td>
      <td>${r.fahrt.toFixed(2)} €</td>
      <td>${r.proKm.toFixed(2)} €</td>
      <td>${Math.round(r.jahr).toLocaleString("de-DE")} €</td>
      <td>${Math.round(r.jahr / 12).toLocaleString("de-DE")} €</td>
      <td>${r.proStd.toFixed(2)} €</td>
    </tr>
  `).join("");

  // 6. Gesamt-Mobilitätsbudget, Einkommen/Schranke (min % oder Deckel), Empfehlungen & CO2e-Bilanz
  const autoAktiv = $("autoAktiv").value;
  const einkommenMonat = Math.max(100, num("einkommenMonat", 3500));
  const mobSchrankePct = Math.max(1, num("mobSchrankePct", 8));
  const mobMaxEuro = Math.max(50, num("mobMaxEuro", 500));
  const sollAusPct = einkommenMonat * (mobSchrankePct / 100);
  const sollMonat = Math.min(sollAusPct, mobMaxEuro);
  const sollGrenzeText = sollAusPct <= mobMaxEuro
    ? `${mobSchrankePct} % EK (${Math.round(sollMonat)} €)`
    : `Deckel ${Math.round(mobMaxEuro)} €`;
  const zugJahrBudget = Math.max(0, num("zugJahrBudget", 600));
  const co2Budget = Math.max(100, num("co2Budget", 2000));
  const oekoStromPct = Math.min(100, Math.max(0, num("oekoStromPct", 60)));
  const stromCo2 = Math.round((oekoStromPct / 100) * 50 + (1 - oekoStromPct / 100) * 360);
  $("oekoMixVal").textContent = `${oekoStromPct} % (${stromCo2} g CO₂e/kWh)`;
  const zugKmJahr = Math.max(0, num("zugKmJahr", 2500));

  const autoJahr = autoAktiv === "diesel" ? dieselJahrGesamt : pv5JahrGesamt;
  const autoName = autoAktiv === "diesel" ? "Alter Diesel" : evName;
  const gesamtMobJahr = autoJahr + radJahr + zugJahrBudget;
  const gesamtMobMonat = gesamtMobJahr / 12;
  const sollDiffMonat = sollMonat - gesamtMobMonat;
  const istEkPct = (gesamtMobMonat / einkommenMonat) * 100;

  $("outGesamtMonat").textContent = `${Math.round(gesamtMobMonat).toLocaleString("de-DE")} €/Monat`;
  $("outGesamtJahr").textContent = `${Math.round(gesamtMobJahr).toLocaleString("de-DE")} €/Jahr (${autoName} ${Math.round(autoJahr)} € · Rad ${Math.round(radJahr)} € · Zug ${Math.round(zugJahrBudget)} €)`;

  const sollCard = $("kpiSollStatus");
  sollCard.classList.toggle("status-ok", sollDiffMonat >= 0);
  sollCard.classList.toggle("status-warn", sollDiffMonat < 0);
  $("outSollDiff").textContent = sollDiffMonat >= 0
    ? `Im Soll (−${Math.round(sollDiffMonat)} €/M. Puffer)`
    : `Über Soll (+${Math.round(Math.abs(sollDiffMonat))} €/M.)`;
  $("outSollSplit").textContent = `${istEkPct.toFixed(1)} % vom EK · Soll: ${sollGrenzeText}`;

  // Aufschlüsselung: Standkosten (inkl. ETF), Variable Verbrauchskosten, Buchh. Abschreibung & Konten-Plan
  const etfRendite = Math.max(0, num("etfRendite", 3));
  const etfPlanMonat = Math.max(0, num("etfPlanMonat", 180));
  const monthlySinkingFund = (targetEuro, years, annualRatePct) => {
    const n = Math.max(1, Math.round(years * 12));
    if (targetEuro <= 0) return 0;
    const r = annualRatePct / 100 / 12;
    if (r <= 0) return targetEuro / n;
    return (targetEuro * r) / (Math.pow(1 + r, n) - 1);
  };

  const pv5FixOhneAbschrJahr = pv5Vers + pv5Steuer + pv5Wartung + pv5Reifen - pv5Thg;
  const dieselFixOhneAbschrJahr = dieselRep + dieselReifen + dieselVers + dieselSteuer;
  const dieselEnergieJahr = jahresKm * dieselSpritProKm;
  const radLaufendJahr = (radWartung + radVers) * personen;
  const radAbschrJahr = (radPreis / radJahre) * personen;

  const autoFixJahr = autoAktiv === "diesel" ? dieselFixOhneAbschrJahr : pv5FixOhneAbschrJahr;
  const autoEnergieJahr = autoAktiv === "diesel" ? dieselEnergieJahr : pv5AlltagStromJahr;
  const autoAbschrJahr = autoAktiv === "diesel" ? dieselWertverlustJahr : wertverlustJahr;
  const autoZielKapital = autoAktiv === "diesel"
    ? dieselKaufpreis * (1 - dieselRestwertPct / 100)
    : (kaufpreis - restwertEuro);
  const autoHaltJahre = autoAktiv === "diesel" ? dieselHaltedauer : haltedauer;

  // Standkosten (Fix + Wartung/Reifen/Versicherung/Steuer) vs. Variable Verbrauchskosten (Strom/Sprit + Zug)
  const fixRuecklageMonat = (autoFixJahr + radLaufendJahr) / 12;
  const varVerbrauchMonat = (autoEnergieJahr + zugJahrBudget) / 12;
  const gesamtAbschrJahr = autoAbschrJahr + radAbschrJahr;

  const etfAutoNoetig = monthlySinkingFund(autoZielKapital, autoHaltJahre, etfRendite);
  const etfRadNoetig = monthlySinkingFund(radPreis * personen, radJahre, etfRendite);
  const etfNoetigMonat = etfAutoNoetig + etfRadNoetig;
  const etfDiff = etfPlanMonat - etfNoetigMonat;

  const standMitEtfMonat = fixRuecklageMonat + etfPlanMonat;
  const cashflowGesamtMonat = standMitEtfMonat + varVerbrauchMonat;

  $("outStandMonat").textContent = `${Math.round(standMitEtfMonat)} €/Monat`;
  $("outStandDetail").textContent = `Fix/Wart.: ${Math.round(fixRuecklageMonat)} € + ETF: ${Math.round(etfPlanMonat)} € (${Math.round(standMitEtfMonat * 12).toLocaleString("de-DE")} €/J.)`;
  $("outVarMonat").textContent = `${Math.round(varVerbrauchMonat)} €/Monat`;
  $("outVarDetail").textContent = `${autoAktiv === "diesel" ? "Diesel" : "Strom"}: ${Math.round(autoEnergieJahr / 12)} € + Zug: ${Math.round(zugJahrBudget / 12)} € (${Math.round(varVerbrauchMonat * 12).toLocaleString("de-DE")} €/J.)`;
  $("outEtfMonat").textContent = `${Math.round(etfPlanMonat)} € geplant`;
  $("outEtfDetail").textContent = etfDiff >= 0
    ? `Nötig: ~${Math.round(etfNoetigMonat)} €/M. bei ${etfRendite} % real (+${Math.round(etfDiff)} € Puffer)`
    : `Nötig: ~${Math.round(etfNoetigMonat)} €/M. bei ${etfRendite} % real (${Math.round(Math.abs(etfDiff))} € fehlen)`;
  $("outAbschrKlein").textContent =
    `Hinweis (nur buchhalterisch): Unverzinste Abschreibung läge bei ${Math.round(gesamtAbschrJahr / 12)} €/M. (${Math.round(gesamtAbschrJahr).toLocaleString("de-DE")} €/J.) · Tatsächlicher Monats-Cashflow (Stand + Variabel): ${Math.round(cashflowGesamtMonat)} €/M.`;

  $("outKontoPlan").innerHTML = [
    `<li><strong>1. Mobilitäts-ETF (langfristig, Welt-ETF):</strong> <strong>${Math.round(etfPlanMonat)} €/Monat</strong> per Dauerauftrag für Ersatz-Auto &amp; Räder (rechnerisch nötig: ~${Math.round(etfNoetigMonat)} €/M. bei ${etfRendite} % real; 3–4 Jahre vor Neukauf schrittweise in Tagesgeld umschichten).</li>`,
    `<li><strong>2. Tagesgeld-Rücklage (Fix &amp; Wartung):</strong> <strong>${Math.round(fixRuecklageMonat)} €/Monat</strong> zurücklegen für jährliche Versicherung, Steuer, Inspektion, Reifen &amp; Rad-Wartung – damit Jahresrechnungen nie überraschen.</li>`,
    `<li><strong>3. Girokonto (laufend/variabel):</strong> ca. <strong>${Math.round(varVerbrauchMonat)} €/Monat</strong> für ${autoAktiv === "diesel" ? "Tanken" : "Laden (AC/DC)"} &amp; Zug/ÖPNV → <strong>Gesamt-Cashflow: ${Math.round(cashflowGesamtMonat)} €/Monat</strong>.</li>`
  ].join("");

  const pv5StromKwhJahr = (jahresKm / 100) * 19.0 * 1.08;
  const pv5Co2Betrieb = (pv5StromKwhJahr * stromCo2) / 1000;
  // Graue Energie (Fahrzeug + Akku-Herstellung): ~12,5 t CO2e bei 71,2 kWh, ~10,5 t bei 51,5 kWh
  const pv5HerstellungGesamtKg = $("variante").value === "51" ? 10500 : 12500;
  const pv5Co2Herstellung = pv5HerstellungGesamtKg / haltedauer;
  const pv5Co2Jahr = pv5Co2Betrieb + pv5Co2Herstellung;
  // Alter Diesel: Bestandsfahrzeug (Herstellung bereits angefallen = 0 kg), Betrieb 3,15 kg CO2e/l Well-to-Wheel
  const dieselCo2Jahr = (jahresKm / 100) * dieselL * 3.15;
  const autoCo2Jahr = autoAktiv === "diesel" ? dieselCo2Jahr : pv5Co2Jahr;
  const radCo2Jahr = (radKmJahr * personen * 15) / 1000; // inkl. anteiliger Herstellung & Verschleißteile
  const zugCo2Jahr = (zugKmJahr * 40) / 1000;
  const gesamtCo2Jahr = autoCo2Jahr + radCo2Jahr + zugCo2Jahr;
  const co2Diff = co2Budget - gesamtCo2Jahr;
  const co2SaveVsDiesel = dieselCo2Jahr - pv5Co2Jahr;

  const co2Card = $("kpiCo2Status");
  co2Card.classList.toggle("status-ok", co2Diff >= 0);
  co2Card.classList.toggle("status-warn", co2Diff < 0);
  $("outCo2Gesamt").textContent = `${Math.round(gesamtCo2Jahr).toLocaleString("de-DE")} kg CO₂e/J.`;
  const grauHinweis = autoAktiv === "pv5" ? `inkl. ${Math.round(pv5Co2Herstellung)} kg graue Energie` : "Bestand: 0 kg Herstellung";
  $("outCo2Detail").textContent =
    `${co2Diff >= 0 ? `Im Budget (−${Math.round(co2Diff)} kg)` : `Über Budget (+${Math.round(Math.abs(co2Diff))} kg)`} · ${grauHinweis} · ${evName} spart ~${(co2SaveVsDiesel / 1000).toFixed(1)} t/J.`;

  const recs = [];
  if (autoAktiv === "pv5") {
    const rabattSaveM = ((kaufpreis * 0.10 * (1 - restwertPct / 100)) / haltedauer) / 12;
    recs.push({
      saveM: rabattSaveM,
      text: `<strong>Kaufpreis / Rabatt (−10 % bzw. 5- vs. 7-Sitzer prüfen):</strong> spart ca. <strong>${Math.round(rabattSaveM)} €/Monat</strong> (${Math.round(rabattSaveM * 12)} €/J.) über ${haltedauer} Jahre – größter Einmal-Hebel.`
    });
    if (preisAc > 0.25) {
      const pvSaveM = (pv5StromKwhJahr * 0.80 * (preisAc - 0.15)) / 12;
      const pvCo2Save = (pv5StromKwhJahr * 0.80 * Math.max(0, stromCo2 - 50)) / 1000;
      recs.push({
        saveM: pvSaveM,
        text: `<strong>Günstiger AC-/PV-Strom (0,15 statt ${preisAc.toFixed(2)} €/kWh):</strong> spart ca. <strong>${Math.round(pvSaveM)} €/Monat</strong> und zusätzlich <strong>~${Math.round(pvCo2Save)} kg CO₂e/J.</strong>`
      });
    }
    if (haltedauer >= 10) {
      const werkstattSaveM = Math.round((pv5Wartung * 0.35 + Math.max(0, pv5Vers - 450) * 0.5) / 12);
      if (werkstattSaveM >= 8) {
        recs.push({
          saveM: werkstattSaveM,
          text: `<strong>Ab Jahr 8 (nach Werksgarantie) freie Werkstatt &amp; Teilkasko prüfen:</strong> spart im Schnitt ca. <strong>${werkstattSaveM} €/Monat</strong> ohne Risiko für die 7-Jahres-Garantie.`
        });
      }
    } else {
      const langSaveM = (wertverlustJahr - (kaufpreis * 0.92) / 15) / 12;
      if (langSaveM > 15) {
        recs.push({
          saveM: langSaveM,
          text: `<strong>Haltedauer auf 15–16 Jahre strecken:</strong> senkt den Wertverlust um ca. <strong>${Math.round(langSaveM)} €/Monat</strong> und halbiert die graue Energie pro Jahr.`
        });
      }
    }
    if (zugJahrBudget >= 400 && personen >= 2) {
      const bahnSaveM = Math.round((zugJahrBudget - 250) / 12);
      recs.push({
        saveM: bahnSaveM,
        text: `<strong>Bahn-Abo vs. niedrige E-Auto-Grenzkosten:</strong> Zu ${personen}t ist ${evName} meist günstiger als Bahntickets – nur gezielte Solo-Sparpreise nutzen spart ca. <strong>${bahnSaveM} €/Monat</strong>.`
      });
    }
    if (speed >= 120) {
      const consDiff = highwayConsumption(speed) - highwayConsumption(110);
      recs.push({
        saveM: 10,
        text: `<strong>Autobahn-Tempo 110 statt ${speed} km/h:</strong> senkt den Verbrauch um <strong>~${consDiff.toFixed(1)} kWh/100 km</strong> (oft 1 Ladestopp weniger auf Langstrecke).`
      });
    }
    if (stromCo2 > 100) {
      const ecoCo2Save = (pv5StromKwhJahr * (stromCo2 - 50)) / 1000;
      recs.push({
        saveM: 6,
        text: `<strong>CO₂-Hebel 100 % Ökostrom / PV:</strong> senkt deine ${evName}-Emissionen um weitere <strong>~${Math.round(ecoCo2Save)} kg CO₂e/J.</strong> (Gesamt-CO₂e dann ~${Math.round(gesamtCo2Jahr - ecoCo2Save)} kg/J.).`
      });
    }
  } else {
    const switchSaveM = (dieselJahrGesamt - pv5JahrGesamt) / 12;
    recs.push({
      saveM: Math.max(0, switchSaveM),
      text: switchSaveM > 0
        ? `<strong>Umstieg auf ${evName} (über ${haltedauer} J.):</strong> spart ca. <strong>${Math.round(switchSaveM)} €/Monat</strong> und <strong>${(co2SaveVsDiesel / 1000).toFixed(1)} t CO₂e/Jahr</strong> (inkl. grauer Energie!).`
        : `<strong>Alten Diesel weiterfahren:</strong> aktuell ${Math.round(Math.abs(switchSaveM))} €/M. günstiger, verursacht aber <strong>+${(co2SaveVsDiesel / 1000).toFixed(1)} t CO₂e/Jahr</strong> mehr als ${evName}.`
    });
    const kmSaveM = (2500 * dieselSpritProKm) / 12;
    recs.push({
      saveM: kmSaveM,
      text: `<strong>2.500 Diesel-km/J. durch Rad/Zug ersetzen:</strong> spart <strong>${Math.round(kmSaveM)} €/Monat</strong> Sprit und <strong>~${Math.round((2500 / 100) * dieselL * 3.15)} kg CO₂e/Jahr</strong>.`
    });
  }

  recs.sort((a, b) => b.saveM - a.saveM);
  $("outEmpfehlungen").innerHTML = recs.slice(0, 5).map((r) => `<li>${r.text}</li>`).join("");

  // Sticky Live-Zusammenfassung oben
  const rtTag = isRoundTrip ? " (Hin+Rück)" : "";
  $("barRoute").textContent = `${Math.round(distKm)} km${rtTag} · ${formatDuration(totalHours)}`;
  $("barStops").textContent = stops === 0 ? "0 Stopps" : `${stops} ${stops === 1 ? "Stopp" : "Stopps"}`;
  $("barCost").textContent = `${evName} ${reisekostenGesamt.toFixed(0)} €`;
  $("barBudget").textContent = `Budget ${Math.round(gesamtMobMonat)}/${Math.round(sollMonat)} €/M.`;

  const chargeLegKm = (chargeWindowKwh / kwhPer100) * 100;
  const avgStopMin = stops > 0 ? Math.round((chargeHours * 60) / stops) : 0;
  lastTripPlan = { stops, distKm, firstLegKm: maxRangeKm, chargeLegKm, avgStopMin, evName };
  updateChargingTips();
}

// Kostenloses Geocoding (Nominatim) + Routing (OSRM)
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
    if (/^A\s?\d/.test(ref) || speedKmh >= 85) dA += dist;
    else if (speedKmh >= 50) dL += dist;
    else dS += dist;
  }
  const total = dA + dL + dS || 1;
  const pA = Math.round((dA / total) * 100);
  const pL = Math.round((dL / total) * 100);
  const pS = Math.max(0, 100 - pA - pL);
  return { pA, pL, pS };
}

function initMap() {
  if (mapInstance || typeof L === "undefined" || !$("routeMap")) return;
  mapInstance = L.map("routeMap", { scrollWheelZoom: false }).setView([50.5, 9.0], 6);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap",
    maxZoom: 18
  }).addTo(mapInstance);
  mapLayerGroup = L.layerGroup().addTo(mapInstance);
}

function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const la1 = (a[0] * Math.PI) / 180;
  const la2 = (b[0] * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function pointAtFraction(latlngs, fraction) {
  if (!latlngs.length) return null;
  let total = 0;
  const segs = [];
  for (let i = 1; i < latlngs.length; i++) {
    const d = haversineKm(latlngs[i - 1], latlngs[i]);
    segs.push(d);
    total += d;
  }
  const target = total * Math.min(0.95, Math.max(0.05, fraction));
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    if (acc + segs[i] >= target) {
      const t = segs[i] > 0 ? (target - acc) / segs[i] : 0;
      const p1 = latlngs[i];
      const p2 = latlngs[i + 1];
      return [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t];
    }
    acc += segs[i];
  }
  return latlngs[Math.floor(latlngs.length / 2)];
}

const CHARGER_FILTERS = {
  all: { label: "Schnellladestation", mapsQuery: "Schnellladestation", radius: 12000, regex: null },
  tesla: { label: "Tesla Supercharger", mapsQuery: "Tesla Supercharger", radius: 25000, regex: /tesla/i, overpass: "Tesla" },
  enbw: { label: "EnBW", mapsQuery: "EnBW Schnellladestation", radius: 20000, regex: /enbw/i, overpass: "EnBW" },
  ionity: { label: "Ionity", mapsQuery: "Ionity Ladestation", radius: 25000, regex: /ionity/i, overpass: "Ionity" },
  fastned: { label: "Fastned", mapsQuery: "Fastned Ladestation", radius: 25000, regex: /fastned/i, overpass: "Fastned" },
  aral_shell: { label: "Aral Pulse / Shell", mapsQuery: "Aral Pulse Shell Recharge", radius: 20000, regex: /aral|shell/i, overpass: "Aral|Shell" }
};

function getChargerFilter() {
  const key = $("chargerFilter")?.value || "all";
  return { key, ...(CHARGER_FILTERS[key] || CHARGER_FILTERS.all) };
}

async function findFastChargersNear(lat, lon) {
  const flt = getChargerFilter();
  const radius = flt.radius;
  const baseQuery = flt.overpass
    ? `[out:json][timeout:7];(node["amenity"="charging_station"]["operator"~"${flt.overpass}",i](around:${radius},${lat.toFixed(4)},${lon.toFixed(4)});node["amenity"="charging_station"]["brand"~"${flt.overpass}",i](around:${radius},${lat.toFixed(4)},${lon.toFixed(4)});node["amenity"="charging_station"]["name"~"${flt.overpass}",i](around:${radius},${lat.toFixed(4)},${lon.toFixed(4)}););out 20;`
    : `[out:json][timeout:6];node["amenity"="charging_station"](around:${radius},${lat.toFixed(4)},${lon.toFixed(4)});out 25;`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: `data=${encodeURIComponent(baseQuery)}`,
      signal: ctrl.signal
    });
    const data = await res.json();
    let nodes = (data.elements || []).map((el) => {
      const t = el.tags || {};
      const fullText = `${t.operator || ""} ${t.brand || ""} ${t.name || ""}`;
      const isFast = Boolean(
        t["socket:type2_combo"] || t["socket:chademo"] ||
        /enbw|ionity|fastned|tesla|aral|shell|allego|mer|ewe|pfalzwerke/i.test(fullText)
      );
      return {
        lat: el.lat,
        lon: el.lon,
        name: t.name || t.operator || t.brand || flt.label,
        operator: t.operator || t.brand || "",
        power: t["socket:type2_combo:output"] || t.capacity || "",
        isFast,
        fullText
      };
    });
    if (flt.regex) nodes = nodes.filter((n) => flt.regex.test(n.fullText));
    // Duplikate (gleiche Koordinaten) entfernen
    const seen = new Set();
    nodes = nodes.filter((n) => {
      const k = `${n.lat.toFixed(3)},${n.lon.toFixed(3)}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    nodes.sort((a, b) => Number(b.isFast) - Number(a.isFast));
    return nodes.slice(0, 3);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function updateChargingTips(foundStops = null) {
  const ul = $("outLadeTipps");
  if (!ul) return;
  const { stops, distKm, firstLegKm, chargeLegKm, avgStopMin, evName } = lastTripPlan;
  const flt = getChargerFilter();
  const items = [];

  if (stops === 0) {
    items.push(`<li><strong>Direktfahrt ohne Schnellladestopp:</strong> ${Math.round(distKm)} km sind mit einer vollen Ladung machbar (Reichweite ~${Math.round(firstLegKm)} km bei 100→10 %).</li>`);
    items.push(`<li><strong>Tipp am Zielort:</strong> Falls du vor Ort nachladen möchtest, nutze günstige AC-Ladesäulen (11 kW, oft 0,35–0,45 €/kWh) statt teurer Autobahn-HPCs.</li>`);
  } else {
    const shownStops = Math.min(stops, 5);
    for (let i = 0; i < shownStops; i++) {
      const kmPos = Math.round(firstLegKm + i * chargeLegKm);
      const stopMeta = foundStops && foundStops[i];
      if (stopMeta) {
        const gmaps = `https://www.google.com/maps/search/${encodeURIComponent(flt.mapsQuery)}/@${stopMeta.lat.toFixed(4)},${stopMeta.lon.toFixed(4)},11z`;
        const names = stopMeta.chargers.length
          ? ` · z. B. ${stopMeta.chargers.map((c) => c.name).slice(0, 2).join(", ")}`
          : ` · keine ${flt.label} im OSM-Radius`;
        items.push(`<li><strong>Ladestopp ${i + 1} (ca. bei km ${kmPos}):</strong> ~${avgStopMin} Min. (10→80 %)${names} · <a href="${gmaps}" target="_blank" rel="noopener">${flt.label} in Maps ↗</a></li>`);
      } else {
        items.push(`<li><strong>Ladestopp ${i + 1} (ca. bei km ${kmPos}):</strong> ~${avgStopMin} Min. (10→80 %) – Route laden für ${flt.label} auf der Karte.</li>`);
      }
    }
    const netzHinweis = flt.key === "tesla"
      ? `<strong>Tesla Supercharger-Tipp:</strong> Fast alle V3/V4-Supercharger in DE/FR/CH sind für Fremdmarken offen (via Tesla-App, mit Abo oft günstiger).`
      : `<strong>Lade-Tipp für ${evName}:</strong> Am schnellsten lädst du zwischen <strong>10 % und 80 % SoC</strong>. HPC-Parks abseits von Raststätten (EnBW, Ionity, Fastned, Tesla Supercharger) sind oft günstiger und zuverlässiger.`;
    items.push(`<li>${netzHinweis}</li>`);
  }
  ul.innerHTML = items.join("");
}

async function renderRouteOnMap() {
  initMap();
  if (!mapInstance || !lastRouteGeo) return;
  mapLayerGroup.clearLayers();

  const { latlngs, p1, p2, km } = lastRouteGeo;
  const flt = getChargerFilter();
  const line = L.polyline(latlngs, { color: "#0f4c3e", weight: 4, opacity: 0.9 }).addTo(mapLayerGroup);
  L.circleMarker([p1.lat, p1.lon], { radius: 7, color: "#0f172a", fillColor: "#ffffff", fillOpacity: 1, weight: 2.5 })
    .bindPopup(`<strong>Start:</strong> ${p1.name}`).addTo(mapLayerGroup);
  L.circleMarker([p2.lat, p2.lon], { radius: 7, color: "#0f4c3e", fillColor: "#0f4c3e", fillOpacity: 1, weight: 2 })
    .bindPopup(`<strong>Ziel:</strong> ${p2.name} (${km} km)`).addTo(mapLayerGroup);
  mapInstance.fitBounds(line.getBounds(), { padding: [24, 24] });

  const { stops, firstLegKm, chargeLegKm } = lastTripPlan;
  const oneWayStops = isRoundTrip ? Math.ceil(stops / 2) : stops;
  if (oneWayStops === 0) {
    $("mapStatus").textContent = `Route geladen (${km} km) – kein Schnellladestopp nötig.`;
    updateChargingTips([]);
    return;
  }

  $("mapStatus").textContent = `Suche ${flt.label} entlang der Route (${oneWayStops} Stopp-Korridor${oneWayStops > 1 ? "e" : ""})…`;
  const stopResults = [];
  const limit = Math.min(oneWayStops, 4);
  for (let i = 0; i < limit; i++) {
    const kmPos = firstLegKm + i * chargeLegKm;
    const frac = Math.min(0.92, kmPos / Math.max(1, km));
    const pt = pointAtFraction(latlngs, frac);
    if (!pt) continue;
    const chargers = await findFastChargersNear(pt[0], pt[1]);
    stopResults.push({ lat: pt[0], lon: pt[1], chargers });

    const gmaps = `https://www.google.com/maps/search/${encodeURIComponent(flt.mapsQuery)}/@${pt[0].toFixed(4)},${pt[1].toFixed(4)},11z`;
    L.circleMarker(pt, { radius: 9, color: "#0284c7", fillColor: "#0284c7", fillOpacity: 0.2, weight: 2 })
      .bindPopup(`<strong>Empfohlener Ladestopp ${i + 1}</strong><br>ca. bei km ${Math.round(kmPos)}<br><a href="${gmaps}" target="_blank" rel="noopener">${flt.label} in Google Maps ↗</a>`)
      .addTo(mapLayerGroup);

    chargers.forEach((c) => {
      const cUrl = `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lon}`;
      L.circleMarker([c.lat, c.lon], { radius: 6, color: "#0f4c3e", fillColor: "#10b981", fillOpacity: 0.95, weight: 1.5 })
        .bindPopup(`<strong>⚡ ${c.name}</strong>${c.operator && c.operator !== c.name ? `<br>${c.operator}` : ""}${c.power ? `<br>${c.power}` : ""}<br><a href="${cUrl}" target="_blank" rel="noopener">Navigation starten ↗</a>`)
        .addTo(mapLayerGroup);
    });
  }
  const totalFound = stopResults.reduce((s, r) => s + r.chargers.length, 0);
  $("mapStatus").textContent = totalFound > 0
    ? `${totalFound} × ${flt.label} entlang der Route markiert (grüne Punkte).`
    : `Keine ${flt.label} im OSM-Radius gefunden – tippe auf einen blauen Stopp-Kreis für Google Maps.`;
  updateChargingTips(stopResults);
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
    const routeUrl = `https://router.project-osrm.org/route/v1/driving/${p1.lon},${p1.lat};${p2.lon},${p2.lat}?overview=simplified&geometries=geojson&steps=true`;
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

    const coords = (route.geometry?.coordinates || []).map(([lon, lat]) => [lat, lon]);
    if (coords.length) {
      lastRouteGeo = { latlngs: coords, p1: { lat: +p1.lat, lon: +p1.lon, name: p1.name }, p2: { lat: +p2.lat, lon: +p2.lon, name: p2.name }, km };
      renderRouteOnMap();
    }
  } catch (err) {
    status.textContent = `Hinweis: ${err.message} – Distanz & Anteile können direkt eingegeben werden.`;
  } finally {
    btn.disabled = false;
  }
}

function renderAddresses() {
  for (const selId of ["startPreset", "zielPreset"]) {
    const sel = $(selId);
    sel.innerHTML = `<option value="">– Gespeicherte Adresse wählen –</option>` +
      addresses.map((a, i) => `<option value="${i}">${a.label}: ${a.address}</option>`).join("");
  }

  const chips = $("quickChips");
  chips.innerHTML = "";
  addresses.forEach((a, i) => {
    if (i === 0) return;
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

  const list = $("addrList");
  list.innerHTML = "";
  addresses.forEach((a, i) => {
    const row = document.createElement("div");
    row.className = "addr-row";

    const inpLabel = document.createElement("input");
    inpLabel.type = "text";
    inpLabel.value = a.label;
    inpLabel.placeholder = "Name";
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
    delBtn.addEventListener("click", () => {
      addresses.splice(i, 1);
      saveAddresses();
      renderAddresses();
    });

    row.append(inpLabel, inpAddr, delBtn);
    list.appendChild(row);
  });
}

// Profil Import / Export Events
$("profileToggleBtn").addEventListener("click", () => {
  $("profileBox").classList.toggle("hidden");
});
$("profileExportBtn").addEventListener("click", async () => {
  const code = JSON.stringify(getProfileObject());
  const ta = $("profileCodeInput");
  ta.value = code;
  ta.focus();
  ta.select();
  try {
    await navigator.clipboard.writeText(code);
    showHint("profileHint", "Profil-Code kopiert ✓");
  } catch {
    showHint("profileHint", "Code markiert – bitte kopieren");
  }
});
$("profileApplyBtn").addEventListener("click", () => {
  const raw = $("profileCodeInput").value.trim();
  if (!raw) { showHint("profileHint", "Bitte Code einfügen"); return; }
  try {
    const msg = applyProfileImport(raw);
    showHint("profileHint", msg);
  } catch {
    showHint("profileHint", "Ungültiger JSON-Code");
  }
});
$("profileResetBtn").addEventListener("click", () => {
  localStorage.removeItem(PROFILE_STORAGE_KEY);
  localStorage.removeItem(ADDR_STORAGE_KEY);
  location.reload();
});

// Adress-Editor Events
$("startPreset").addEventListener("change", (e) => {
  const item = addresses[e.target.value];
  if (item) { $("start").value = item.address; e.target.value = ""; }
});
$("zielPreset").addEventListener("change", (e) => {
  const item = addresses[e.target.value];
  if (item) { $("ziel").value = item.address; e.target.value = ""; fetchRoute(); }
});
$("addrEditBtn").addEventListener("click", () => {
  const hidden = $("addrEditor").classList.toggle("hidden");
  $("addrEditBtn").textContent = hidden ? "Adressen bearbeiten" : "Fertig";
});
$("addrAddBtn").addEventListener("click", () => {
  addresses.push({ label: `Ort ${addresses.length + 1}`, address: "" });
  saveAddresses();
  renderAddresses();
});
$("addrExportBtn").addEventListener("click", async () => {
  const code = JSON.stringify(addresses);
  const ta = $("addrCodeInput");
  $("addrIoBox").classList.remove("hidden");
  ta.value = code;
  ta.focus();
  ta.select();
  try {
    await navigator.clipboard.writeText(code);
    showHint("addrSavedHint", "Export-Code kopiert ✓");
  } catch {
    showHint("addrSavedHint", "Code unten markiert – bitte kopieren");
  }
});
$("addrImportBtn").addEventListener("click", () => {
  $("addrIoBox").classList.remove("hidden");
  $("addrCodeInput").value = "";
  $("addrCodeInput").focus();
});
$("addrIoCloseBtn").addEventListener("click", () => $("addrIoBox").classList.add("hidden"));
$("addrApplyBtn").addEventListener("click", () => {
  const raw = $("addrCodeInput").value.trim();
  if (!raw) { showHint("addrSavedHint", "Bitte Code einfügen"); return; }
  try {
    const msg = applyProfileImport(raw);
    $("addrIoBox").classList.add("hidden");
    showHint("addrSavedHint", msg);
  } catch {
    showHint("addrSavedHint", "Ungültiger Code");
  }
});
$("addrResetBtn").addEventListener("click", () => {
  addresses = DEFAULT_ADDRESSES.map((a) => ({ ...a }));
  saveAddresses();
  renderAddresses();
});

// Fahrzeug- & Rechen-Events
$("variante").addEventListener("change", () => {
  $("kaufpreis").value = MODELS[$("variante").value].defaultPrice;
  saveProfileLocal();
  calculate();
});
$("haltedauer").addEventListener("input", () => {
  $("restwertPct").value = defaultResidualPct(Math.max(1, num("haltedauer", 15)));
  saveProfileLocal();
  calculate();
});
$("routeBtn").addEventListener("click", fetchRoute);
$("loadMapBtn").addEventListener("click", fetchRoute);
$("chargerFilter").addEventListener("change", () => {
  saveProfileLocal();
  if (lastRouteGeo) renderRouteOnMap();
  else updateChargingTips();
});
$("mapDetails").addEventListener("toggle", () => {
  if ($("mapDetails").open && mapInstance) setTimeout(() => mapInstance.invalidateSize(), 120);
});
$("roundTripBtn").addEventListener("click", () => {
  isRoundTrip = !isRoundTrip;
  const btn = $("roundTripBtn");
  btn.classList.toggle("active", isRoundTrip);
  btn.setAttribute("aria-pressed", String(isRoundTrip));
  btn.textContent = isRoundTrip ? "Hin & Zurück (2×)" : "Einfach (1×)";
  calculate();
});
$("profApplyBtn").addEventListener("click", () => {
  computeUsageProfile(true);
  saveProfileLocal();
  calculate();
});
$("profAutoSync").addEventListener("change", () => {
  saveProfileLocal();
  calculate();
});

[
  "distanz", "pctAutobahn", "pctLand", "pctStadt",
  "ac", "heizung", "sitzheizung",
  ...PROFILE_FIELDS
].forEach((id) => {
  $(id).addEventListener("input", () => {
    if (PROFILE_FIELDS.includes(id)) saveProfileLocal();
    calculate();
  });
});
["pv5Modus", "autoAktiv"].forEach((id) => {
  $(id).addEventListener("change", () => { saveProfileLocal(); calculate(); });
});

loadProfileLocal();
renderAddresses();
if (addresses[0]?.address && addresses[0].address !== "Frankfurt am Main") {
  $("start").value = addresses[0].address;
}
initMap();
calculate();
