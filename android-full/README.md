# Full Pagekin Android port — qualification lane

This branch is separate from the passing independent Android preview. Its goal is to preserve upstream Pagekin renderer, schemas and workflow implementations rather than rewrite only prompts.

Current implemented work: native SQLite compatibility experiment (Node built-in SQLite) with original Pagekin migration and persistence tests; original renderer build and static IPC inventory. These tests are host-side qualification, NOT proof of Android runtime support.

Release blockers: embed a supported Android Node runtime with working SQLite; qualify all repository operations and migration/backup/recovery behavior; implement a restricted asynchronous IPC/event bridge; mobile file-picker/permissions, secure credentials, native notifications, keyboard/lifecycle; port LanceDB or implement equivalent tested vector backend and portable knowledge format; original responsive workspace and all generation/protocols/skills/import/export; run the original end-to-end regression suite on actual Android emulator (ARM64 target qualification separately).

Do not publish an APK from this workflow. No stub or bypass of a failing release gate counts as feature completion. The existing preview remains on android; desktop master remains unchanged.
