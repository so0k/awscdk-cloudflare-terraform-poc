import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';
import { marked } from 'marked';
import source from '../content/not-the-adapter.md?raw';

const [, front = '', body = source] = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
const title = front.match(/^title:\s*["']?(.*?)["']?$/m)?.[1] ?? 'Not the AWS Adapter';
document.title = title;
const main = document.getElementById('doc')!;
main.innerHTML = `<a class="link" href="/">Back to the bridge</a><h1></h1>${marked.parse(body, { async: false })}`;
main.querySelector('h1')!.textContent = title;
