declare module '*.json?locale=en-US' {
  const entries: import('./phrase').PhraseCatalog
  export default entries
}

declare module '*.json?locale=zh-TW' {
  const entries: import('./phrase').PhraseCatalog
  export default entries
}

declare module '*.json?messages=zh-CN' {
  const labels: import('./messages/zh-CN').LocaleMessages
  export default labels
}

declare module '*.json?messages=en-US' {
  const labels: import('./messages/zh-CN').LocaleMessages
  export default labels
}

declare module '*.json?messages=zh-TW' {
  const labels: import('./messages/zh-CN').LocaleMessages
  export default labels
}
