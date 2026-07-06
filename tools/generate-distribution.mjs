// Helios(배유니 런처) 규격 distribution.json 생성기
//
// 하는 일:
//  1. NeoForge 설치기를 내려받아 --install-client 로 실행 (Java 21 필요)
//  2. 생성된 version.json + 설치기 산출물(client/universal/srg/extra jar)을 repo/ 아래로 복사
//  3. files/mods, files/shaderpacks 의 파일을 File 모듈로 추가
//  4. Helios 규격 distribution.json 을 저장소 루트에 출력
//
// 실행: node tools/generate-distribution.mjs
// 이후 저장소를 push 하면 GitHub Pages 로 배포됨.

import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// ===== 설정 =====
const NEOFORGE_VERSION = '21.1.228'
const MINECRAFT_VERSION = '1.21.1'
const PAGES_BASE = 'https://inin7674.github.io/baeyuni-distribution'
const NEOFORGE_MAVEN = 'https://maven.neoforged.net/releases'
const SERVER = {
    id: 'baeyuni',
    name: '유니버스 서버',
    description: '유니버스 서버 공식 모드팩',
    icon: '',
    version: '1.0.0',
    address: 'universe.mcv.kr:25565',
    autoconnect: true,
}
const JAVA_OPTIONS = {
    supported: '>=21',
    suggestedMajor: 21,
    ram: { recommended: 4096, minimum: 2048 },
}
// ================

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const workDir = path.join(os.tmpdir(), `neoforge-install-${NEOFORGE_VERSION}`)
const installerJar = path.join(workDir, `neoforge-${NEOFORGE_VERSION}-installer.jar`)
const versionId = `neoforge-${NEOFORGE_VERSION}`

const md5 = f => createHash('md5').update(fs.readFileSync(f)).digest('hex')
const sizeOf = f => fs.statSync(f).size

async function download(url, dest) {
    if (fs.existsSync(dest)) return
    console.log('download:', url)
    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()))
}

function runInstaller() {
    const marker = path.join(workDir, 'versions', versionId, `${versionId}.json`)
    if (fs.existsSync(marker)) {
        console.log('installer output already present, skipping install')
        return
    }
    // 설치기는 launcher_profiles.json 이 있어야 클라이언트 설치를 허용한다.
    fs.mkdirSync(workDir, { recursive: true })
    fs.writeFileSync(path.join(workDir, 'launcher_profiles.json'), JSON.stringify({ profiles: {} }))
    console.log('running NeoForge installer (takes a few minutes: downloads vanilla client + libraries)...')
    execFileSync('java', ['-jar', installerJar, '--install-client', workDir], { stdio: 'inherit' })
}

// version.json 의 라이브러리 하나를 Helios Library 서브모듈로 변환.
// 업스트림 URL 이 있으면 그대로 쓰고, 설치기 생성물(url == '')은 repo/lib 으로 복사해 자체 호스팅.
function toLibraryModule(lib) {
    const art = lib.downloads?.artifact
    if (!art) return null
    const localFile = path.join(workDir, 'libraries', art.path)
    if (!fs.existsSync(localFile)) throw new Error(`library file missing locally: ${art.path}`)
    let url = art.url
    if (!url) {
        const hosted = path.join(repoRoot, 'repo', 'lib', art.path)
        fs.mkdirSync(path.dirname(hosted), { recursive: true })
        fs.copyFileSync(localFile, hosted)
        url = `${PAGES_BASE}/repo/lib/${art.path.split(path.sep).join('/')}`
    }
    return {
        id: lib.name,
        name: lib.name.split(':').slice(1).join(' '),
        type: 'Library',
        artifact: {
            size: sizeOf(localFile),
            MD5: md5(localFile),
            url,
        },
    }
}

// 설치기가 생성한(업스트림에 없는) 아티팩트: neoforge universal/client, minecraft srg/extra.
// version.json 의 --fml.neoFormVersion 게임 인자에서 neoform 버전을 얻어 경로를 만든다.
function generatedArtifacts(manifest) {
    const game = manifest.arguments.game
    const neoForm = game[game.indexOf('--fml.neoFormVersion') + 1]
    const mcNeoForm = `${MINECRAFT_VERSION}-${neoForm}`
    const entries = [
        [`net.neoforged:neoforge:${NEOFORGE_VERSION}:universal`, `net/neoforged/neoforge/${NEOFORGE_VERSION}/neoforge-${NEOFORGE_VERSION}-universal.jar`],
        [`net.neoforged:neoforge:${NEOFORGE_VERSION}:client`, `net/neoforged/neoforge/${NEOFORGE_VERSION}/neoforge-${NEOFORGE_VERSION}-client.jar`],
        [`net.minecraft:client:${mcNeoForm}:extra`, `net/minecraft/client/${mcNeoForm}/client-${mcNeoForm}-extra.jar`],
        [`net.minecraft:client:${mcNeoForm}:srg`, `net/minecraft/client/${mcNeoForm}/client-${mcNeoForm}-srg.jar`],
    ]
    return entries.map(([id, rel]) => {
        const localFile = path.join(workDir, 'libraries', ...rel.split('/'))
        if (!fs.existsSync(localFile)) throw new Error(`generated artifact missing: ${rel}`)
        const hosted = path.join(repoRoot, 'repo', 'lib', ...rel.split('/'))
        fs.mkdirSync(path.dirname(hosted), { recursive: true })
        fs.copyFileSync(localFile, hosted)
        return {
            id,
            name: id,
            type: 'Library',
            classpath: false,
            artifact: {
                size: sizeOf(localFile),
                MD5: md5(localFile),
                url: `${PAGES_BASE}/repo/lib/${rel}`,
            },
        }
    })
}

function fileModule(relDir, fileName, targetDir) {
    const f = path.join(repoRoot, 'files', relDir, fileName)
    return {
        id: fileName.replace(/\.[^.]+$/, '').toLowerCase(),
        name: fileName,
        type: 'File',
        artifact: {
            size: sizeOf(f),
            MD5: md5(f),
            path: `${targetDir}/${fileName}`,
            url: `${PAGES_BASE}/files/${relDir}/${fileName}`,
        },
    }
}

async function main() {
    await download(`${NEOFORGE_MAVEN}/net/neoforged/neoforge/${NEOFORGE_VERSION}/neoforge-${NEOFORGE_VERSION}-installer.jar`, installerJar)
    runInstaller()

    // --- version manifest ---
    const manifestSrc = path.join(workDir, 'versions', versionId, `${versionId}.json`)
    const manifestDest = path.join(repoRoot, 'repo', 'versions', versionId, `${versionId}.json`)
    fs.mkdirSync(path.dirname(manifestDest), { recursive: true })
    fs.copyFileSync(manifestSrc, manifestDest)
    const manifest = JSON.parse(fs.readFileSync(manifestSrc, 'utf8'))

    // --- NeoForge (ForgeHosted) + 라이브러리 서브모듈 ---
    const universalLocal = path.join(workDir, 'libraries', 'net', 'neoforged', 'neoforge', NEOFORGE_VERSION, `neoforge-${NEOFORGE_VERSION}-universal.jar`)
    const subModules = [
        {
            id: versionId,
            name: 'NeoForge Version Manifest',
            type: 'VersionManifest',
            artifact: {
                size: sizeOf(manifestDest),
                MD5: md5(manifestDest),
                url: `${PAGES_BASE}/repo/versions/${versionId}/${versionId}.json`,
            },
        },
        ...manifest.libraries.map(toLibraryModule).filter(Boolean),
        // 설치기 생성물 4종. version.json 라이브러리 목록에는 없지만 FML이
        // 런타임에 libraryDirectory 에서 직접 찾으므로 반드시 배포해야 한다.
        // classpath:false → libraries/ 폴더에 놓기만 하고 -cp 에는 넣지 않음.
        ...generatedArtifacts(manifest),
    ]
    const forgeHosted = {
        id: `net.neoforged:neoforge:${NEOFORGE_VERSION}`,
        name: `NeoForge ${NEOFORGE_VERSION}`,
        type: 'ForgeHosted',
        artifact: {
            size: sizeOf(universalLocal),
            MD5: md5(universalLocal),
            url: `${NEOFORGE_MAVEN}/net/neoforged/neoforge/${NEOFORGE_VERSION}/neoforge-${NEOFORGE_VERSION}-universal.jar`,
        },
        subModules,
    }

    // --- 모드 / 셰이더팩 (File 모듈: 인스턴스 폴더로 직접 배포) ---
    const modsDir = path.join(repoRoot, 'files', 'mods', 'required')
    const mods = fs.readdirSync(modsDir)
        .filter(f => f.endsWith('.jar'))
        .map(f => fileModule('mods/required', f, 'mods'))
    const shaderDir = path.join(repoRoot, 'files', 'shaderpacks')
    const shaders = fs.existsSync(shaderDir)
        ? fs.readdirSync(shaderDir).map(f => fileModule('shaderpacks', f, 'shaderpacks'))
        : []

    const distribution = {
        version: '1.0.0',
        discord: undefined,
        servers: [
            {
                ...SERVER,
                minecraftVersion: MINECRAFT_VERSION,
                mainServer: true,
                javaOptions: JAVA_OPTIONS,
                modules: [forgeHosted, ...mods, ...shaders],
            },
        ],
    }

    const out = path.join(repoRoot, 'distribution.json')
    fs.writeFileSync(out, JSON.stringify(distribution, (k, v) => v === undefined ? undefined : v, 2) + '\n')
    console.log(`\nwrote ${out}`)
    console.log(`modules: 1 NeoForge (+${subModules.length} submodules), ${mods.length} mods, ${shaders.length} shaderpacks`)
    console.log('self-hosted artifacts copied under repo/ — commit & push the repository to publish.')
}

main().catch(err => { console.error(err); process.exit(1) })
