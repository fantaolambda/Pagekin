import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const adapter=pathToFileURL(resolve('android-full/runtime/sqlite-compat.cjs')).href
const hook=registerHooks({resolve(specifier,context,next){if(specifier==='better-sqlite3')return {url:adapter,shortCircuit:true};return next(specifier,context)}})
try{const {qualifyProjectController}=await import('./project-controller-test.bundle.mjs');await qualifyProjectController()}finally{hook.deregister()}
