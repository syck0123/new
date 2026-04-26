// --- PWA Service Worker Registration ---
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(registration => {
      console.log('ServiceWorker registration successful with scope: ', registration.scope);
    }).catch(err => {
      console.log('ServiceWorker registration failed: ', err);
    });
  });
}

// --- Game Logic ---
const events = [
    { cat: "飲み系", text: "押した人が飲む", weight: 7, vibe: false },
    { cat: "飲み系", text: "押した人以外が飲む", weight: 4, vibe: true },
    { cat: "飲み系", text: "右隣の人が飲む", weight: 7, vibe: false },
    { cat: "飲み系", text: "左隣の人が飲む", weight: 7, vibe: false },
    { cat: "飲み系", text: "全員飲む", weight: 4, vibe: true },
    { cat: "巻き込み系", text: "押した人と目が合った人同士で飲む", weight: 6, vibe: false },
    { cat: "巻き込み系", text: "誕生日が一番近い人が飲む", weight: 4, vibe: false },
    { cat: "カオス系", text: "重力逆転<br><span style='font-size:0.8rem'>(次のターンは左手で飲まないと2倍)</span>", weight: 4, vibe: false },
    { cat: "カオス系", text: "次の自分のターンまで声真似<br><span style='font-size:0.8rem'>(できないと飲む)</span>", weight: 5, vibe: true },
    { cat: "カオス系", text: "5秒間フリーズ<br><span style='font-size:0.8rem'>(動いたら飲む)</span>", weight: 7, vibe: false },
    { cat: "心理戦系", text: "誰か1人を指名して飲ませる", weight: 6, vibe: false },
    { cat: "心理戦系", text: "一斉に指差し<br>👉 最多が飲む", weight: 6, vibe: false },
    { cat: "レア", text: "全員ショット", weight: 2, vibe: true },
    { cat: "レア", text: "免除カード<br><span style='font-size:0.8rem'>(次のターンだけ回避)</span>", weight: 15, vibe: false },
    { cat: "スキップ・セーフ系", text: "今ターン全員セーフ", weight: 10, vibe: false },
    { cat: "スキップ・セーフ系", text: "スキップ券を獲得<br><span style='font-size:0.8rem'>(1度だけ使える)</span>", weight: 6, vibe: false }
];

// State
let players = [];
let currentTurn = 0;
let isRevealed = false;

// DOM Elements
const screenStart = document.getElementById('start-screen');
const screenRoulette = document.getElementById('roulette-screen');
const screenMain = document.getElementById('main-screen');

const inputPlayerCount = document.getElementById('player-count');
const btnMinus = document.getElementById('btn-minus');
const btnPlus = document.getElementById('btn-plus');
const containerPlayerInputs = document.getElementById('player-inputs');
const btnStart = document.getElementById('btn-start');

const rouletteDisplay = document.getElementById('roulette-display');
const btnStopRoulette = document.getElementById('btn-stop-roulette');

const currentPlayerName = document.getElementById('current-player-name');
const btnNext = document.getElementById('btn-next');
const eventCategory = document.getElementById('event-category');
const eventText = document.getElementById('event-text');
const vibeIcon = document.getElementById('vibe-icon');

// Card elements
const eventCard = document.getElementById('event-card');
const cardInner = document.getElementById('card-inner');
const instructionText = document.getElementById('instruction-text');

// --- Initialization ---

function generatePlayerInputs(count) {
    containerPlayerInputs.innerHTML = '';
    for (let i = 1; i <= count; i++) {
        const row = document.createElement('div');
        row.className = 'player-input-row';
        row.innerHTML = `
            <span>P${i}</span>
            <input type="text" id="p-input-${i}" placeholder="プレイヤー ${i}" value="プレイヤー ${i}">
        `;
        containerPlayerInputs.appendChild(row);
    }
}

generatePlayerInputs(parseInt(inputPlayerCount.value));

btnMinus.addEventListener('click', () => {
    let val = parseInt(inputPlayerCount.value);
    if (val > 2) {
        inputPlayerCount.value = val - 1;
        generatePlayerInputs(val - 1);
    }
});

btnPlus.addEventListener('click', () => {
    let val = parseInt(inputPlayerCount.value);
    if (val < 10) {
        inputPlayerCount.value = val + 1;
        generatePlayerInputs(val + 1);
    }
});

// --- Game Flow ---

function showScreen(screen) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    screen.classList.add('active');
}

btnStart.addEventListener('click', () => {
    players = [];
    const inputs = containerPlayerInputs.querySelectorAll('input');
    inputs.forEach(input => {
        players.push(input.value.trim() || input.placeholder);
    });
    
    showScreen(screenRoulette);
    startInitialRoulette();
});

let rouletteInterval;
function startInitialRoulette() {
    let idx = 0;
    rouletteInterval = setInterval(() => {
        rouletteDisplay.innerText = players[idx];
        idx = (idx + 1) % players.length;
    }, 50);
}

btnStopRoulette.addEventListener('click', () => {
    clearInterval(rouletteInterval);
    // Pick random starter
    currentTurn = Math.floor(Math.random() * players.length);
    rouletteDisplay.innerText = players[currentTurn];
    rouletteDisplay.style.color = 'var(--primary-glow)';
    
    // Setup first turn
    setTimeout(() => {
        setupTurn();
        showScreen(screenMain);
    }, 1500);
});

btnNext.addEventListener('click', () => {
    currentTurn = (currentTurn + 1) % players.length;
    setupTurn();
});

function setupTurn() {
    currentPlayerName.innerText = players[currentTurn];
    btnNext.classList.add('hidden');
    vibeIcon.style.display = 'none';
    isRevealed = false;
    instructionText.style.visibility = 'visible';
    
    // アニメーションなしで即座にカードを表面（伏せた状態）に戻す
    cardInner.style.transition = 'none';
    cardInner.classList.remove('flipped');
    
    // Roll event
    const evt = rollEvent();
    eventCategory.innerText = evt.cat;
    eventText.innerHTML = evt.text;
    if (evt.vibe) {
        vibeIcon.style.display = 'block';
    }
    
    // 少し待ってからトランジションを復活させる（すぐに復活させると裏返るアニメーションが見えてしまうため）
    setTimeout(() => {
        cardInner.style.transition = 'transform 0.6s cubic-bezier(0.4, 0.2, 0.2, 1)';
    }, 50);
}

function rollEvent() {
    const totalWeight = events.reduce((sum, e) => sum + e.weight, 0);
    let r = Math.random() * totalWeight;
    for (let e of events) {
        r -= e.weight;
        if (r <= 0) return e;
    }
    return events[events.length - 1];
}

// --- Card Flip Logic ---

eventCard.addEventListener('click', () => {
    if (isRevealed) return;
    
    isRevealed = true;
    cardInner.classList.add('flipped');
    instructionText.style.visibility = 'hidden';
    
    // フリップアニメーションが終わる頃に次へボタンを表示＆バイブ発動
    setTimeout(() => {
        btnNext.classList.remove('hidden');
        
        if (vibeIcon.style.display === 'block') {
            if (navigator.vibrate) {
                try { navigator.vibrate([200, 100, 200]); } catch(e){}
            }
        }
    }, 600); // CSSのtransition時間(0.6s)と合わせる
});
