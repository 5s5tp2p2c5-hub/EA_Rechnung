# Haushaltsbuch – Einnahmen-Ausgaben-Rechnung als iPhone-Web-App

## Auf GitHub Pages veröffentlichen
1. Auf github.com ein neues Repository anlegen (z. B. `haushaltsbuch`).
2. Den **Inhalt** dieses Ordners hochladen (Add file → Upload files; auch die Ordner `icons` und `vendor` und die Datei `.nojekyll`).
3. Settings → Pages → Branch `main`, Ordner `/ (root)` → Save.
4. Nach ca. 1 Minute ist die App unter `https://<dein-name>.github.io/haushaltsbuch/` erreichbar.

> Deine Buchungen sind **nicht** im Repository enthalten. Sie liegen nur im Speicher deines iPhones. Auch bei einem öffentlichen Repository ist niemand in der Lage, sie zu sehen. Die Excel-Datei bitte **nicht** ins Repository laden.

## Auf dem iPhone installieren
Link in **Safari** öffnen → Teilen-Symbol → **Zum Home-Bildschirm**. Danach startet sie wie eine App und funktioniert auch offline.

## Erste Schritte
1. Mehr → **Aus Excel importieren** → `Einnahmen_Ausgaben_Rechnung.xlsx` wählen (aus Dateien/iCloud Drive). Alle vier Blätter werden eingelesen; Kategorien werden aus den Spalten übernommen.
2. Mehr → **Backup & Wiederherstellen** → „Jetzt sichern“ → „In Dateien sichern“ → iCloud Drive.
3. Optional: Mehr → Face-ID-Sperre einschalten.

## Wichtig zu wissen
- **Backup:** Die App legt täglich automatisch eine Sicherung im Gerät an (die letzten 5). Gegen Geräteverlust oder gelöschte Safari-Daten schützt nur die Sicherungsdatei in iCloud Drive. Die App erinnert nach 7 Tagen daran.
- **Face ID** ist eine Zugangssperre für die App-Oberfläche (über WebAuthn). Die Daten im Speicher werden dadurch nicht verschlüsselt.
- **Updates:** Nach einem neuen Upload auf GitHub die App einmal komplett schließen und zweimal öffnen. Wenn du Dateien änderst, erhöhe in `sw.js` die Version (`ea-v1` → `ea-v2`).
