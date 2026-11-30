import { completeAnyWord, completeFromList, ifNotIn, snippetCompletion as snippet } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { LanguageDescription } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { javaLanguage } from '@codemirror/lang-java';
import { jsonParseLinter } from '@codemirror/lang-json';
import { linter, diagnosticCount, forEachDiagnostic, setDiagnosticsEffect } from '@codemirror/lint';
import * as themeExports from '@uiw/codemirror-themes-all';

// Theme extensions by name, without the style exports
export const themes = {
  ...Object.fromEntries(
    Object.entries(themeExports).filter(([name, value]) => Array.isArray(value) && !name.endsWith('Style')),
  ),
  eclipse: themeExports.eclipseInit({ settings: { caret: '#000000' } }),
};

// Language by file extension, loaded on demand
export const loadLanguage = async (filename) => {
  const description = LanguageDescription.matchFilename(languages, filename);
  if (!description) return [];

  const support = description.support ?? (await description.load());
  return description.name === 'JSON' ? [support, linter(jsonParseLinter())] : support;
};

// Java: the language package has no completion, Python and HTML bring their own
const javaKeywords = (
  'abstract assert boolean break byte case catch char class continue default do double else enum extends final ' +
  'finally float for if implements import instanceof int interface long native new package private protected public ' +
  'return short static super switch synchronized this throw throws transient try void volatile while ' +
  'var record yield sealed permits non-sealed when module true false null'
)
  .split(' ')
  .map((label) => ({ label, type: 'keyword' }));

const javaClasses = (
  'IO Math Object String StringBuilder System Integer Long Double Float Boolean Character Byte Short Thread ' +
  'Iterable Comparable Runnable Exception RuntimeException IllegalArgumentException IllegalStateException ' +
  'NullPointerException ArithmeticException IndexOutOfBoundsException ArrayIndexOutOfBoundsException ' +
  'NumberFormatException UnsupportedOperationException Override'
)
  .split(' ')
  .map((label) => ({ label, type: 'class' }));

const javaSnippets = [
  snippet('public static void main(String[] args) {\n\t${}\n}', { label: 'main', detail: 'main method' }),
  snippet('void main() {\n\t${}\n}', { label: 'main', detail: 'main method (Java 25)' }),
  snippet('public class ${Name} {\n\t${}\n}', { label: 'cl', detail: 'class' }),
  snippet('for (int ${i} = 0; ${i} < ${n}; ${i}++) {\n\t${}\n}', { label: 'for', detail: 'loop' }),
  snippet('for (${Type} ${item} : ${items}) {\n\t${}\n}', { label: 'fore', detail: 'for-each loop' }),
  snippet('if (${condition}) {\n\t${}\n}', { label: 'if', detail: 'block' }),
  snippet('if (${condition}) {\n\t${}\n} else {\n\t${}\n}', { label: 'ifelse', detail: 'block' }),
  snippet('while (${condition}) {\n\t${}\n}', { label: 'while', detail: 'loop' }),
  snippet('switch (${value}) {\n\tcase ${x} -> ${};\n\tdefault -> ${};\n}', { label: 'switch', detail: 'block' }),
  snippet('try {\n\t${}\n} catch (${Exception} ${e}) {\n\t${}\n}', { label: 'try', detail: 'try/catch' }),
  snippet('System.out.println(${});', { label: 'println', detail: 'System.out.println' }),
  snippet('IO.println(${});', { label: 'IO.println', detail: 'Java 25' }),
  snippet('IO.print(${});', { label: 'IO.print', detail: 'Java 25' }),
  snippet('IO.readln(${})', { label: 'IO.readln', detail: 'Java 25' }),
];

// Keywords, classes and snippets outside comments and strings, words of the file everywhere
export const javaCompletion = [
  javaLanguage.data.of({
    autocomplete: ifNotIn(
      ['LineComment', 'BlockComment', 'StringLiteral', 'TextBlock', 'CharacterLiteral'],
      completeFromList([...javaKeywords, ...javaClasses, ...javaSnippets]),
    ),
  }),
  javaLanguage.data.of({ autocomplete: completeAnyWord }),
];

// Editing a line removes its compiler errors, the others move with the text
export const clearEditedErrors = EditorState.transactionExtender.of((tr) => {
  if (!tr.docChanged || !diagnosticCount(tr.startState)) return null;

  const editedLines = new Set();
  tr.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    for (let line = tr.newDoc.lineAt(fromB).number; line <= tr.newDoc.lineAt(toB).number; line++) {
      editedLines.add(line);
    }
  });

  const kept = [];
  forEachDiagnostic(tr.startState, (diagnostic, from, to) => {
    const mappedFrom = tr.changes.mapPos(from, 1);
    if (editedLines.has(tr.newDoc.lineAt(mappedFrom).number)) return;
    kept.push({ ...diagnostic, from: mappedFrom, to: Math.max(mappedFrom, tr.changes.mapPos(to, -1)) });
  });

  // Positions of the new document
  return { effects: setDiagnosticsEffect.of(kept) };
});
