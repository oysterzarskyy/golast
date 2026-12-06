import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import projectBundle from '../../golast-deps/goplauncher/project-bundle.cjs'

const [, , sourceArgument, outputArgument] = process.argv
if (!sourceArgument || !outputArgument) {
  console.error('Usage: npm run pack:golast -- <project.json> <output.gle>')
  process.exitCode = 1
} else {
  const sourcePath = resolve(sourceArgument)
  const outputPath = resolve(outputArgument)
  const project = JSON.parse(await readFile(sourcePath, 'utf8'))
  const packed = projectBundle.encodeProjectBundle(project, dirname(outputPath))
  await writeFile(outputPath, packed, 'utf8')
  console.log(`Packed ${project.name} -> ${outputPath} (${Buffer.byteLength(packed)} bytes)`)
}
