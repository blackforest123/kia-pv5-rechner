# Mobilitätskosten-Rechner & Vergleich

Schlanke, statische Web-App (reines HTML/CSS/JS ohne Abhängigkeiten) zum Vergleichen von **E-Auto**, **Diesel**, **Fahrrad** und **Zug** inkl. Reichweite, Ladestopps, Gesamt-Mobilitätsbudget, Spar-Empfehlungen und CO₂e-Bilanz.

**Live-App:** https://blackforest123.github.io/kia-pv5-rechner/

## Funktionen
- **Strecke & Ziele**: OpenStreetMap/OSRM-Routing inkl. Autobahn/Land/Stadt-Erkennung, Hin- & Zurück-Toggle und lokal gespeicherten Schnellzielen
- **E-Auto & Fahrprofil**: Frei benennbares E-Auto (Basisdaten E-Van 71,2 / 51,5 kWh), Tempo, Klima, Heizung, Sitzheizung, Ladestopps & Ladezeit
- **Kostenvergleich**: Fahrrad vs. Zug vs. E-Auto vs. Diesel nach Personenanzahl (Fahrt, €/km, €/Jahr, €/Monat, €/Std.)
- **Gesamt-Mobilitätsbudget & CO₂e**: Einkommens-Schranke (%), CO₂e-Budget (kg/Jahr) und automatische Spar- & CO₂-Hebel
- **Lokal & Privat**: Alle persönlichen Daten, Adressen und Profile bleiben ausschließlich im Browser (`localStorage`).

## Anleitung: Profil & Adressen importieren / exportieren

Alle Eingaben werden automatisch lokal im Browser gespeichert. Über **„Profil Import / Export“** (oben rechts in der App) kannst du deine Daten sichern oder zwischen Geräten (z. B. PC ↔ Handy) übertragen:

1. **Exportieren:** Eigene Werte & Adressen in der App einstellen → oben rechts **„Profil Import / Export“** → **„Exportieren“** (kopiert deinen persönlichen JSON-Code).
2. **Importieren:** Auf dem Zielgerät **„Profil Import / Export“** öffnen → JSON-Code in das Textfeld einfügen → **„Import übernehmen“**.

### Unterstützte JSON-Formate (neutrale Beispiele)

**1. Nur eigene Adressen:**
```json
[
  {"label": "Home", "address": "Frankfurt am Main"},
  {"label": "Arbeiten", "address": "Mainz"},
  {"label": "Urlaub", "address": "Hamburg"}
]
```

**2. Einzelne Fahrzeug- oder Kostenwerte (Teil-Import):**
```json
{
  "eAutoName": "Mein E-Auto",
  "kaufpreis": "38000",
  "haltedauer": "12",
  "einkommenMonat": "3500",
  "mobSchrankePct": "10"
}
```

**3. Komplett-Profil (alle Felder + Adressen):**
```json
{
  "version": 1,
  "fields": {
    "eAutoName": "E-Auto",
    "variante": "71",
    "kaufpreis": "42690",
    "haltedauer": "15",
    "jahresKm": "15000",
    "personen": "3",
    "einkommenMonat": "3500",
    "mobSchrankePct": "10"
  },
  "addresses": [
    {"label": "Home", "address": "Frankfurt am Main"},
    {"label": "Wochenende", "address": "Köln"}
  ]
}
```
