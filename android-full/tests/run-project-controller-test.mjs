import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
const adapter=pathToFileURL(resolve('android-full/runtime/sqlite-compat.cjs')).href
const arrow=resolve('android-full/runtime/apache-arrow.cjs')
const hook=registerHooks({resolve(specifier,context,next){if(specifier==='apache-arrow'&&existsSync(arrow))return {url:pathToFileURL(arrow).href,shortCircuit:true};if(specifier==='better-sqlite3')return {url:adapter,shortCircuit:true};return next(specifier,context)}})
try{const {qualifyProjectController}=await import('./project-controller-test.bundle.mjs');await qualifyProjectController()}finally{hook.deregister()}
