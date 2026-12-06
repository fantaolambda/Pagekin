// Original project lifecycle routes, explicitly exposed only with native file grants.
import { registerProjectController } from '../../electron/controllers/project-controller'
import { closeProjectDatabase,getCurrentProjectPath } from '../../electron/database'
import { closeConnection } from '../../electron/vector-store'
import type { HostExtension } from './controller-host'
export const projectChannels=[
 'dialog:select-folder','project:create','project:open','project:get-runtime-context','project:recent-list',
 'project:peek-overview','project:overview-current','project:recent-remove','project:save','project:update-config','project:smoke-open-request'
] as const
export const projectExtension:HostExtension={
 channels:projectChannels,
 register(){registerProjectController()},
 close(){const current=getCurrentProjectPath();if(current)closeConnection(current);closeProjectDatabase()}
}
// Deletion, raw legacy import and archive operations need dedicated mobile grants and tests.
