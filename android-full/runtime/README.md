# Mobile host compatibility modules

- `sqlite-compat.cjs`: synchronous SQLite compatibility experiment, validated with the original Pagekin migration registry on desktop Node 24.
- `electron-compat.ts`: explicit platform boundary for app-data controllers, does not implement desktop UI APIs.
- `controller-host.ts`: restricted loopback transport, random bearer capability, origin rejection, explicit channel allowlist. Registers original startup, model, prompt and Skill controllers instead of approximating their responses.

The controller qualification tests use synthetic model endpoints and a test-only file picker. This is not yet wired to an Android WebView or Storage Access Framework. API keys in the original model store are not yet migrated to Android Keystore. Do not distribute this host as a complete APK. Project/generation/database/knowledge IPC remains unported.
