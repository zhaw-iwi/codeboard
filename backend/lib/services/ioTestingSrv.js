/**
 * Input/output tests of the student code.
 * todo rename to testingSrv.js
 * @author Janick Michot
 */
const mantraSrv = require('./mantraSrv.js');
const compilationSrv = require('./compilationSrv.js');
const languageSrv = require('./languageSrv.js');

// regex matching of longer outputs can exceed the call stack
const maxRegexOutputLength = 2000;
const lineBreaks = /\r\n|\n|\r/g;

const removeWhitespace = (string) => string.replace(/\s/g, '');

/**
 * Strict: output and expected output match character by character.
 */
const checkOutputStrict = (output, expectedOutput) => output === String(expectedOutput);

/**
 * Flexible: output and expected output match when whitespace is ignored.
 */
const checkOutputFlexible = (output, expectedOutput) => removeWhitespace(output) === removeWhitespace(expectedOutput);

/**
 * Regex: the output matches the regular expression; an invalid regex doesn't match.
 */
const checkOutputRegex = (output, regex) => {
  if (output.length > maxRegexOutputLength) {
    console.log(
      `Output ${output.length} exceeds max output length of ${maxRegexOutputLength} and will therefore not be checked with regex`,
    );
    return false;
  }

  // a broken teacher regex fails the check, not the run
  let pattern;
  try {
    pattern = new RegExp(regex);
  } catch {
    console.log(`Regex is not valid: ${regex}`);
    return false;
  }
  return pattern.test(output);
};

const checkOutput = (output, check) => {
  switch (check.type) {
    case 'strict':
      return checkOutputStrict(output, check.matching);
    case 'flexible':
      return checkOutputFlexible(output, check.matching);
    case 'regex':
      return checkOutputRegex(output, check.matching);
    default:
      return false;
  }
};

/**
 * Returns the first check of a test that the output matches, false if none.
 * @param {String} output
 * @param {Object[]} checks { type, matching, pass, note }
 */
const findMatchingCheck = (output, checks) => {
  const singleLineOutput = output.replace(lineBreaks, ' ').trim();
  return checks.find((check) => checkOutput(singleLineOutput, check)) ?? false;
};

// '|' separates input lines too
const toInputLines = (input) => input.replace(lineBreaks, '|').trim().split('|');

/**
 * Runs one io test (data.testData) and stores id, output, result and status in it.
 * @param data the action payload; data.id is the compilation (Java) or the last run
 * @returns {Promise<Object>} data.testData
 */
const ioTestSingle = async (data) => {
  const testData = data.testData;
  data.stream = false;
  data.action = data.language === 'Java' ? 'run' : 'compile';
  data.input = typeof testData.input === 'string' ? toInputLines(testData.input) : testData.input;

  const execution = await mantraSrv.executeCommand(data);
  testData.id = execution.id;
  testData.output = execution.output;
  testData.result = findMatchingCheck(execution.output, testData.tests);
  if (testData.result) {
    testData.status = testData.result.pass ? 'success' : 'fail';
  } else {
    testData.status = 'ignored';
  }
  return testData;
};

/**
 * Reads the io tests of Root/codeboard.json.
 * @returns {Object[]} the tests with defaults; throws if the config has no Testing
 */
const getTests = (data) => {
  const configFile = data.files.find((file) => file.filename === 'Root/codeboard.json');
  let testing;
  try {
    testing = JSON.parse(configFile.content).Testing;
  } catch (err) {
    throw new Error('Error reading the tests!', { cause: err });
  }
  if (!testing) throw new Error('Error reading the tests!');

  // same normalization as the single test runs in projectCtrl
  return []
    .concat(testing.ioTests ?? [])
    .map((ioTest) => ({
      name: '',
      method: 'ioTest',
      status: 'pending',
      input: '\n',
      tests: [],
      result: {},
      output: '',
      stopOnFailure: false,
      id: '',
      ...ioTest,
    }))
    .filter((test) => test.method === 'ioTest');
};

/**
 * Runs the tests one after another; after a failed stopOnFailure test the others are unreachable.
 * @param data the action payload
 * @param {Object[]} tests
 * @param lastCompilationId the compilation the tests run (non dynamic languages)
 * @returns {Promise<Object[]>} the tests with their results
 */
const runTests = async (data, tests, lastCompilationId = 0) => {
  const results = [];
  let id = lastCompilationId;
  let isStopped = false;
  for (const test of tests) {
    if (isStopped) {
      test.status = 'unreachable';
      results.push(test);
      continue;
    }

    test.id = id;
    data.id = id;
    data.testData = test;
    const result = await ioTestSingle(data);
    results.push(result);
    isStopped = result.stopOnFailure && result.status === 'fail';
    id = result.id;
  }
  return results;
};

/**
 * Runs all tests of a submission; non dynamic languages are compiled first.
 * @param data the action payload with the files of the project
 * @returns {Promise<{compilation: Object, ioTests: Object[]}>} no compilation for dynamic languages
 */
const testProjectForSubmission = async (data) => {
  const tests = getTests(data);

  if (languageSrv.isDynamicLanguage(data.language)) {
    return { ioTests: await runTests(data, tests) };
  }

  data.useCompErrorHelp = true;
  data.stream = false;
  data.action = 'compile';
  const compilation = await compilationSrv.compile(data);
  if (compilation.compilationError) {
    return { compilation, ioTests: tests };
  }
  return { compilation, ioTests: await runTests(data, tests, compilation.id) };
};

module.exports = {
  ioTestSingle,
  testProjectForSubmission,
};
