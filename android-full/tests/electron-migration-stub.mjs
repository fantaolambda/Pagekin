// Only for migration qualification on CI; not the mobile Electron implementation.
import { tmpdir } from 'node:os';
export const app={getPath(name){if(name!=='userData')throw new Error('Unexpected Electron path '+name);return process.env.PAGEKIN_SQLITE_TEST_HOME||tmpdir();}};
