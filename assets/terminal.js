// The terminal on the main screen: visitors can type once the intro is over, or sooner by clicking it or just typing.
// They can also drag it to another place on the screen.
// Nothing runs for real. The answers are written here, and what people type is only ever shown as plain text.
(() => {
  const term = document.querySelector('.terminal');
  const screen = term.querySelector('.screen');
  const lines = term.querySelector('.lines');

  const pages = { about: 'about/', experience: 'experience/', labs: 'projects/', projects: 'projects/' };
  const labs = ['elk-stack', 'pacemaker', 'saltstack', 'tsql', 'vault-pki'];
  const folder = name => Object.hasOwn(pages, name) || labs.some(l => name === `labs/${l}` || name === `projects/${l}`);
  const intro = [...lines.children];
  const log = intro.slice(intro.findIndex(p => p.textContent === '{'), -1); // jkapsalis.log, as the intro shows it

  let live = false;
  let up = false; // the api service: down until someone restarts it
  const history = [];
  let at = 0;

  const prompt = document.createElement('p');
  prompt.className = 'in';
  prompt.innerHTML = '<b>$</b><input aria-label="Type a command" placeholder="type help" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false">';
  const input = prompt.querySelector('input');

  function say(text, kind) {
    for (const line of text.split('\n')) {
      const p = document.createElement('p');
      const span = document.createElement('span');
      span.textContent = line;
      if (kind) span.className = kind;
      p.append(span);
      lines.append(p);
    }
  }

  const missing = (cmd, name) => say(`${cmd}: ${name}: No such file or directory`, 'bad');

  function cd([name = '~']) {
    if (['~', '.', '..', '/'].includes(name)) return;
    const lab = name.replace(/^(labs|projects)\//, '');
    const url = Object.hasOwn(pages, name) ? pages[name] : labs.includes(lab) ? `projects/${lab}/` : null;
    if (url) { say(`opening ${name} ...`); location.href = url; }
    else if (name === 'jkapsalis.log') say(`cd: ${name}: Not a directory`, 'bad');
    else missing('cd', name);
  }

  const commands = {
    help: () => say([
      'ls                      what is here',
      'cat jkapsalis.log       who I am',
      'cd labs                 open a page: labs, about, experience',
      'systemctl status api    the api is down, see why',
      'systemctl restart api   fix it, then curl it again',
      'clear                   clean the screen',
      'Tab                     finish the word you are typing',
    ].join('\n')),
    ls: ([name]) => {
      if (!name || name === '.' || name === '~') say('about  experience  jkapsalis.log  labs');
      else if (name === 'labs' || name === 'projects') say(labs.join('  '));
      else if (folder(name)) say('index.html');
      else if (name === 'jkapsalis.log') say(name);
      else missing('ls', name);
    },
    cd,
    open: cd,
    cat: ([name]) => {
      if (name === 'jkapsalis.log') lines.append(...log.map(p => p.cloneNode(true)));
      else if (!name) say('usage: cat jkapsalis.log');
      else if (folder(name)) say(`cat: ${name}: Is a directory`, 'bad');
      else missing('cat', name);
    },
    ping: words => {
      const host = words.at(-1);
      if (!host) say('usage: ping web01');
      else if (host === 'web01') say('2 packets transmitted, 2 received, 0% packet loss');
      else say(`ping: ${host}: Name or service not known`, 'bad');
    },
    curl: words => {
      const host = (words.at(-1) ?? '').replace(/^https?:\/\//, '').split(/[/:]/)[0];
      if (!host) say('usage: curl -sI http://web01/health');
      else if (host !== 'web01') say(`curl: (6) Could not resolve host: ${host}`, 'bad');
      else if (up) say('HTTP/1.1 200 OK', 'good');
      else say('HTTP/1.1 502 Bad Gateway', 'bad');
    },
    ssh: ([host]) => {
      if (host === 'web01') say('you are already on web01');
      else if (!host) say('usage: ssh web01');
      else say(`ssh: Could not resolve hostname ${host}`, 'bad');
    },
    ps: (words, line) => {
      const api = up ? ['gunicorn: master [api]', 'gunicorn: worker [api]', 'gunicorn: worker [api]'] : [];
      if (/grep\s+-c/.test(line)) say(String(api.length), up ? 'good' : 'bad');
      else say(['nginx: master process', 'nginx: worker process', ...api].join('\n'));
    },
    systemctl: ([action, unit]) => {
      if (!action || !unit) say('usage: systemctl status|restart|stop api');
      else if (!['api', 'api.service'].includes(unit)) say(`Unit ${unit} could not be found.`, 'bad');
      else if (action === 'status') {
        say('api.service - the api behind nginx');
        if (up) say('  Active: active (running)', 'good');
        else say('  Active: failed (Result: oom-kill), see journalctl -u api', 'bad');
      }
      else if (action === 'is-active' || action === 'is-failed') say(up ? 'active' : 'failed', up ? 'good' : 'bad');
      else if (action === 'restart' || action === 'start') { up = true; say('api is up. check it: curl -sI http://web01/health', 'good'); }
      else if (action === 'stop') { up = false; say('api is down again. why would you do that?', 'bad'); }
      else say(`Unknown command verb ${action}.`, 'bad');
    },
    journalctl: () => {
      say('kernel: Out of memory: Killed process 812 (gunicorn)', 'bad');
      say("systemd: api.service: Failed with result 'oom-kill'.", 'bad');
      if (up) say('systemd: Started api.service.', 'good');
    },
    echo: (words, line) => say(line.replace(/^echo\s*/, '').replace(/^(["'])(.*)\1$/, '$2')),
    whoami: () => say('jkapsalis'),
    hostname: () => say('web01'),
    pwd: () => say('/home/jkapsalis'),
    date: () => say(new Date().toString()),
    history: () => say(history.map((h, i) => `${String(i + 1).padStart(3)}  ${h}`).join('\n')),
    clear: () => lines.replaceChildren(),
    rm: ([name = '']) => say(`rm: cannot remove '${name}': Permission denied`, 'bad'),
    sudo: () => say('usage: sudo command'),
    tap: () => say('good roll. oss.', 'good'),
    exit: () => say('you can tap, but you cannot exit.'),
  };

  // What Tab can put in place of the last word
  function choices(before, word) {
    const [cmd, ...words] = before.filter((w, i) => i || w !== 'sudo');
    if (!cmd) return Object.keys(commands);
    const dirs = ['about/', 'experience/', 'labs/', ...(word.startsWith('labs/') ? labs.map(l => `labs/${l}/`) : [])];
    if (cmd === 'cd' || cmd === 'open') return dirs;
    if (cmd === 'ls' || cmd === 'cat') return [...dirs, 'jkapsalis.log'];
    if (cmd === 'systemctl') return words.length ? ['api'] : ['status', 'restart', 'start', 'stop', 'is-active', 'is-failed'];
    if (cmd === 'journalctl') return ['api'];
    if (cmd === 'ping' || cmd === 'ssh') return ['web01'];
    if (cmd === 'curl') return ['http://web01/health'];
    return [];
  }

  function complete() {
    const before = input.value.trimStart().split(/\s+/);
    const word = before.pop();
    const found = choices(before, word).filter(c => c.startsWith(word) && c !== word);
    if (!found.length) return;
    let same = found[0];
    while (!found.every(c => c.startsWith(same))) same = same.slice(0, -1);
    if (found.length === 1 && !same.endsWith('/')) same += ' ';
    if (same === word) { echo(input.value); say(found.join('  ')); }
    else input.value = [...before, same].join(' ');
  }

  // Leaves a typed line on the screen, after its $
  function echo(line) {
    const typed = prompt.cloneNode(true);
    const span = document.createElement('span');
    span.textContent = line;
    typed.querySelector('input').replaceWith(span);
    lines.append(typed);
  }

  function run(line) {
    echo(line);
    if (!line) return;
    history.push(line);
    at = history.length;
    const plain = line.replace(/^sudo\s+/, '');
    const [cmd, ...words] = plain.split('|')[0].trim().split(/\s+/);
    if (Object.hasOwn(commands, cmd)) commands[cmd](words.filter(w => !w.startsWith('-')).map(w => w.replace(/(.)\/$/, '$1')), plain);
    else say(`bash: ${cmd}: command not found`, 'bad');
  }

  function start(focus) {
    if (!live) {
      live = true;
      term.classList.add('live');
      lines.lastElementChild.remove(); // the blinking prompt of the intro
      lines.setAttribute('role', 'log');
      screen.append(prompt);
    }
    if (focus) input.focus({ preventScroll: true });
    screen.scrollTop = screen.scrollHeight;
  }

  input.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      run(input.value.trim());
      input.value = '';
      input.placeholder = '';
      screen.scrollTop = screen.scrollHeight;
    } else if (e.key === 'Tab' && !e.shiftKey && input.value.trim()) { // on an empty line Tab still moves on to the next link
      e.preventDefault();
      complete();
      screen.scrollTop = screen.scrollHeight;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      at = Math.min(history.length, Math.max(0, at + (e.key === 'ArrowUp' ? -1 : 1)));
      input.value = history[at] ?? '';
    }
  });
  // Drag the terminal with the mouse to move it anywhere on the main screen. Opening the page again puts it back
  let x = 0;
  let y = 0;
  let held = null; // where on the terminal the mouse holds it
  let moved = false; // since the mouse button went down
  function place(left, top) {
    const box = term.getBoundingClientRect();
    const room = term.closest('.hero').getBoundingClientRect();
    const zoom = getComputedStyle(term).getPropertyValue('--far');
    x += (Math.max(room.left, Math.min(left, room.right - box.width)) - box.left) / zoom;
    y += (Math.max(room.top, Math.min(top, room.bottom - box.height)) - box.top) / zoom;
    term.style.translate = `${x}px ${y}px`;
  }
  term.addEventListener('pointerdown', e => {
    moved = false;
    const scrollbar = e.target === screen && e.offsetX >= screen.clientWidth;
    if (e.button || e.pointerType === 'touch' || e.target === input || scrollbar) return;
    const box = term.getBoundingClientRect();
    held = { left: e.clientX - box.left, top: e.clientY - box.top, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', e => {
    if (!held) return;
    if (!moved) {
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 5) return; // still a click
      moved = true;
      term.setPointerCapture(e.pointerId);
      term.classList.add('moving');
    }
    place(e.clientX - held.left, e.clientY - held.top);
  });
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { held = null; term.classList.remove('moving'); });
  addEventListener('resize', () => {
    if (!x && !y) return;
    const box = term.getBoundingClientRect();
    place(box.left, box.top);
  });
  term.addEventListener('click', () => { if (!moved) start(true); });
  addEventListener('keydown', e => {
    if (document.activeElement === document.body && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) start(true);
  });
  Promise.all(lines.getAnimations().map(a => a.finished)).then(() => start(false), () => {});
})();
