# Knowledge compatibility experiment

The Android driver implements the subset of LanceDB used by Pagekin's original knowledge services using a separate SQLite file, typed column metadata, versioned rows, bound restricted filters, and exact vector distance calculations. It preserves Pagekin's own embedding space policy and text ranking rather than duplicating them.

It does not open raw desktop Lance files. A directory containing *.lance is rejected. Use the original portable knowledge format and rebuild embeddings for transfer. Exact search may be slower than native LanceDB, and version history grows until a safe retention/compaction design is implemented. No approximate indexing is claimed. This is an experimental driver with qualification tests, not a completed replacement or a release APK.
