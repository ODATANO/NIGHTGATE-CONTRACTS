/**
 * Every lineage package resolves as an installed package, its contract.json
 * matches the files on disk, and the generation digests are pinned: a
 * recompile that changes one is a new generation and shows up here first.
 */
import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolveContractPackage, contractPackageDigestProblem, verifierCircuits, checkKeyManifest, readContractPackage } from '@odatano/contract-kit/node';
import { LINEAGES, packageDir, REPO_ROOT } from '../scripts/lineages.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

/** Generation digests of the shipped artifacts. */
const PINNED: Record<string, string> = {
    'counter': '32ef365d5c2a343363793b3204e0c7a5944d7f93148900d389b882bb916fa108',
    'shielded-token': '69bdf51b25684f714d720fa845402dc41ce32c796d9b6d1314766bc8ed5f765b',
    'token-factory': 'e67b7fbbdd53bd5b323965365479d7faeb5472cf21bab952e72173dd1b92eab1',
    'holder-registry': '1e585b10ff2449142e756e112218597d55bda390497e33c6c4d4d919639eb857',
    'attestation-vault': '182a0264eab1a5167ed5e31d8266aaee4c129e925dcd0818037341a86d1ec216',
    'attestation-vault-32': 'ab59e0d7f9d71a3c8586bc3c9c0011a7362de73409391e1d13aac460887d6cd0',
    'm402-vault': '2770fec85446e48268652478b3b94b6dd70b823126e5cb3d163cc28ed248141d'
};

describe('lineage packages', () => {
    test('scripts/lineages.mjs names the packages under packages/', () => {
        expect(path.resolve(REPO_ROOT)).toBe(path.resolve(repoRoot));
        const dirs = fs.readdirSync(path.join(repoRoot, 'packages')).filter(d => d !== 'contract-kit').sort();
        expect(dirs).toEqual(LINEAGES.map(l => l.name).sort());
    });

    for (const l of LINEAGES) {
        describe(l.name, () => {
            test('resolves by package name with a consistent contract.json', () => {
                const pkgName = JSON.parse(fs.readFileSync(path.join(packageDir(l.name), 'package.json'), 'utf8')).name;
                expect(pkgName).toBe(`@odatano/contract-${l.name}`);
                const resolved = resolveContractPackage(pkgName, repoRoot);
                expect(resolved.root).toBe(path.resolve(packageDir(l.name)));
                expect(resolved.manifest).toMatchObject({ name: l.name, role: l.role, privateStateId: l.privateStateId, zkAssetLayout: 'flat' });
                expect(resolved.manifest.slotWidth).toBe(l.slotWidth);
                expect(fs.existsSync(resolved.artifactPath)).toBe(true);
                expect(resolved.manifest.circuits).toEqual(verifierCircuits(resolved.zkConfigPath));
                expect(resolved.manifest.zkAssetUrl).toBe(`https://github.com/ODATANO/NIGHTGATE-CONTRACTS/releases/download/${l.name}-v${resolved.version}`);
                expect(resolved.manifest.compactRuntime).toBe('0.22.0');
                expect(contractPackageDigestProblem(resolved)).toBeNull();
                const compilerManifest = fs.readFileSync(path.join(resolved.zkConfigPath, 'compiler', 'contract-manifest.json'));
                expect(resolved.manifest.manifestHash).toBe(crypto.createHash('sha256').update(compilerManifest).digest('hex'));
                expect(checkKeyManifest(resolved.zkConfigPath)).toEqual([]);
            });

            test('the generation digest is the pinned one', () => {
                const resolved = readContractPackage(packageDir(l.name));
                if (PINNED[l.name]) expect(resolved.manifest.digest).toBe(PINNED[l.name]);
                else expect(resolved.manifest.digest).toMatch(/^[0-9a-f]{64}$/);
            });

            test('the compiled module imports and exposes the contract class', async () => {
                const mod: any = await import(`@odatano/contract-${l.name}`);
                expect(typeof mod.Contract).toBe('function');
                expect(typeof mod.ledger).toBe('function');
            });
        });
    }
});
