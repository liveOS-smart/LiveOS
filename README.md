# LiveOS – persönliche Allzweck-KI

Responsive KI-Chat-App mit E-Mail-Registrierung, Passwort-Wiederherstellung, privaten synchronisierten Chats und einer Local-First-KI. Normale Textnachrichten werden direkt im Browser über WebGPU mit einem passenden Qwen-2.5-Modell verarbeitet. Externe KI-Fallbacks sind deaktiviert.

## Projekt
- Live-App: https://liveos-smart.github.io/LiveOS/
- Supabase-Projekt: `hwopliqwicmzpeuvzvlk` (eu-central-1)
- Lokale Modelle: `Qwen2.5-3B-Instruct-q4f16_1-MLC` und `Qwen2.5-7B-Instruct-q4f16_1-MLC`
- Laufzeit: WebLLM über WebGPU; Modellgewichte werden beim ersten Start geladen und im Browsercache gespeichert.
- Geräteauswahl: Smartphones und Tablets verwenden die kompakte 3B-Variante; leistungsfähige Geräte können die 7B-Variante erhalten.

## KI und Recherche
- Normale Textnachrichten werden ausschließlich lokal auf dem Gerät verarbeitet.
- Das lokale KI-Modul hat keinen Cloud-Fallback. Wenn WebGPU oder das lokale Modell nicht verfügbar ist, zeigt LiveOS einen Fehler, statt eine Nachricht an einen externen KI-Anbieter weiterzugeben.
- LiveOS Search durchsucht ausschließlich den eigenen, kuratierten Quellenindex in Supabase. Es gibt keinen externen Suchanbieter als Backup.
- Der eigene Index wird über freigegebene RSS-/Atom-Quellen aktualisiert. Diese Quellenabrufe sind Webzugriffe; sie sind keine externen KI-Anfragen.
- Die lokale KI kann Text- und Code-Dateien verarbeiten. Bild- und PDF-Analysen sind deaktiviert.
- KI kann Fehler machen. Wichtige Informationen und Entscheidungen sollten anhand verlässlicher Quellen geprüft werden.

## Zugang und Bonuscodes
- Das Bonusfenster bietet Code-Eingabe und zeigt den aktuell aktiven Bonusstatus.
- Administratoren können einmalig einlösbare Bonuscodes erstellen. Ein neu erstellter Code ist 24 Stunden einlösbar.
- Ein eingelöster Code wird dem LiveOS-Konto zugeordnet und im Bonusstatus angezeigt. Konkrete Tarifvorteile und Laufzeiten sind noch nicht hinterlegt.
- Ein echtes wiederkehrendes Abo mit Tarifstufen, Laufzeiten und Zahlungsabwicklung ist noch nicht angebunden. Das bestehende Bonussystem darf daher nicht als bezahltes Abo bezeichnet werden.

## Backend
- `public.liveos_ai_conversations`: private Chatdaten, RLS ist aktiviert.
- `public.liveos_user_preferences`: persönliche Einstellungen.
- `liveos-search`: eigener Suchindex mit geschützter Suche und synchronisierten RSS-/Atom-Quellen.
- `liveos-bonus`: Authentifizierung, Code-Erstellung, einmalige Einlösung und Bonusstatus.
- `liveos-openrouter`: nimmt keine KI-Anfragen mehr an und antwortet mit HTTP 410 (`LOCAL_ONLY_MODE`).
- `liveos-chat`: weist neue KI-Anfragen ebenfalls mit HTTP 410 zurück. Nur das Löschen bereits vorhandener externer Gemini-Sitzungen bleibt aus Datenschutzgründen möglich.

## Datenschutz und Betrieb
- Chatnachrichten werden weiterhin im privaten LiveOS-Konto synchronisiert. Die Kontosynchronisierung und der Suchindex benötigen Internetzugang.
- Der eigentliche Prompt wird für normale Textantworten nicht an einen KI-Anbieter übertragen.
- Fehler werden dem betroffenen Nutzer in LiveOS angezeigt. Private Chats, Zugangsdaten, Tokens und interne Schlüssel werden nicht öffentlich geteilt.
- Lokale KI bedeutet nicht, dass die gesamte App garantiert kostenfrei oder offline betrieben werden kann: Hosting, Datenbank, Speicher, Datenverkehr und der erstmalige Modell-Download benötigen weiterhin Infrastruktur.

## Originales App-Icon
Das unveränderte LiveOS-Gehirn-SVG liegt in `assets/liveos-icon.svg`.

## Notfallkopie
Die vorherige Alltagsassistent-Version bleibt als `index-alltagsassistent-backup.html` erhalten.
