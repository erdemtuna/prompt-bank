import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { composeModelLabel, composePrompt, type OptionValues, type VariableValues } from '../src/data/composer';
import { parseModelPresets, parsePromptFile, validatePromptCollection, type ParsedPrompt, type Prompt, type PromptIdentity, type ValidationIssue } from '../src/data/schemas';
import { effectiveCompositionStates, effectiveMatrixCardinality } from './lib/compositionMatrix';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const defaultMatrixLimit = 4096;
const maxMatrixLimit = 65536;

class UsageError extends Error {}

try {
  process.exitCode = main();
} catch (error) {
  if (!(error instanceof Error) || !(
    error instanceof UsageError
    || 'syscall' in error
    || ('code' in error && typeof error.code === 'string' && error.code.startsWith('ERR_PARSE_ARGS_'))
  )) throw error;
  console.error(error.message);
  process.exitCode = 1;
}

function main(): number {
  const { values: args } = parseArgs({
    options: {
      'prompt-root': { type: 'string' },
      presets: { type: 'string' },
      'matrix-limit': { type: 'string' },
      help: { type: 'boolean', short: 'h' }
    }
  });
  if (args.help) {
    console.log('Usage: npm run validate -- [--prompt-root <dir>] [--presets <yaml>] [--matrix-limit <states>]');
    return 0;
  }

  const callerRoot = process.env.INIT_CWD || process.cwd();
  const requestedPromptRoot = args['prompt-root'];
  if (requestedPromptRoot === '' || args.presets === '') {
    throw new UsageError('--prompt-root and --presets require non-empty paths.');
  }
  const promptRoot = requestedPromptRoot === undefined ? join(repoRoot, 'prompts') : resolve(callerRoot, requestedPromptRoot);
  const limit = args['matrix-limit'] === undefined ? defaultMatrixLimit : Number(args['matrix-limit']);
  if (args['matrix-limit'] !== undefined && (
    requestedPromptRoot === undefined || !/^[0-9]+$/.test(args['matrix-limit']) || limit < 1 || limit > maxMatrixLimit
  )) {
    throw new UsageError(`--matrix-limit requires --prompt-root and a whole number from 1 to ${maxMatrixLimit}.`);
  }

  const modelPresetPath = join(repoRoot, 'model-presets.yaml');
  const presetResult = parseModelPresets('model-presets.yaml', readFileSync(modelPresetPath, 'utf8'));
  const issues = [...presetResult.issues];
  if (issues.length === 0 && presetResult.presets.length === 0) {
    issues.push({ scope: 'preset', path: 'model-presets.yaml', message: 'At least one model preset is required.' });
  }

  const prompts: ParsedPrompt[] = [];
  const promptIdentities: PromptIdentity[] = [];
  const promptFiles = markdownFiles(promptRoot);
  for (const filePath of promptFiles) {
    const displayPath = relative(callerRoot, filePath);
    const result = parsePromptFile(displayPath, readFileSync(filePath, 'utf8'));
    issues.push(...result.issues);
    if (result.promptIdentity) promptIdentities.push(result.promptIdentity);
    if (result.prompt) prompts.push(result.prompt);
  }

  issues.push(...validatePromptCollection(prompts, presetResult.presets, { promptFileCount: promptFiles.length, promptIdentities }));
  let effectiveCombinationCount = 0;
  if (issues.length === 0) {
    const matrixResult = validateCompositionMatrix(prompts, presetResult.presets, limit);
    issues.push(...matrixResult.issues);
    effectiveCombinationCount = matrixResult.combinationCount;
  }

  if (args.presets !== undefined) {
    const mirror = parseModelPresets(args.presets, readFileSync(resolve(callerRoot, args.presets), 'utf8'));
    issues.push(...mirror.issues);
    if (presetResult.issues.length === 0 && mirror.issues.length === 0 && !isDeepStrictEqual(presetResult.presets, mirror.presets)) {
      issues.push({ scope: 'preset', path: args.presets, message: 'Preset drift: differs from Prompt Bank model-presets.yaml.' });
    }
  }

  if (issues.length > 0) {
    for (const issue of issues) {
      console.error(`${issue.path ? `${issue.path}: ` : ''}${issue.message}`);
    }
    return 1;
  }

  const { version } = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')) as { version: string };
  console.log(
    `Validated ${prompts.length} prompt file(s) and ${presetResult.presets.length} model preset(s)`
    + ` across ${effectiveCombinationCount} effective control combination(s) with Prompt Bank ${version}.`
  );
  return 0;
}

function markdownFiles(root: string): string[] {
  if (!lstatSync(root).isDirectory()) throw new UsageError(`${root}: expected a directory, not a file or symbolic link.`);
  const files: string[] = [];
  function visit(dir: string): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isSymbolicLink()) throw new UsageError(`${path}: symbolic links are not allowed in prompt trees.`);
      if (entry.isDirectory()) visit(path);
      else if (entry.isFile() && entry.name.endsWith('.md')) files.push(path);
    }
  }
  visit(root);
  return files.sort();
}

function validateCompositionMatrix(
  prompts: ParsedPrompt[],
  presets: ReturnType<typeof parseModelPresets>['presets'],
  limit: number
): { issues: ValidationIssue[]; combinationCount: number } {
  const matrixIssues: ValidationIssue[] = [];
  const preset = presets[0];
  const modelLabel = composeModelLabel(preset, preset?.defaultContextId ?? '', preset?.defaultReasoningId ?? '');
  let combinationCount = 0;

  for (const parsedPrompt of prompts) {
    const prompt: Prompt = {
      ...parsedPrompt,
      source: 'folder',
      sourceLabel: 'Folder',
      key: `matrix:${parsedPrompt.path}`
    };
    const cardinality = effectiveMatrixCardinality(prompt, limit);
    if (cardinality.exceededLimit) {
      matrixIssues.push({
        scope: 'prompt',
        path: prompt.path,
        message: `Effective composition matrix exceeds the ${limit} safety limit.`
      });
      continue;
    }
    combinationCount += cardinality.count;

    for (const { values, optionValues } of effectiveCompositionStates(prompt, cardinality.count)) {
      const result = composePrompt(
        prompt,
        values,
        { model: modelLabel, rubberDuckModel: modelLabel },
        { optionValues }
      );
      if (!result.canCopy) {
        matrixIssues.push({
          scope: 'prompt',
          path: prompt.path,
          message: `Composition failed for ${stateLabel(values, optionValues)}: ${result.disabledReasons.join(' ')}`
        });
        continue;
      }
      if (/\{\{\s*[#/](?:option|allOptionsDisabled|when|model)\b/.test(result.text)) {
        matrixIssues.push({
          scope: 'prompt',
          path: prompt.path,
          message: `Composition left an unresolved control tag for ${stateLabel(values, optionValues)}.`
        });
      }
      for (const [id, enabled] of Object.entries(result.effectiveOptionValues)) {
        const applicability = result.applicability.options[id];
        if (enabled && (!applicability?.visible || !applicability.enabled)) {
          matrixIssues.push({
            scope: 'prompt',
            path: prompt.path,
            message: `Unavailable option "${id}" remained enabled for ${stateLabel(values, optionValues)}.`
          });
        }
      }
    }
  }

  return { issues: matrixIssues, combinationCount };
}

function stateLabel(values: VariableValues, optionValues: OptionValues): string {
  const typedValues = Object.entries(values)
    .filter(([, value]) => !value.startsWith('test-'))
    .map(([name, value]) => `${name}=${value}`);
  const options = Object.entries(optionValues).map(([name, enabled]) => `${name}=${enabled}`);
  return [...typedValues, ...options].join(', ') || 'the default state';
}
