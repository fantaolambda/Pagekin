// Generated upstream worker bundle is staged alongside this entry point in CI.
import {registerHooks} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const sqlite=pathToFileURL(resolve('android-full/runtime/sqlite-compat.cjs')).href
registerHooks({resolve(specifier,context,next){if(specifier==='better-sqlite3')return {url:sqlite,shortCircuit:true};return next(specifier,context)}})
await import('./project-sqlite-worker.bundle.mjs')
