import { deflateRawSync } from 'node:zlib'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const [, , sourceArgument, outputArgument] = process.argv
if (!sourceArgument || !outputArgument) {
  console.error('Usage: npm run pack:golast -- <project.json> <output.gle>')
  process.exitCode = 1
} else {
  const sourcePath = resolve(sourceArgument)
  const outputPath = resolve(outputArgument)
  const project = JSON.parse(await readFile(sourcePath, 'utf8'))
  const packed = `GOPL1.${deflateRawSync(Buffer.from(JSON.stringify(project))).toString('base64url')}\n`
  await writeFile(outputPath, packed, 'utf8')
  console.log(`Packed ${project.name} -> ${outputPath} (${Buffer.byteLength(packed)} bytes)`)
}
