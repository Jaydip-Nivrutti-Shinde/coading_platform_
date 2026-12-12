export function problemDisplayText(value, { code = false } = {}) {
  if (typeof value !== 'string') return '';

  if (code) {
    let result = '';
    let quote = null;
    for (let i = 0; i < value.length; i += 1) {
      const character = value[i];
      if (quote) {
        result += character;
        if (character === '\\' && i + 1 < value.length) {
          result += value[i + 1];
          i += 1;
        } else if (character === quote) {
          quote = null;
        }
        continue;
      }
      if (character === '"' || character === "'" || character === '`') {
        quote = character;
        result += character;
        continue;
      }
      if (character !== '\\') {
        result += character;
        continue;
      }

      const escaped = value.slice(i + 1, i + 5);
      if (escaped.startsWith('r\\n')) {
        result += '\n';
        i += 3;
      } else if (value[i + 1] === 'n' || value[i + 1] === 'r') {
        result += '\n';
        i += 1;
      } else if (value[i + 1] === 't') {
        result += '\t';
        i += 1;
      } else if (value[i + 1] === '\\') {
        result += '\\';
        i += 1;
      } else {
        result += character;
      }
    }
    return result;
  }

  return value.replace(/\\(r\\n|n|r|t|\\|"|')/g, (escape, character) => {
    switch (character) {
      case 'r\\n':
      case 'n':
      case 'r':
        return '\n';
      case 't':
        return '\t';
      case '\\':
        return '\\';
      case '"':
        return '"';
      case "'":
        return "'";
      default:
        return escape;
    }
  });
}

export function problemExampleOutput(example) {
  const output = [
    example?.output,
    example?.expected_output,
    example?.expectedOutput,
    example?.expected,
  ].find((value) => typeof value === 'string' && value.trim());

  return output || 'No sample output provided';
}
