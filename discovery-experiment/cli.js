'use strict';

require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const readline = require('readline');
const promptLoader = require('./src/prompt_loader');
const discoveryMode = require('./src/discovery_mode');

const DEFAULT_MODEL = process.env.DISCOVERY_MODEL || 'ollama-cloud/gpt-oss:120b';

async function main() {
  const args = process.argv.slice(2);
  const model = readOption(args, '--model') || DEFAULT_MODEL;
  const jsonMode = args.includes('--json');
  const prompt = normalizeDiscoverInput(readPromptArg(args));
  const prompts = await promptLoader.loadAll();

  if (prompt) {
    const result = await discoveryMode.run(prompt, model, prompts);
    if (jsonMode) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      printDiscoveryResult(prompt, model, result);
    }
    return;
  }

  console.log('Discovery Mode CLI');
  console.log(`Model: ${model}`);
  console.log('Type a prompt. Commands: /discover <prompt>, /exit, /model <id>\n');

  let activeModel = model;
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: 'discovery> ',
  });

  rl.prompt();

  rl.on('line', async (line) => {
    const input = line.trim();
    if (!input) {
      rl.prompt();
      return;
    }

    if (input === '/exit' || input === '/quit') {
      rl.close();
      return;
    }

    if (input.startsWith('/model ')) {
      activeModel = input.slice('/model '.length).trim() || activeModel;
      console.log(`Model set to: ${activeModel}\n`);
      rl.prompt();
      return;
    }

    try {
      const discoverInput = normalizeDiscoverInput(input);
      const result = await discoveryMode.run(discoverInput, activeModel, prompts);
      printDiscoveryResult(discoverInput, activeModel, result);
    } catch (err) {
      console.error(`\nDiscovery failed: ${err.message}\n`);
    }

    rl.prompt();
  });
}

function readOption(args, name) {
  const idx = args.indexOf(name);
  if (idx === -1 || idx + 1 >= args.length) return null;
  return args[idx + 1];
}

function readPromptArg(args) {
  const filtered = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--model' || args[i] === '--json') {
      if (args[i] === '--model') i += 1; // skip next value too
      continue;
    }
    filtered.push(args[i]);
  }
  return filtered.join(' ').trim();
}

function normalizeDiscoverInput(input) {
  const trimmed = String(input || '').trim();
  if (trimmed.toLowerCase().startsWith('/discover ')) {
    return trimmed.slice('/discover '.length).trim();
  }
  if (trimmed.toLowerCase() === '/discover') {
    return '';
  }
  return trimmed;
}

function printDiscoveryResult(input, model, result) {
  console.log('\n============================================================');
  console.log('DISCOVERY MODE — EXPLORER PROTOCOL v3');
  console.log('============================================================');
  console.log(`Model: ${model}`);
  console.log(`Input: ${input}`);

  if (result.error) {
    console.log('\nERROR');
    console.log(`- ${result.error.code || 'unknown'}: ${result.error.reason || 'Unknown error'}`);
    return;
  }

  printItch(result.itch);
  printExperiments(result.experiments || [], result.e5);
  printEvaluation(result.evaluation || {}, result.experiments || []);
  printDay1Build(result.day1);

  if (result.violations && result.violations.length > 0) {
    console.log('\nCONSTRAINT CHECK VIOLATIONS');
    console.log('------------------------------------------------------------');
    for (const v of result.violations) {
      console.log(`[!] ${v}`);
    }
  }

  console.log('\n============================================================\n');
}

function printItch(itch) {
  if (!itch) return;

  console.log('\nPHASE 1 — ITCH (The Real Friction)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`STATED TASK:    ${itch.stated_task}`);
  console.log(`REAL FRICTION:  ${itch.real_friction}`);
  printList('WHAT EXISTS', itch.existing_tools);
  console.log(`WHY THEY FAIL:  ${itch.why_they_fail}`);
  console.log(`RISK:           ${itch.speculation_risk}`);
  printList('UNKNOWN UNKNOWNS', itch.unknown_unknowns);
  console.log(`FIRST QUESTION: ${itch.first_question}`);
}

function printExperiments(experiments, e5) {
  console.log('\nPHASE 2 — EXPERIMENTS (Explorer Checks)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  if (!experiments.length) {
    console.log('(none)');
    return;
  }

  for (const e of experiments) {
    console.log(`E${e.id} | ${e.guess}`);
    console.log(`    Why:    ${e.why}`);
    console.log(`    Breaks: ${e.breaks}`);
    console.log(`    Wall:   ${e.reveals}`);
    console.log('');
  }

  if (e5) {
    console.log('ADVERSARIAL (Kill Shot)');
    console.log(`    Shot:      ${e5.kill_shot}`);
    console.log(`    Verdict:   ${e5.verdict}`);
    if (e5.workaround) console.log(`    Adjustment: ${e5.workaround}`);
  }
}

function printEvaluation(evaluation, experiments) {
  console.log('\nPHASE 3 — HONEST EVALUATION');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  const evals = evaluation.evaluations || [];
  for (const ev of evals) {
    const winner = ev.id === evaluation.winner_id ? ' [WINNER]' : '';
    console.log(`E${ev.id}${winner} | score: ${ev.score}/100`);
    if (ev.friction_match) console.log(`    Friction Match: ${ev.friction_match}`);
    if (ev.mismatch) console.log(`    Mismatch: ${ev.mismatch}`);
  }
  console.log(`\nWINNER: E${evaluation.winner_id} — ${evaluation.reason}`);
  console.log(`ADJUSTED SCORE: ${evaluation.adjusted_score}`);
}

function printDay1Build(day1) {
  if (!day1) return;
  console.log('\nPHASE 4 — DAY 1 BUILD');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`TITLE: ${day1.day_1_build.title}`);
  console.log('------------------------------------------------------------');
  console.log(day1.day_1_build.content);
  console.log('------------------------------------------------------------');
  console.log(`EXPLANATION: ${day1.day_1_build.explanation}`);
  console.log(`DAY 2 PLAN:  ${day1.day_2_plan}`);
  printList('DON\'T BUILD YET', day1.dont_build_yet);
  console.log(`\nConfidence: ${day1.confidence}%`);
  console.log(`Reasoning chain: ${day1.reasoning_chain}`);
}


function printList(label, values) {
  if (!Array.isArray(values) || values.length === 0) return;
  console.log(`${label}:`);
  for (const value of values) {
    console.log(`- ${value}`);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
