# LiveOS – persönliche Allzweck-KI

Responsive KI-Chat-App mit E-Mail-Registrierung, Passwort-Wiederherstellung, privaten synchronisierten Chats und einer Local-First-KI-Architektur. Normale Textnachrichten werden standardmäßig direkt im Browser über WebGPU mit Qwen 2.5 verarbeitet. Supabase übernimmt Anmeldung, Chat-Synchronisierung und den eigenen Rechercheindex.

## Projekt
- Live-App: https://liveos-smart.github.io/LiveOS/
- Supabase-Projekt: `hwopliqwicmzpeuvzvlk` (eu-central-1)
- Lokale Modelle: `Qwen2.5-3B-Instruct-q4f16_1-MLC` und `Qwen2.5-7B-Instruct-q4f16_1-MLC`
- Laufzeit: WebLLM über WebGPU; Modellgewichte werden im Browsercache gespeichert.
- Cloud-Fallback: `qwen/qwen-2.5-72b-instruct:free` über eine geschützte Supabase Edge Function und nur nach ausdrücklicher Nutzerzustimmung.

## KI und Recherche
- Normale Textnachrichten werden auf unterstützten Geräten lokal im Browser berechnet.
- LiveOS wählt je nach Gerätefähigkeit ein kompaktes 3B- oder ein größeres 7B-Modell.
- Beim ersten Modell-Download wird die Zustimmung des Nutzers eingeholt. Der Modellcache kann anschließend wiederverwendet werden.
- Für Recherche verwendet LiveOS zuerst den eigenen, kuratierten Quellenindex.
- Der lokale Suchmodus (`localOnly: true`) ruft bei fehlenden Treffern keinen externen Suchanbieter auf.
- Wenn WebGPU nicht verfügbar ist oder die lokale KI nicht antworten kann, fragt LiveOS vor einer Übertragung des begrenzten Gesprächskontexts an das externe Cloud-Ersatzmodell nach Zustimmung.
- Bild- und PDF-Anhänge können vom lokalen Textmodell nicht visuell ausgewertet werden. Diese optionalen Analysen laufen nur nach gesonderter Nutzerzustimmung über den bestehenden externen Anhangsdienst.
- KI kann Fehler machen. Wichtige Informationen und Entscheidungen sollten anhand verlässlicher Quellen geprüft werden.

## Backend
- `public.liveos_ai_conversations`: private Chatdaten, RLS ist aktiviert.
- `public.liveos_user_preferences`: persönliche Einstellungen.
- `public.liveos_ai_rate_limits`: interne Nutzungszähler der bisherigen Cloud-Integration.
- `liveos-search`: eigener Quellenindex mit geschützter Suche und synchronisierten RSS-/Atom-Quellen.
- `liveos-openrouter`: geschützte Cloud-Fallback-Funktion mit JWT-Prüfung und gemeinsamem Sicherheitslimit.
- `liveos-chat`: bleibt für optionale Bild-/PDF-Verarbeitung und das Aufräumen älterer externer KI-Sitzungen bestehen; normale Textnachrichten verwenden diesen Weg nicht mehr.

## Benötigte Supabase-Secrets
- `OPENROUTER_API_KEY`: optionaler Schlüssel für den Cloud-Fallback. Ohne diesen Schlüssel funktioniert die lokale KI weiterhin; nur der Fallback bleibt deaktiviert.
- `GEMINI_API_KEY`: nur erforderlich, solange die optionale Bild-/PDF-Verarbeitung über den bestehenden Anhangsdienst angeboten werden soll.
- Supabase-interne Schlüssel werden ausschließlich serverseitig in Edge Function Secrets verwendet und niemals in den Browsercode eingetragen.

## Datenschutz und Kosten
- Chatnachrichten werden weiterhin im privaten LiveOS-Konto synchronisiert.
- Die lokale Textverarbeitung sendet den eigentlichen Prompt nicht an einen KI-Anbieter. Die Anmeldung und Chat-Synchronisierung verwenden weiterhin Supabase.
- Recherche kann Suchanfragen an den eigenen LiveOS-Index senden. Der Local-Only-Modus verhindert den kostenpflichtigen externen Such-Backup-Aufruf.
- Eine externe KI-Verarbeitung erfolgt nur nach expliziter Zustimmung. Der kostenlose Cloud-Fallback hat ein gemeinsames, serverseitig begrenztes Kontingent für alle Nutzer.
- Lokale KI bedeutet nicht, dass die gesamte App garantiert kostenfrei betrieben werden kann: Hosting, Datenbank, Speicher und Datenverkehr können weiterhin Kosten verursachen.

## Originales App-Icon
Das unveränderte LiveOS-Gehirn-SVG liegt in `assets/liveos-icon.svg`.

## Notfallkopie
Die vorherige Alltagsassistent-Version bleibt als `index-alltagsassistent-backup.html` erhalten.
