import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';
import { CHOICES } from './choices';
import { sendCrossing } from './room';

const code = new URLSearchParams(location.search).get('room')?.toUpperCase() ?? '';
const main = document.getElementById('join')!;
if (!/^[A-Z0-9]{4}$/.test(code)) {
  main.innerHTML = '<h1>Scan the code on the screen to join.</h1>';
} else {
  main.innerHTML = `<h1>What will you connect to AWS?</h1><div class="choices">${CHOICES.map((c) => `<button>${c}</button>`).join('')}</div><p role="status">Room ${code}</p>`;
  const status = main.querySelector('[role=status]')!;
  main.querySelectorAll('button').forEach((button, i) => button.addEventListener('click', async () => {
    button.disabled = true;
    const sent = await sendCrossing(code, CHOICES[i]);
    status.textContent = { sent: `${CHOICES[i]} is crossing. Look up.`, 'too fast': 'One at a time. Tap again in a moment.', failed: 'That did not get through. Tap again.' }[sent];
    setTimeout(() => { button.disabled = false; }, sent === 'failed' ? 0 : 1700);
  }));
}
