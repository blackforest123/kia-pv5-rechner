# Kia PV5 – Reichweiten- & Fahrtkostenrechner

Schlanke, statische Web-App (HTML/CSS/JS ohne Abhängigkeiten) zur Berechnung von Reichweite, Ladestopps, Ladezeit sowie Kilometer- und Gesamtreisekosten für den **Kia PV5**.

## Funktionen
- **Start & Ziel** mit kostenloser Routenberechnung (OpenStreetMap Nominatim + OSRM) oder direkter km-Eingabe
- **Batterievarianten**: 71,2 kWh (67 kWh netto) & 51,5 kWh (48,5 kWh netto)
- **Autobahn-Tempo** (90–135 km/h) + **Klimaanlage**, **Heizung (Winter)**, **Sitzheizung**
- **Ausgabe**: Realverbrauch, Reichweite, Anzahl & Dauer der Ladestopps, Gesamtzeit, Reisekosten, €/km und €/Std. (inkl. Kaufpreis & Haltedauer)

## Recherchierte Basiswerte (Stand 2026)
- **Batterie**: 71,2 kWh brutto / 67,0 kWh netto (WLTP 412 km, 19,3 kWh/100 km) · 51,5 kWh brutto / 48,5 kWh netto (WLTP 295 km)
- **DC-Laden**: max. 150 kW (400 V), 10–80 % in ca. 30–35 Min.
- **Realer Autobahnverbrauch**: ca. 22–28 kWh/100 km je nach Tempo (ADAC-Test Ø 23,9 kWh/100 km)
- **Listenpreise DE**: ab 38.690 € (51,5 kWh) bzw. ab 42.690 € (71,2 kWh)
