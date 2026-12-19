import type labels from './labels.json'

export { default as zhCNMessages } from './labels.json?messages=zh-CN'

export type MessageKey = keyof typeof labels
export type LocaleMessages = Record<MessageKey, string>
