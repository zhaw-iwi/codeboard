import prettier from 'prettier';
import javaPlugin from 'prettier-plugin-java';

export const formatJava = async (code) =>
  prettier.format(code, { parser: 'java', plugins: [javaPlugin], tabWidth: 4, printWidth: 100 });
