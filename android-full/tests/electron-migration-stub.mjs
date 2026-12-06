// Only for migration qualification on CI; not the mobile Electron implementation.
import { tmpdir } from 'node:os';
export const app={getPath(name){if(name!=='userData')throw new Error('Unexpected Electron path '+name);return process.env.PAGEKIN_SQLITE_TEST_HOME||tmpdir();}};

// Schema migration must not depend on platform UI. These exports permit module loading, but throw on use.
const unavailable = name => new Proxy(function(){throw new Error('Unexpected desktop operation during SQLite qualification: '+name)}, {get(_target,key){if(key==='then')return undefined;throw new Error('Unexpected desktop operation during SQLite qualification: '+name+'.'+String(key))}});
export const nativeImage=unavailable('nativeImage'), BrowserWindow=unavailable('BrowserWindow'), dialog=unavailable('dialog'), ipcMain=unavailable('ipcMain'), shell=unavailable('shell'), safeStorage=unavailable('safeStorage'), Notification=unavailable('Notification'), net=unavailable('net'), session=unavailable('session');
