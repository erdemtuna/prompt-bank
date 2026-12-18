import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const canonicalPresets = readFileSync(join(repoRoot, 'model-presets.yaml'), 'utf8');
const validPrompt = `---
id: external-prompt
title: External prompt
description: An example prompt for validation.
category: writing
options:
  - id: examples
    label: Examples
---
Write a greeting.
{{#option examples}}
Include an example.
{{/option}}
{{#allOptionsDisabled}}
Keep it short.
{{/allOptionsDisabled}}
`;

describe('external prompt validation CLI', () => {
  let caller: string;

  beforeEach(() => {
    caller = mkdtempSync(join(tmpdir(), 'prompt-bank-validator-'));
    mkdirSync(join(caller, 'prompt tree', 'nested'), { recursive: true });
    writeFileSync(join(caller, 'prompt tree', 'nested', 'greeting.md'), validPrompt);
  });

  afterEach(() => {
    rmSync(caller, { recursive: true, force: true });
  });

  function validate(...args: string[]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', join(repoRoot, 'scripts', 'validate.ts'), ...args], {
      cwd: repoRoot,
      env: { ...process.env, INIT_CWD: caller },
      encoding: 'utf8',
      timeout: 10000
    });
    if (result.error) throw result.error;
    return result;
  }

  it('validates nested prompts and accepts an equivalent YAML mirror', () => {
    writeFileSync(join(caller, 'mirror.yaml'), `# Local comment\n${stringify(parse(canonicalPresets))}`);
    const result = validate('--prompt-root', 'prompt tree', '--presets', 'mirror.yaml', '--matrix-limit', '2');

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Validated 1 prompt file(s)');
    expect(result.stdout).toContain('across 2 effective control combination(s)');
  });

  it('reports a broken template and preset drift with their paths', () => {
    writeFileSync(join(caller, 'prompt tree', 'nested', 'greeting.md'), `${validPrompt}\n{{undeclared}}\n`);
    writeFileSync(join(caller, 'mirror.yaml'), 'presets:\n  - id: different\n    label: Different\n');
    const result = validate('--prompt-root', 'prompt tree', '--presets', 'mirror.yaml');

    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/greeting\.md: .*undeclared/i);
    expect(result.stderr).toContain('mirror.yaml: Preset drift');
    expect(result.stdout).not.toContain('Validated');
  });

  it('fails rather than truncating an effective matrix above the requested limit', () => {
    const result = validate('--prompt-root', 'prompt tree', '--matrix-limit', '1');

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Effective composition matrix exceeds the 1 safety limit.');
  });

  it('fails for preset drift even when every prompt is valid', () => {
    writeFileSync(join(caller, 'mirror.yaml'), 'presets:\n  - id: different\n    label: Different\n');
    const result = validate('--prompt-root', 'prompt tree', '--presets', 'mirror.yaml');

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('mirror.yaml: Preset drift: differs from Prompt Bank model-presets.yaml.');
  });
});
