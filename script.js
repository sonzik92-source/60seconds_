const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = 500; canvas.height = 350;

const bgMusic = new Audio('bg_music.mp3'); bgMusic.loop = true;
const entrySound = new Audio('door_open.mp3');

let day = 1;
let inventory = { food: 0, water: 0, med: 0, boots: 0 };
let pocket = []; 
let gameState = 'menu', historyLog = ["День 1: Хрущевка закрыта."], journalRead = false;
let saveliiHelped = false, rescueDay = -1, expedition = { member: null, daysLeft: 0 };

let group = {
    "Коля": { active: true, hp: 100, hunger: 0, thirst: 0, imgId: "char-main", normal: "char_normal.png", hungry: "char_hungry.png" },
    "Леончик": { active: false, hp: 100, hunger: 0, thirst: 0, imgId: "char-leon", normal: "char_leon.png", hungry: "char_leon_hungry.png" },
    "Адир": { active: false, hp: 100, hunger: 0, thirst: 0, imgId: "char-adir", normal: "char_adir.png", hungry: "char_adir_hungry.png" }
};

const player = { x: 250, y: 150, size: 18, speed: 3.2 };
const hatch = { x: 220, y: 10, w: 60, h: 60 };
let roomItems = [], keys = {};

// --- МОБИЛЬНОЕ УПРАВЛЕНИЕ ---
const joystickZone = document.getElementById('joystick-zone'), joystickStick = document.getElementById('joystick-stick');
let jActive = false;

function handleJoystick(e) {
    if(!jActive) return;
    const t = e.touches ? e.touches[0] : e;
    const r = joystickZone.getBoundingClientRect();
    const dx = t.clientX - (r.left + r.width/2), dy = t.clientY - (r.top + r.height/2);
    const dist = Math.min(30, Math.hypot(dx, dy)), angle = Math.atan2(dy, dx);
    joystickStick.style.left = (r.width/2 - 18 + Math.cos(angle) * dist) + 'px';
    joystickStick.style.top = (r.height/2 - 18 + Math.sin(angle) * dist) + 'px';
    keys['KeyW'] = dy < -10; keys['KeyS'] = dy > 10; keys['KeyA'] = dx < -10; keys['KeyD'] = dx > 10;
}
joystickZone.addEventListener('touchstart', (e) => { jActive = true; handleJoystick(e); });
joystickZone.addEventListener('touchmove', (e) => { e.preventDefault(); handleJoystick(e); });
joystickZone.addEventListener('touchend', () => { 
    jActive = false; joystickStick.style.left = '27px'; joystickStick.style.top = '27px';
    keys['KeyW'] = keys['KeyS'] = keys['KeyA'] = keys['KeyD'] = false;
});
document.getElementById('mobile-action-btn').addEventListener('touchstart', (e) => { e.preventDefault(); keys['Space'] = true; });
document.getElementById('mobile-action-btn').addEventListener('touchend', () => { keys['Space'] = false; });

function attach(id, fn) {
    const el = document.getElementById(id);
    el.addEventListener('click', (e) => { e.preventDefault(); fn(); });
    el.addEventListener('touchstart', (e) => { e.preventDefault(); fn(); });
}

function startGame() {
    bgMusic.play().catch(() => {});
    gameState = 'scavenge';
    document.getElementById('ui-menu').classList.add('hidden');
    document.getElementById('ui-scavenge').classList.remove('hidden');
    spawnItems();
    let timeLeft = 60;
    const tId = setInterval(() => {
        timeLeft--;
        document.getElementById('timer').innerText = timeLeft;
        if(timeLeft <= 0) { clearInterval(tId); finishScavenge(); }
    }, 1000);
    requestAnimationFrame(gameLoop);
}

function spawnItems() {
    roomItems = [];
    for(let i=0; i<30; i++) {
        let r = Math.random(), type = r < 0.4 ? 'food' : r < 0.8 ? 'water' : 'med';
        roomItems.push({ x: 20+Math.random()*460, y: 70+Math.random()*260, type, collected: false });
    }
}

function gameLoop() {
    if(gameState !== 'scavenge') return;
    let nx = player.x, ny = player.y;
    if(keys['KeyW']) ny -= player.speed; if(keys['KeyS']) ny += player.speed;
    if(keys['KeyA']) nx -= player.speed; if(keys['KeyD']) nx += player.speed;
    if(nx > 0 && nx < 480 && ny > 0 && ny < 330) { player.x = nx; player.y = ny; }
    ctx.clearRect(0,0,500,350);
    ctx.fillStyle = '#1a252f'; ctx.fillRect(0,0,500,350);
    ctx.fillStyle = '#e74c3c'; ctx.fillRect(hatch.x, hatch.y, hatch.w, hatch.h);
    roomItems.forEach(i => {
        if(!i.collected) {
            ctx.fillStyle = i.type==='food'?'#f1c40f':i.type==='water'?'#3498db':'#e74c3c';
            ctx.fillRect(i.x, i.y, 12, 12);
            if(Math.hypot(player.x-i.x, player.y-i.y) < 30 && keys['Space'] && pocket.length < 4) { i.collected = true; pocket.push(i.type); }
        }
    });
    if(Math.hypot(player.x-(hatch.x+30), player.y-(hatch.y+30)) < 40 && keys['Space']) { pocket.forEach(t => inventory[t]++); pocket = []; }
    ctx.fillStyle = '#e67e22'; ctx.fillRect(player.x, player.y, player.size, player.size);
    document.getElementById('items-in-hand').innerText = pocket.length;
    requestAnimationFrame(gameLoop);
}

function finishScavenge() {
    gameState = 'bunker';
    document.getElementById('ui-scavenge').classList.add('hidden');
    document.getElementById('ui-bunker').classList.remove('hidden');
    updateBunkerUI();
}

function updateBunkerUI() {
    document.getElementById('inv-food').innerText = inventory.food;
    document.getElementById('inv-water').innerText = inventory.water;
    document.getElementById('inv-med').innerText = inventory.med;
    document.getElementById('inv-boots').innerText = inventory.boots;
    document.getElementById('day-num').innerText = day;
    document.getElementById('next-day-btn').innerText = "ЗАКОНЧИТЬ ДЕНЬ " + day;
    for(let n in group) {
        let p = group[n], img = document.getElementById(p.imgId);
        if (p.active && expedition.member !== n) { img.classList.remove('hidden'); img.src = (p.hunger > 2 || p.thirst > 2) ? p.hungry : p.normal; }
        else img.classList.add('hidden');
    }
}

function nextDay() {
    day++; journalRead = false;
    document.getElementById('next-day-btn').disabled = true;
    document.getElementById('next-day-btn').classList.add('locked');
    let report = [`--- День ${day} ---`];
    for(let n in group) {
        let p = group[n]; if(!p.active || expedition.member === n) continue;
        p.hunger++; p.thirst++;
        if(p.hunger > 2) p.hp -= 20; if(p.thirst > 2) p.hp -= 25;
        if(p.hp <= 0) { p.active = false; report.push(`${n} погиб.`); }
    }

    // --- ЛОГИКА СОБЫТИЙ С 6-ГО ДНЯ ---
    if (day === 5 && !group["Леончик"].active) triggerArrival("Леончик", "Дарова! Леончик на связи.");
    else if (day === 7 && !group["Адир"].active) triggerArrival("Адир", "Салам, это Адир!");
    else if (day >= 6) {
        let d = Math.random();
        if (day >= 16 && !saveliiHelped && d < 0.1) triggerSavelii();
        else if (d < 0.3) triggerResourceEvent();
        else addJournalNote(report);
    } else {
        report.push("Сегодня было на удивление спокойно.");
    }
    
    if(saveliiHelped && day === rescueDay) { alert("ВАС СПАСЛИ!"); location.reload(); }
    historyLog.push(...report);
    updateBunkerUI();
}

function addJournalNote(report) {
    const notes = ["Кто-то съел сахар.", "Адир нашел мандарин.", "Слышны звуки с улицы.", "Паук Аркадий вырос."];
    report.push(notes[Math.floor(Math.random()*notes.length)]);
}

function triggerResourceEvent() {
    showEvent("Случай!", "Нашли ящик с едой!", [{text: "Забрать", cb: () => { inventory.food += 4; inventory.water += 4; hideEvent(); }}]);
}

function triggerArrival(n, m) {
    showEvent(n, m, [{text: "Впустить", cb: () => { entrySound.play(); group[n].active=true; inventory.food+=2; hideEvent(); }}, {text: "Нет", cb: hideEvent}]);
}

function triggerSavelii() {
    showEvent("Савелий", "Дай обувь!", [{text: "Отдать", cb: () => { if(inventory.boots>0){inventory.boots--; saveliiHelped=true; rescueDay=day+15; hideEvent();} else alert("Нет!"); }}, {text: "Нет", cb: hideEvent}]);
}

function toggleJournal() {
    journalRead = true;
    document.getElementById('next-day-btn').disabled = false;
    document.getElementById('next-day-btn').classList.remove('locked');
    document.getElementById('journal-overlay').classList.toggle('hidden');
    renderJournal();
}

function renderJournal() {
    let html = "";
    for(let n in group) {
        let p = group[n]; if(!p.active) continue;
        html += `<div class="char-card"><b>${n}</b> (HP:${p.hp}%)<br>
            <button onclick="useItem('food','${n}')" ontouchstart="useItem('food','${n}')">🥫</button>
            <button onclick="useItem('water','${n}')" ontouchstart="useItem('water','${n}')">💧</button>
            <button onclick="useItem('med','${n}')" ontouchstart="useItem('med','${n}')">💊</button>
        </div>`;
    }
    document.getElementById('journal-stats').innerHTML = html;
    document.getElementById('journal-log').innerHTML = historyLog.slice(-3).map(l => `<p>${l}</p>`).join("");
}

function useItem(t, n) {
    if(inventory[t] > 0) {
        if(t==='food') inventory.food--; else if(t==='water') inventory.water--; else inventory.med--;
        group[n].hunger = 0; group[n].thirst = 0; group[n].hp = 100;
        updateBunkerUI(); renderJournal();
    }
}

function showEvent(n, m, acts) {
    document.getElementById('event-name').innerText = n;
    document.getElementById('event-msg').innerText = m;
    const box = document.getElementById('event-actions'); box.innerHTML = '';
    acts.forEach(a => {
        let b = document.createElement('button'); b.innerText = a.text;
        b.onclick = (e) => { e.preventDefault(); a.cb(); };
        b.ontouchstart = (e) => { e.preventDefault(); a.cb(); };
        box.appendChild(b);
    });
    document.getElementById('event-window').classList.remove('hidden');
}
function hideEvent() { document.getElementById('event-window').classList.add('hidden'); updateBunkerUI(); }

window.onload = () => {
    attach('btn-open-journal', toggleJournal);
    attach('btn-close-journal', toggleJournal);
    attach('next-day-btn', () => { if(journalRead) nextDay(); });
};