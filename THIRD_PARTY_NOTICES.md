# LiveOS – Third-Party Notices

Stand: 11. Dezember 2026

LiveOS enthält bzw. lädt beim Betrieb eigenständige Drittanbieter-Komponenten. Diese bleiben unter den jeweiligen Lizenzbedingungen ihrer Rechteinhaber. Die folgenden Angaben beziehen sich auf die aktuell im Projekt eingebundenen Komponenten; transitive Abhängigkeiten und konkret ausgelieferte Modellartefakte müssen bei jedem Update erneut geprüft werden.

| Komponente | In LiveOS | Lizenz / Hinweise |
|---|---|---|
| WebLLM | `@mlc-ai/web-llm@0.2.89`, dynamisch über esm.run geladen | Apache License 2.0; zusätzliche Drittanbieterhinweise im WebLLM-Repository: https://github.com/mlc-ai/web-llm/blob/main/LICENSE |
| Qwen2.5-0.5B-Instruct | MLC-quantisierte lokale Modellvariante | Offizielle Modellkarte nennt Apache License 2.0: https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct |
| Qwen2.5-1.5B-Instruct | MLC-quantisierte lokale Modellvariante | Offizielle Modellkarte nennt Apache License 2.0: https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct |
| Qwen2.5-7B-Instruct | MLC-quantisierte lokale Modellvariante | Offizielle Modellkarte nennt Apache License 2.0: https://huggingface.co/Qwen/Qwen2.5-7B-Instruct |
| Qwen2.5-3B-Instruct | MLC-Quantisierung `mlc-ai/Qwen2.5-3B-Instruct-q4f16_1-MLC`; deren Modellseite nennt Qwen2.5-3B-Instruct als feinabgestimmtes Basismodell | Die aktuelle Basismodellkarte führt `qwen-research`. Die Research License gewährt Nutzungsrechte nur für nicht-kommerzielle Zwecke; für kommerzielle Verwendung muss eine separate Lizenz von Alibaba Cloud angefragt werden. Die MLC-Quantisierung hebt die Lizenz des Basismodells nicht automatisch auf. Nutzung in einem geschäftlichen Angebot vorab rechtlich prüfen: https://huggingface.co/mlc-ai/Qwen2.5-3B-Instruct-q4f16_1-MLC · https://huggingface.co/Qwen/Qwen2.5-3B-Instruct · https://huggingface.co/Qwen/Qwen2.5-3B/blob/main/LICENSE |
| Supabase JS | `@supabase/supabase-js@2.119.2` | MIT License: https://github.com/supabase/supabase-js/blob/master/LICENSE |
| jsDelivr / esm.run | CDN-Auslieferung der Supabase-JavaScript-Bibliothek und WebLLM-Laufzeit | Externe CDN-Infrastruktur und Subprozessoren; Datenschutzinfos: https://www.jsdelivr.com/terms/privacy-policy und https://github.com/jsdelivr/jsdelivr/blob/master/Sub-Processors.md |
| GitHub Pages / GitHub Raw | Website-Hosting und Auslieferung von Modellbibliotheken | Externe Plattformdienste; Datenschutzinfos: https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement |
| Hugging Face | Auslieferung von Modellgewichten und Dateien | Externer Modell- und Dateidienst; Datenschutzinfo: https://huggingface.co/privacy |

## Eigene Projektmaterialien

Eigenständige Beiträge zu LiveOS können urheberrechtlich geschützt sein, soweit die gesetzlichen Voraussetzungen erfüllt sind und die entsprechenden Rechte beim jeweiligen Rechteinhaber liegen. Dieses Repository enthält derzeit keine pauschale Open-Source-Lizenz für den gesamten LiveOS-Projektcode. Das öffentliche Einsehen des Repositorys ist keine allgemeine Erlaubnis zur Wiederverwendung oder Weiterverteilung.

Das Copyright an Drittanbieter-Software, Modellgewichten, Marken und Plattformen wird nicht vom LiveOS-Projekt beansprucht.

## Prüfpunkte vor kommerziellem Einsatz

- Die konkrete Qwen2.5-3B-Instruct-MLC-Variante benötigt eine gesonderte Prüfung, weil die aktuelle Basismodell-Lizenz kommerzielle Nutzung nicht pauschal erlaubt.
- Vor kommerzieller Verteilung sind die Lizenzdateien der einzelnen MLC-Modellartefakte und sämtlicher transitiver Laufzeitabhängigkeiten erneut zu prüfen.
- Der Betreiber muss die Herkunft und Rechtekette des LiveOS-Logos sowie fremder Grafiken dokumentieren.
