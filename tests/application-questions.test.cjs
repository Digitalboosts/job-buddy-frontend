const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');

function load() {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../src/lib/applicationQuestions.ts'),
    'utf8'
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const module = { exports: {} };
  vm.runInNewContext(outputText, { module, exports: module.exports, require });
  return module.exports;
}

const { REQUIRED_APPLICATION_QUESTIONS, missingRequiredQuestions, parseAnswer } = load();
// Values made inside the vm context have another realm's prototype, so copy them out first.
const normalize = (value) => JSON.parse(JSON.stringify(value));
const questions = normalize(REQUIRED_APPLICATION_QUESTIONS.map((item) => item.question));

test('the required questions are the ones the backend expects', () => {
  assert.deepEqual(questions, [
    'Notice period?',
    'Willing to relocate?',
    'Expected salary?',
    'Current salary?',
    'Total work experience?',
    'Available for immediate joining?',
  ]);
});

test('every question is missing until answered; false and 0 count as answers', () => {
  assert.equal(missingRequiredQuestions(undefined).length, 6);
  const answers = {
    'Notice period?': '30 days',
    'Willing to relocate?': true,
    'Expected salary?': '12 LPA',
    'Current salary?': '8 LPA',
    'Total work experience?': 0,
    'Available for immediate joining?': false,
  };
  assert.equal(missingRequiredQuestions(answers).length, 0);
  const missing = missingRequiredQuestions({
    ...answers,
    'Notice period?': '  ',
    'Current salary?': null,
  });
  assert.deepEqual(normalize(missing.map((item) => item.question)), [
    'Notice period?',
    'Current salary?',
  ]);
});

test('a salary given as a plain number is saved in LPA', () => {
  const { answerWithUnit, answerWithoutUnit } = load();
  const units = Object.fromEntries(
    REQUIRED_APPLICATION_QUESTIONS.map((item) => [item.question, item.unit])
  );
  assert.equal(units['Expected salary?'], 'LPA');
  assert.equal(units['Current salary?'], 'LPA');
  assert.equal(answerWithUnit(' 5 ', 'LPA'), '5 LPA');
  assert.equal(answerWithUnit('4.5', 'LPA'), '4.5 LPA');
  // Anything with its own unit or words is saved as typed.
  assert.equal(answerWithUnit('12 LPA', 'LPA'), '12 LPA');
  assert.equal(answerWithUnit('5 Lakh', 'LPA'), '5 Lakh');
  assert.equal(answerWithUnit('5', undefined), 5);
  // Saved "5 LPA" is edited as "5"; other answers are left alone.
  assert.equal(answerWithoutUnit('5 LPA', 'LPA'), '5');
  assert.equal(answerWithoutUnit('5 lpa', 'LPA'), '5');
  assert.equal(answerWithoutUnit('5 Lakh', 'LPA'), '5 Lakh');
});

test('a notice period given as a plain number is saved in days', () => {
  const { answerWithUnit, answerWithoutUnit } = load();
  const notice = REQUIRED_APPLICATION_QUESTIONS.find((item) => item.question === 'Notice period?');
  assert.equal(notice.unit, 'days');
  assert.equal(answerWithUnit('30', notice.unit), '30 days');
  assert.equal(answerWithUnit('Immediate', notice.unit), 'Immediate');
  assert.equal(answerWithoutUnit('30 days', notice.unit), '30');
  // A number saved before the unit existed is shown as is and saved with "days" next time.
  assert.equal(answerWithoutUnit('30', notice.unit), '30');
});

test('answers keep their type', () => {
  assert.equal(parseAnswer(' 3 '), 3);
  assert.equal(parseAnswer('TRUE'), true);
  assert.equal(parseAnswer('30 days'), '30 days');
});
