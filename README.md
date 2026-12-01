# LiveOS – persönliche Allzweck-KI

Responsive KI-Chat-App mit E-Mail-Registrierung, Anmeldung, E-Mail-Bestätigung, Passwort-Wiederherstellung, privaten synchronisierten Chats und Gemini 4 Hydrogen über eine geschützte Supabase Edge Function.

## Projekt
- Live-App: https://liveos-smart.github.io/LiveOS/
- Supabase-Projekt: `hwopliqwicmzpeuvzvlk` (eu-central-1)
- Gemini-Modell: `gemini-4-hydrogen`
- Google Search Grounding: aktiv; echte Quellen und Suchanfragen erscheinen unter der Antwort, sofern Google Zitate zurückgibt.

## Backend
- `public.liveos_ai_conversations`: private Chatdaten, RLS ist aktiviert.
- `public.liveos_ai_rate_limits`: private Anfragezähler; direkte Browser-Lese-/Schreibrechte sind entzogen.
- `public.consume_liveos_ai_quota(...)`: maximal 20 Nachrichten/Minute und 200/Tag pro Benutzer; nur `service_role` darf die Funktion ausführen.
- `liveos-chat`: aktive Edge Function mit JWT-Prüfung; prüft Konto und Chat-Eigentum, ruft Gemini auf und liefert echte Quellenzitate.

## Einmalige Supabase-Einstellungen
1. Authentication → URL Configuration: Site URL `https://liveos-smart.github.io/LiveOS/`.
2. Redirect URLs: `https://liveos-smart.github.io/LiveOS/**` hinzufügen.
3. Authentication → Providers → Email: Registrierungen und E-Mail/Passwort aktivieren; E-Mail-Bestätigung eingeschaltet lassen.
4. Project Settings → Edge Functions → Secrets: `GEMINI_API_KEY` muss als Secret gesetzt sein. Optional: `GEMINI_MODEL=gemini-4-hydrogen`.
5. Unter Authentication → Security and Protection den Schutz gegen kompromittierte Passwörter aktivieren, sofern dein Tarif die Option anbietet.
6. Für zuverlässigen E-Mail-Versand eigenen SMTP-Anbieter konfigurieren; der eingebaute Supabase-Testversand ist rate-limited.

**Wichtig:** Den Gemini-API-Key niemals in `index.html` oder GitHub eintragen. Er gehört ausschließlich in Supabase Edge Function Secrets.

## KI und Recherche
- Interactions API mit `gemini-4-hydrogen`, `thinking_level=high`, `max_output_tokens=65536` und `google_search`.
- Google Search entscheidet je nach Frage selbst, ob Suche nötig ist. Quellen erscheinen nur, wenn Google Zitate zurückgibt.
- KI kann Fehler machen. LiveOS weist auf die Überprüfung wichtiger Informationen hin.
- Beim Löschen eines Chats fordert LiveOS auch die Löschung der zugehörigen Google-Interaktion an.

## Datenschutz und Löschung
- Chatnachrichten werden in der eigenen Supabase-Benutzertabelle gespeichert und durch RLS abgeschirmt.
- Nachrichten werden zur Beantwortung an Google Gemini übermittelt. Google Search kann zusätzliche Suchanfragen ausführen und je nach Tarif Kosten verursachen.

## Originales App-Icon
Das unveränderte LiveOS-Gehirn-SVG liegt in `assets/liveos-icon.svg`.

## Notfallkopie
Die vorherige Alltagsassistent-Version bleibt als `index-alltagsassistent-backup.html` erhalten.