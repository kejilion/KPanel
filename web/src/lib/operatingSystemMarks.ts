import almaSvg from 'simple-icons/icons/almalinux.svg?raw'
import alpineSvg from 'simple-icons/icons/alpinelinux.svg?raw'
import archSvg from 'simple-icons/icons/archlinux.svg?raw'
import centosSvg from 'simple-icons/icons/centos.svg?raw'
import debianSvg from 'simple-icons/icons/debian.svg?raw'
import fedoraSvg from 'simple-icons/icons/fedora.svg?raw'
import linuxSvg from 'simple-icons/icons/linux.svg?raw'
import manjaroSvg from 'simple-icons/icons/manjaro.svg?raw'
import opensuseSvg from 'simple-icons/icons/opensuse.svg?raw'
import redhatSvg from 'simple-icons/icons/redhat.svg?raw'
import rockySvg from 'simple-icons/icons/rockylinux.svg?raw'
import suseSvg from 'simple-icons/icons/suse.svg?raw'
import ubuntuSvg from 'simple-icons/icons/ubuntu.svg?raw'
import oracleIcon from '@/assets/os/oracle.png'

interface OperatingSystemMark {
  accent: string
  svg: string
  image?: string
  foreground?: string
}

// Only bundled marks supply SVG markup. Prepare them once, even for long host lists.
function vector(source: string, accent: string): OperatingSystemMark {
  const svg = source
    .replace(/\srole="img"/, '')
    .replace(/\sxmlns="[^"]+"/, '')
    .replace(/<title>.*?<\/title>/, '')
  return { svg, accent }
}

const linuxMark = { ...vector(linuxSvg, '#FCC624'), foreground: '#141816' }
const distributions: Record<string, OperatingSystemMark> = {
  ubuntu: vector(ubuntuSvg, '#E95420'),
  debian: vector(debianSvg, '#A81D33'),
  centos: vector(centosSvg, '#262577'),
  rocky: vector(rockySvg, '#10B981'),
  alma: vector(almaSvg, '#000000'),
  fedora: vector(fedoraSvg, '#51A2DA'),
  alpine: vector(alpineSvg, '#0D597F'),
  rhel: vector(redhatSvg, '#EE0000'),
  manjaro: vector(manjaroSvg, '#35BFA4'),
  arch: vector(archSvg, '#1793D1'),
  opensuse: vector(opensuseSvg, '#73BA25'),
  suse: vector(suseSvg, '#0C322C'),
  linux: linuxMark,
}

export const oracleMark = { image: oracleIcon, accent: '#C74634', svg: '' }
const windowsMark = vector('<svg viewBox="0 0 24 24"><path d="M2 2h9v9H2zM13 2h9v9h-9zM2 13h9v9H2zM13 13h9v9h-9z"/></svg>', '#0078D4')

export function distributionMark(key: string): OperatingSystemMark {
  return Object.hasOwn(distributions, key) ? distributions[key]! : linuxMark
}

export function operatingSystemMark(key: string): OperatingSystemMark {
  if (key === 'windows') return windowsMark
  if (key === 'oracle') return oracleMark
  return distributionMark(key)
}
