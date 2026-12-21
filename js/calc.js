// Safe Shunting-Yard expression evaluator (no eval() / no Function())
const exprEl = document.getElementById('expr');
const resultEl = document.getElementById('result');
const modeToggle = document.getElementById('modeToggle');
const kbdToggle = document.getElementById('kbdToggle');
const histList = document.getElementById('histList');

const STORAGE_KEY = 'calc_web_history_v1';
let current = '';
let isDeg = true;
let keyboardEnabled = true;

function loadHistory() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
    catch { return []; }
}
function saveHistory(items) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 20)));
}
function renderHistory() {
    const items = loadHistory();
    histList.innerHTML = '';
    if (items.length === 0) {
        histList.innerHTML = '<li class="hist-empty">Aucun calcul enregistré.</li>';
        return;
    }
    items.forEach((item) => {
        const li = document.createElement('li');
        li.className = 'hist-item';
        li.innerHTML = `<div class="h-exp"></div><div class="h-res"></div>`;
        li.querySelector('.h-exp').textContent = item.expr;
        li.querySelector('.h-res').textContent = `= ${item.res}`;
        li.addEventListener('click', () => {
            current = item.res;
            updateScreen(item.expr, item.res);
        });
        histList.appendChild(li);
    });
}
function updateScreen(exprText, resText) {
    exprEl.textContent = exprText || '0';
    resultEl.textContent = resText;
}

// Tokenizer + Shunting-Yard -> RPN
function tokenize(raw) {
    const s = raw.replace(/\s+/g, '').replace(/π/g, 'pi');
    const tokens = [];
    let i = 0;
    while (i < s.length) {
        const ch = s[i];
        if (/[0-9.]/.test(ch)) {
            let num = '';
            while (i < s.length && /[0-9.]/.test(s[i])) num += s[i++];
            tokens.push({ type: 'num', value: parseFloat(num) });
        } else if (/[a-zA-Z]/.test(ch)) {
            let id = '';
            while (i < s.length && /[a-zA-Z]/.test(s[i])) id += s[i++];
            if (id === 'pi') tokens.push({ type: 'num', value: Math.PI });
            else if (id === 'e') tokens.push({ type: 'num', value: Math.E });
            else if (['sin', 'cos', 'tan', 'sqrt', 'log', 'ln'].includes(id)) tokens.push({ type: 'fn', value: id });
            else throw new Error('Fonction inconnue');
        } else if ('+-*/^%()'.includes(ch)) {
            if (ch === '(') tokens.push({ type: 'lp', value: ch });
            else if (ch === ')') tokens.push({ type: 'rp', value: ch });
            else if (ch === '%') tokens.push({ type: 'post', value: ch });
            else {
                const prev = tokens[tokens.length - 1];
                if (ch === '-' && (!prev || ['op', 'lp', 'fn'].includes(prev.type))) {
                    tokens.push({ type: 'op', value: 'u-' });
                } else {
                    tokens.push({ type: 'op', value: ch });
                }
            }
            i++;
        } else {
            throw new Error('Caractère invalide');
        }
    }
    return tokens;
}

function evaluateExpression(raw) {
    const tokens = tokenize(raw);
    const prec = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3, 'u-': 4 };
    const rightAssoc = new Set(['^', 'u-']);
    const out = [];
    const ops = [];

    for (const t of tokens) {
        if (t.type === 'num') out.push(t);
        else if (t.type === 'post') out.push(t);
        else if (t.type === 'fn' || t.type === 'lp') ops.push(t);
        else if (t.type === 'op') {
            while (ops.length > 0) {
                const top = ops[ops.length - 1];
                if (top.type === 'fn' || (top.type === 'op' && (prec[top.value] > prec[t.value] || (prec[top.value] === prec[t.value] && !rightAssoc.has(t.value))))) {
                    out.push(ops.pop());
                } else break;
            }
            ops.push(t);
        } else if (t.type === 'rp') {
            while (ops.length > 0 && ops[ops.length - 1].type !== 'lp') out.push(ops.pop());
            if (ops.length === 0) throw new Error('Parenthèse manquante');
            ops.pop();
            if (ops.length > 0 && ops[ops.length - 1].type === 'fn') out.push(ops.pop());
        }
    }
    while (ops.length > 0) {
        const top = ops.pop();
        if (top.type === 'lp') throw new Error('Parenthèse non fermée');
        out.push(top);
    }

    const stack = [];
    const toRad = (v) => isDeg ? (v * Math.PI) / 180 : v;
    for (const t of out) {
        if (t.type === 'num') stack.push(t.value);
        else if (t.type === 'post') {
            if (stack.length < 1) throw new Error('Syntaxe');
            stack.push(stack.pop() / 100);
        } else if (t.type === 'op') {
            if (t.value === 'u-') {
                if (stack.length < 1) throw new Error('Syntaxe');
                stack.push(-stack.pop());
            } else {
                if (stack.length < 2) throw new Error('Syntaxe');
                const b = stack.pop(), a = stack.pop();
                if (t.value === '+') stack.push(a + b);
                if (t.value === '-') stack.push(a - b);
                if (t.value === '*') stack.push(a * b);
                if (t.value === '/') {
                    if (b === 0) throw new Error('Division par zéro');
                    stack.push(a / b);
                }
                if (t.value === '^') stack.push(Math.pow(a, b));
            }
        } else if (t.type === 'fn') {
            if (stack.length < 1) throw new Error('Syntaxe');
            const x = stack.pop();
            if (t.value === 'sin') stack.push(Math.sin(toRad(x)));
            if (t.value === 'cos') stack.push(Math.cos(toRad(x)));
            if (t.value === 'tan') stack.push(Math.tan(toRad(x)));
            if (t.value === 'sqrt') { if (x < 0) throw new Error('Domaine invalide'); stack.push(Math.sqrt(x)); }
            if (t.value === 'log') { if (x <= 0) throw new Error('Domaine invalide'); stack.push(Math.log10(x)); }
            if (t.value === 'ln') { if (x <= 0) throw new Error('Domaine invalide'); stack.push(Math.log(x)); }
        }
    }
    if (stack.length !== 1 || !Number.isFinite(stack[0])) throw new Error('Erreur');
    return Number(stack[0].toPrecision(12)).toString();
}

function runAction(action, val) {
    if (action === 'clear') {
        current = '';
        updateScreen('0', '0');
    } else if (action === 'back') {
        current = current.slice(0, -1);
        updateScreen(current || '0', current || '0');
    } else if (action === 'eval') {
        if (!current) return;
        try {
            const res = evaluateExpression(current);
            const items = loadHistory();
            items.unshift({ expr: current, res });
            saveHistory(items);
            renderHistory();
            updateScreen(current, res);
            current = res;
        } catch (err) {
            updateScreen(current, err.message || 'Erreur');
        }
    } else if (val) {
        current += val;
        updateScreen(current, current);
    }
}

document.getElementById('keys').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    runAction(btn.dataset.action, btn.dataset.val);
});

modeToggle.addEventListener('click', () => {
    isDeg = !isDeg;
    modeToggle.textContent = isDeg ? 'DEG' : 'RAD';
});

kbdToggle.addEventListener('click', () => {
    keyboardEnabled = !keyboardEnabled;
    kbdToggle.textContent = keyboardEnabled ? 'Clavier: ON' : 'Clavier: OFF';
    kbdToggle.classList.toggle('active', keyboardEnabled);
});

document.getElementById('clearHist').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    renderHistory();
});

window.addEventListener('keydown', (e) => {
    if (!keyboardEnabled) return;
    if (/^[0-9+\-*/^().%]$/.test(e.key)) {
        e.preventDefault();
        runAction(null, e.key);
    } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        runAction('eval');
    } else if (e.key === 'Backspace') {
        e.preventDefault();
        runAction('back');
    } else if (e.key === 'Escape') {
        e.preventDefault();
        runAction('clear');
    }
});

renderHistory();