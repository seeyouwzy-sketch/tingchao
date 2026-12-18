// Refresh the buildless website from the same reader shipped in the Mac app.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const read = file => readFileSync(new URL('../Web/' + file, import.meta.url), 'utf8')
const output = process.argv[2] ? resolve(process.argv[2]) :
  fileURLToPath(new URL('../../tide-site/dist/scene/', import.meta.url))
const dest = file => join(output, file)
const flow = read('flow.js')
const css = read('app.css')
function excerpt(source, start, stop) {
  const a = source.indexOf(start), b = source.indexOf(stop, a)
  if (a < 0 || b <= a) throw Error('Missing reader source at ' + start)
  return source.slice(a, b).trimEnd()
}
const words = excerpt(flow, 'const words =', 'function wordBoundaries') + '\n' +
              excerpt(flow, 'function setLineText', '// Keep each thought')
// The website keeps its centered seascape. Import the reader mechanics and
// typography without the desktop reading column's width and left offset.
const rail = excerpt(css, '#rail {', '.verse.fresh span')
  .replace(/\s*(?:width|margin-left):[^;]+;/g, '')
const header = '/* From Tide/Web via Tide/Tools/sync-reader.mjs */\n'
if (process.argv[2]) mkdirSync(output, {recursive: true})
writeFileSync(dest('reader.js'), header + "'use strict'\n" + words + '\n\n' + read('reader.js'))
writeFileSync(dest('reader.css'), header + rail + '\n')
