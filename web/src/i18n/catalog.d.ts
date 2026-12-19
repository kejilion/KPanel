declare module '*.json?locale=en-US' {
  const entries: import('./phrase').PhraseCatalog
  export default entries
}

declare module '*.json?locale=zh-TW' {
  const entries: import('./phrase').PhraseCatalog
  export default entries
}
