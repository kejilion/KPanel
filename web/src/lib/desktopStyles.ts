import href from '@/styles/desktopShell.css?url'

let styles: Promise<void> | undefined

// The chunk preloader remembers even failed CSS URLs. A new link lets the
// desktop's retry load the sheet again without reloading open work.
export function loadDesktopStyles(): Promise<void> {
  return styles ??= new Promise((resolve, reject) => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = href
    link.onload = () => resolve()
    link.onerror = () => {
      link.remove()
      styles = undefined
      reject(new Error('Desktop styles failed to load'))
    }
    document.head.append(link)
  })
}
