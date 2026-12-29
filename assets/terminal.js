// The terminal on the main screen: visitors can type once the intro is over, or sooner by clicking it or just typing.
// Nothing runs for real. The answers are written here, and what people type is only ever shown as plain text.
(() => {
  const term = document.querySelector('.terminal');
  const screen = term.querySelector('.screen');
  const lines = term.querySelector('.lines');

  const pages = { about: 'about/', experience: 'experience/', labs: 'projects/', projects: 'projects/' };
  const labs = ['elk-stack', 'pacemaker', 'saltstack', 'tsql', 'vault-pki'];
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
    ].join('\n')),
    ls: ([name]) => {
      if (!name || name === '.' || name === '~') say('about  experience  jkapsalis.log  labs');
      else if (name === 'labs' || name === 'projects') say(labs.join('  '));
      else if (Object.hasOwn(pages, name)) say('index.html');
      else if (name === 'jkapsalis.log') say(name);
      else missing('ls', name);
    },
    cd,
    open: cd,
    cat: ([name]) => {
      if (name === 'jkapsalis.log') lines.append(...log.map(p => p.cloneNode(true)));
      else if (!name) say('usage: cat jkapsalis.log');
      else if (Object.hasOwn(pages, name)) say(`cat: ${name}: Is a directory`, 'bad');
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

  function run(line) {
    const typed = prompt.cloneNode(true);
    const span = document.createElement('span');
    span.textContent = line;
    typed.querySelector('input').replaceWith(span);
    lines.append(typed);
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
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      at = Math.min(history.length, Math.max(0, at + (e.key === 'ArrowUp' ? -1 : 1)));
      input.value = history[at] ?? '';
    }
  });
  term.addEventListener('click', () => { if (!String(getSelection())) start(true); });
  addEventListener('keydown', e => {
    if (document.activeElement === document.body && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) start(true);
  });
  Promise.all(lines.getAnimations().map(a => a.finished)).then(() => start(false), () => {});
})();
