// Writes PRIVACY.md as plain text to build/PRIVACY.txt. The installer shows it (see
// installer.nsh) and the app opens it from the remote access question, so both always say
// the same as the policy in the repository.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

const toPlainText = (markdown) => markdown
  .replace(/\r\n/g, '\n')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)') // links: text (address)
  .replace(/<(https?:[^>]+)>/g, '$1')
  .replace(/\*\*([^*]+)\*\*/g, '$1')
  .replace(/`([^`]+)`/g, '$1')
  .replace(/^#{1,6} (.+)$/gm, (_, heading) => heading.toUpperCase())
  // The text boxes wrap long lines themselves: join the lines of a paragraph or list item
  .replace(/([^\n])\n[ \t]*(?=[^\s-])/g, '$1 ')
  .replace(/\n/g, '\r\n');

if (require.main === module) {
  const out = path.join(root, 'build', 'PRIVACY.txt');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  // The byte order mark makes the installer read it as UTF-8
  fs.writeFileSync(out, `﻿${toPlainText(fs.readFileSync(path.join(root, 'PRIVACY.md'), 'utf8'))}`);
  console.log('Wrote build/PRIVACY.txt');
}

module.exports = { toPlainText };
