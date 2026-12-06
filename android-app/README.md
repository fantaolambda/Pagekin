# Pagekin Android community preview (0.1.0)

This is a first mobile vertical slice, NOT the full desktop port. It reuses the upstream built-in prompt catalog and renderPrompt, with a new touch-first Android WebView UI and a native HTTPS transport. GPL-3.0 (see root LICENSE). No official affiliation implied.

Supported: local multiple books, editable story premise / characters / world / outline, chapter blueprints, chapter drafts, review, revision, notes, manual acceptance, local persistence, text sharing, custom OpenAI-compatible HTTPS endpoint. API keys are session-only; data is not synced with desktop.

Not yet supported: Electron workspace renderer, desktop SQLite project format, structured character timelines, LanceDB/RAG, Skills, Anthropic/Gemini native protocols, streaming/cancel/background jobs, version history, import/backup, production signing. The raw structured model results are shown as editable text; original desktop schema validation is not yet ported. Do not use this preview as your only copy of important manuscripts.

Build: use the Android Preview GitHub Actions workflow on the android branch. It bundles the original TS prompt code with esbuild and compiles a debug APK. The workflow's artifact is for installation testing, not a production release.

Local build (JDK 17, Android SDK 35, Gradle 8.9, Node 22):
```sh
npx --yes --package=esbuild@0.25.5 esbuild android-app/prompt-entry.ts --bundle --platform=browser --format=iife --global-name=PagekinPrompts --target=es2022 --outfile=android-app/app/src/main/assets/prompts.js
gradle -p android-app :app:assembleDebug
```
