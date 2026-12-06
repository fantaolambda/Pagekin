// Qualify the actual upstream worker rather than bypassing project integrity verification.
import { configurePlatform } from './electron-compat'
const root=process.env.PAGEKIN_MOBILE_WORKER_DATA
if(!root)throw Error('MOBILE_WORKER_DATA_REQUIRED')
configurePlatform({userData:root,locale:'zh-CN'})
await import('../../electron/services/project-sqlite-worker')
