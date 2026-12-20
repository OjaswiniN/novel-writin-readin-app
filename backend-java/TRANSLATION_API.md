# Multilingual reading / translation API

All routes use bearer authentication, base /api/v1.

| Method | Path | Body / query |
|---|---|---|
| GET | /reader/translation-languages | supported target codes and AI availability |
| GET / PUT | /writer/books/{book}/translation-policy | PUT allowAi |
| PUT | /writer/books/{book}/chapters/{chapter}/translations/{language} | sourceRevision, title, body |
| GET | /writer/books/{book}/chapters/{chapter}/translations | revision |
| DELETE | /writer/books/{book}/chapters/{chapter}/translations/{language} | revision |
| GET | /reader/books/{book}/chapters/{chapter}/translations | current published revision summaries |
| GET / POST | /reader/books/{book}/chapters/{chapter}/translations/{language} | GET state/content, POST request translation |

Target codes: en, hi, ja, ko, zh, es, fr, de, pt, ar, ru, bn, ta, te, mr, ur, it, tr. These are API-supported targets, not a claim that a provider is available or supports all languages. Same base language as original is rejected.

Authors can create a manual translation for an existing revision, even if that revision is still draft. Readers access only the current published revision. Translations are labeled author or ai. Author-created content overrides AI for the same revision/language. AI is opt-in per book; revocation hides AI output and invalidates pending jobs. An already in-flight provider call cannot be recalled. Original text is unchanged. Republishing a new revision makes prior translations unavailable to readers; writers can manage past revisions.

AI requests are deduplicated per chapter/revision/language and processed by a provider-independent database worker. It claims jobs with a five-minute lease, up to three attempts, retries after at least 30 seconds, and validates result length. Provider calls run outside database transactions. No actual translation service is configured. Implement TranslationProvider with explicit provider timeouts, privacy/data-processing terms, supported language checks, credentials, quotas and budget controls before enabling TALEO_TRANSLATION_WORKER_ENABLED=true. Without a provider the API reports unavailable and new AI requests return 503. The test fixture is not real translation. A failed translation can be deleted by its author before retry.

Translation returns plain text, not faithful rich formatting. Inline comments/highlights use original text offsets; do not apply them directly to translated text. The live reader language selector is connected in More reading options → Translate and Reading settings → Language. Full translated text is shown separately; original offsets, bookmarks and annotations are unchanged. Explicitly finishing a translated chapter saves completion at the original chapter boundary. Next chapters open in original mode until a language is selected. Writer Cloud drafts → Story translations supports manual revision-specific create/edit/delete and per-story AI permission. Existing author translations can be reopened via GET /writer/books/{book}/chapters/{chapter}/translations/{language}?revision=n. Reader GET /reader/books/{book}/chapters/{chapter}/translation-options returns allowed target codes, current revision, permission, provider status and available versions. New AI jobs have a basic 20 existing AI jobs created per book per rolling 24-hour cap; duplicates do not consume new jobs. This is not a global provider budget or durable billing quota; an author can delete/replace rows. Provider integration, licensing/commercial reuse permission workflow, real language QA and production budgets remain pending.
