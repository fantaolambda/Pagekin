import { getBuiltinPromptTemplate, composePromptSystemRole } from '../src/services/builtin-prompt-templates'
import { renderPrompt } from '../src/shared/render-prompt'
export function makePrompt(key: string, values: Record<string, string>) {
  const template = getBuiltinPromptTemplate(key, 'zh-CN')
  if (!template) throw new Error('Unknown original Pagekin prompt: ' + key)
  const filled = Object.fromEntries(Object.keys(template.variables).map(k => [k, values[k] ?? '']))
  return [{role:'system', content:composePromptSystemRole(template, 'zh-CN')}, {role:'user', content:renderPrompt(template, filled, 'zh-CN')}]
}
