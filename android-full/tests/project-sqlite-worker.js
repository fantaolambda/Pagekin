// Generated upstream worker bundle is staged alongside this entry point in CI.
import {registerHooks} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {existsSync} from 'node:fs'
const sqlite=pathToFileURL(resolve('android-full/runtime/sqlite-compat.cjs')).href
const arrow=resolve('android-full/runtime/apache-arrow.cjs')
registerHooks({resolve(specifier,context,next){if(specifier==='apache-arrow'&&existsSync(arrow))return {url:pathToFileURL(arrow).href,shortCircuit:true};if(specifier==='better-sqlite3')return {url:sqlite,shortCircuit:true};return next(specifier,context)}})
await import('./project-sqlite-worker.bundle.mjs')
