# Mobilitätskosten-Rechner & Vergleich

Schlanke, statische Web-App (reines HTML/CSS/JS ohne Abhängigkeiten) zum Vergleichen von **E-Auto**, **Diesel**, **Fahrrad** und **Zug** inkl. Reichweite, Ladestopps, Gesamt-Mobilitätsbudget, Spar-Empfehlungen und CO₂e-Bilanz.

## Funktionen
- **Strecke & Ziele**: OpenStreetMap/OSRM-Routing inkl. Autobahn/Land/Stadt-Erkennung, Hin- & Zurück-Toggle und lokal gespeicherten Schnellzielen
- **E-Auto & Fahrprofil**: Frei benennbares E-Auto (Basisdaten E-Van 71,2 / 51,5 kWh), Tempo, Klima, Heizung, Sitzheizung, Ladestopps & Ladezeit
- **Kostenvergleich**: Fahrrad vs. Zug vs. E-Auto vs. Diesel nach Personenanzahl (Fahrt, €/km, €/Jahr, €/Monat, €/Std.)
- **Gesamt-Mobilitätsbudget & CO₂e**: Einkommens-Schranke (%), CO₂e-Budget (kg/Jahr) und automatische Spar- & CO₂-Hebel
- **Lokal & Privat**: Alle persönlichen Daten, Adressen und Profile bleiben im Browser (`localStorage`) und sind per JSON-Import/Export übertragbar
