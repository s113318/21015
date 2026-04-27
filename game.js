/**
 * Tactical Brick Duel - 3D First Person (Stealth & Pillars Edition)
 */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status-announcement');
const countdownEl = document.getElementById('countdown');
const ammoEl = document.getElementById('ammo-display');
const roleEl = document.getElementById('role-display');
const modeEl = document.getElementById('mode-display');
const playerHpBar = document.getElementById('player-hp-bar');
const aiHpBar = document.getElementById('ai-hp-bar');
const messageBox = document.getElementById('message-box');
const msgTitle = document.getElementById('msg-title');
const msgContent = document.getElementById('msg-content');

const WIDTH = 800;
const HEIGHT = 600;
const BRICK_ROWS = 3; 
const BRICK_WIDTH = 100;
const BRICK_HEIGHT = 40;
const DEFENSE_TIME = 5;
const MAX_AMMO = 3;

// 角色尺寸 (直立式，高度 135)
const CHAR_WIDTH = 30;
const CHAR_HEIGHT = 135;

canvas.width = WIDTH;
canvas.height = HEIGHT;

const STATE = { MENU: 'MENU', DEFENSE: 'DEFENSE', ATTACK: 'ATTACK', PAUSED: 'PAUSED', GAMEOVER: 'GAMEOVER' };
let gameState = STATE.MENU;
let attacker = null; 
let ammo = 0;
let timer = 0;
let lastTime = 0;
let keys = {};
let playerX = 0; 
let aiX = 0;
let bricks = [];
let mouseX = WIDTH / 2;
let mouseY = HEIGHT / 2;
let lastState = STATE.MENU;

let playerHP = 100;
let aiHP = 100;

// --- CONSTANTS FOR MOVEMENT LIMITS ---
const HORIZONTAL_MOVE_LIMIT_LEFT = -430;
const HORIZONTAL_MOVE_LIMIT_RIGHT = 430;


function project(x, y, z) {
    const focalLength = 500;
    const scale = focalLength / (focalLength + z);
    return {
        x: WIDTH / 2 + x * scale,
        y: HEIGHT / 2 + y * scale,
        scale: scale
    };
}

class Brick {
    constructor(x, y, z, w, h, owner) {
        this.localX = x;
        this.localY = y;
        this.z = z;
        this.width = w;
        this.height = h;
        this.owner = owner;
        this.alive = true;
        this.p1 = {x:0, y:0};
        this.p2 = {x:0, y:0};
    }

    draw() {
        if (!this.alive) return;
        
        this.p1 = project(this.localX, this.localY, this.z);
        this.p2 = project(this.localX + this.width, this.localY + this.height, this.z);
        
        // 極低透明度，減少霧面感，強調邊框
        if (this.owner === 'player') {
            ctx.fillStyle = 'rgba(0, 150, 255, 0.15)'; // Restored original transparency
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)'; 
        } else {
            ctx.fillStyle = 'rgba(255, 0, 255, 0.15)'; 
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'; 
        }
        
        ctx.lineWidth = 1;
        ctx.fillRect(this.p1.x, this.p1.y, this.p2.x - this.p1.x + 1, this.p2.y - this.p1.y + 1);
        ctx.strokeRect(this.p1.x, this.p1.y, this.p2.x - this.p1.x, this.p2.y - this.p1.y);
    }
}

function initBricks(layout) {
    bricks = [];
    if (layout === 'horizontal') {
        const COL_COUNT = 24; 
        for (let r = 0; r < BRICK_ROWS; r++) {
            for (let c = 0; c < COL_COUNT; c++) {
                const xOffset = (r % 2 === 1) ? BRICK_WIDTH / 2 : 0;
                const lx = (c - COL_COUNT/2) * BRICK_WIDTH + xOffset;
                bricks.push(new Brick(lx, r * BRICK_HEIGHT - 60, 200, BRICK_WIDTH, BRICK_HEIGHT, 'player'));
                bricks.push(new Brick(lx, r * BRICK_HEIGHT - 60, 800, BRICK_WIDTH, BRICK_HEIGHT, 'ai'));
            }
        }
    } else {
        const spacing = 100;
        const COL_COUNT = 12;
        const vW = 40;
        const vH = 180;
        for (let c = 0; c < COL_COUNT; c++) {
            const lx = (c - COL_COUNT/2) * spacing;
            bricks.push(new Brick(lx, -90, 200, vW, vH, 'player'));
            bricks.push(new Brick(lx, -90, 800, vW, vH, 'ai'));
        }
    }
}

window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space') togglePause();
    if (e.code === 'Escape') location.reload();
});
window.addEventListener('keyup', e => keys[e.code] = false);

canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
});

canvas.addEventListener('mousedown', () => {
    if (gameState === STATE.ATTACK && attacker === 'player' && ammo > 0) handleShoot();
});

function togglePause() {
    if (gameState === STATE.PAUSED) { gameState = lastState; } 
    else if (gameState !== STATE.MENU && gameState !== STATE.GAMEOVER) {
        lastState = gameState; gameState = STATE.PAUSED;
    }
}

function handleShoot() {
    ammo--;
    let hitSomething = false;
    
    // 在世界座標中判定
    // 玩家射擊 z=800 的 AI 牆區域
    const targetZ = 800;
    const scale = 500 / (500 + targetZ);
    const worldAimX = (mouseX - WIDTH / 2) / scale;
    const worldAimY = (mouseY - HEIGHT / 2) / scale;

    // 檢查 AI 的磚塊與柱子 (即使 குறைவாக)
    for (let br of bricks) {
        if (br.owner === 'ai' && br.alive) {
            // 由於 3D 深度，我們使用世界座標範圍判定
            if (worldAimX >= br.localX && worldAimX <= br.localX + br.width &&
                worldAimY >= br.localY && worldAimY <= br.localY + br.height) {
                br.alive = false; 
                hitSomething = true;
                break;
            }
        }
    }

    if (!hitSomething) {
        // 判定高度 135 (-67.5 到 67.5)
        const aiDist = Math.abs(worldAimX - aiX);
        if (aiDist < 15 && worldAimY > -67.5 && worldAimY < 67.5) {
            const damage = (aiDist < 5) ? 60 : 30;
            aiHP -= damage;
            updateHP();
            if (aiHP <= 0) endGame('🏆 狙擊成功！您贏了！');
        }
    }
    updateUI();
    if (ammo === 0) setTimeout(switchTurns, 1200);
}

function updateHP() {
    playerHP = Math.max(0, playerHP);
    aiHP = Math.max(0, aiHP);
    playerHpBar.style.width = playerHP + '%';
    aiHpBar.style.width = aiHP + '%';
}

// --- MODIFIED startGame FUNCTION ---
// Ensures horizontal layout by default if no layout is specified.
function startGame(layout = 'horizontal') { 
    playerHP = 100; aiHP = 100;
    updateHP();
    initBricks(layout); // Pass layout directly, defaults to 'horizontal'
    playerX = 0; aiX = 0;
    attacker = Math.random() > 0.5 ? 'player' : 'ai';
    messageBox.style.display = 'none';
    modeEl.style.display = 'none'; 
    startTurn();
}

// --- REVERTED startTurn FUNCTION ---
function startTurn() {
    gameState = STATE.DEFENSE;
    timer = DEFENSE_TIME;
    statusEl.textContent = (attacker === 'player') ? "準備射擊" : "防禦模式";
    statusEl.style.opacity = 1;
    countdownEl.style.display = (attacker === 'ai') ? 'block' : 'none';
    setTimeout(() => { statusEl.style.opacity = 0; }, 2000);
    updateUI();
}

// --- REVERTED startAttackPhase FUNCTION ---
function startAttackPhase() {
    gameState = STATE.ATTACK;
    ammo = MAX_AMMO;
    countdownEl.style.display = 'none';
    if (attacker === 'ai') aiShootLogic();
    updateUI();
}

function aiShootLogic() {
    let shots = 0;
    const interval = setInterval(() => {
        if (gameState !== STATE.ATTACK || attacker !== 'ai' || shots >= MAX_AMMO || gameState === STATE.PAUSED) {
            if (gameState !== STATE.PAUSED) clearInterval(interval);
            return;
        }
        
        let hitPlayer = true;
        let hitBrick = null;

        bricks.forEach(br => {
            if (br.owner === 'player' && br.alive) {
                if (aiX >= br.localX && aiX <= br.localX + br.width) {
                    if (!hitBrick || Math.random() > 0.5) hitBrick = br;
                }
            }
        });

        if (hitBrick) {
            hitBrick.alive = false; hitPlayer = false;
        }

        if (hitPlayer && Math.abs(playerX - aiX) < 15) {
            const dist = Math.abs(playerX - aiX);
            const dmg = (dist < 5) ? 60 : 30;
            playerHP -= dmg;
            updateHP();
            if (playerHP <= 0) endGame('🏆 狙擊成功！您贏了！');
        }

        shots++; ammo--; updateUI();
        if (shots >= MAX_AMMO) setTimeout(switchTurns, 1200);
    }, 1500);
}

function switchTurns() {
    attacker = (attacker === 'player') ? 'ai' : 'player';
    startTurn();
}

function updateUI() {
    ammoEl.textContent = `子彈: ${ammo}`;
    roleEl.textContent = `身分: ${attacker === 'player' ? '攻方' : '守方'}`;
}

// --- REVERTED update FUNCTION ---
function update(dt) {
    if (gameState === STATE.PAUSED || gameState === STATE.MENU || gameState === STATE.GAMEOVER) return;

    const moveSpeed = 10;
    // 限制移動範圍 (在 z=50 時，對應世界座標約 -430 到 430)
    if (keys['ArrowLeft'] && playerX > -430) playerX -= moveSpeed;
    if (keys['ArrowRight'] && playerX < 430) playerX += moveSpeed;

    // AI follows player's horizontal movement
    if (gameState === STATE.ATTACK && attacker === 'ai') {
        aiX += (playerX - aiX) * 0.05;
    }

    // Defense timer logic
    if (gameState === STATE.DEFENSE) {
        timer -= dt;
        if (countdownEl.style.display === 'block') {
            countdownEl.textContent = Math.ceil(timer);
            const s = 1 + (timer % 1) * 0.3;
            countdownEl.style.transform = `scale(${s})`;
        }
        if (timer <= 0) startAttackPhase();
    }
}

function endGame(msg) {
    gameState = STATE.GAMEOVER;
    messageBox.style.display = 'block';
    msgTitle.textContent = "戰役結束";
    msgContent.textContent = msg;
    const btnGroup = document.querySelector('.btn-group');
    btnGroup.innerHTML = '<button class="btn-simple" onclick="location.reload()">重新開始</button>';
}

// Removed selectPlayerCharacterMode and selectLayout functions as they are related to the reverted feature.

// --- REVERTED draw FUNCTION ---
function draw() {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
    
    // 繪製地平線
    ctx.strokeStyle = '#111';
    ctx.beginPath(); ctx.moveTo(0, HEIGHT/2); ctx.lineTo(WIDTH, HEIGHT/2); ctx.stroke();

    // 磚塊深度排序繪製 (僅顯示玩家磚塊)
    const sortedBricks = [...bricks].sort((a, b) => b.z - a.z);
    sortedBricks.forEach(br => br.draw());

    // --- 移除電腦渲染，僅保留邏輯判定（如果後續需要） ---
    const aiPos = project(aiX, 20, 850);
    
    // --- 玩家指示 (恆久顯示，直立式，高度 135) ---
    const pPos = project(playerX, 60, 50);
    ctx.fillStyle = 'rgba(0, 255, 255, 0.8)';
    ctx.fillRect(pPos.x - 15, pPos.y - 67.5, 30, 135);
    
    ctx.fillStyle = '#00ffff';
    ctx.font = 'bold 14px Arial'; // Restored original font size for 'YOU'
    ctx.textAlign = 'center';
    ctx.fillText('YOU', pPos.x, pPos.y - 75);

    // 準星
    if (gameState === STATE.ATTACK && attacker === 'player') {
        ctx.strokeStyle = '#00ffff'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mouseX-15, mouseY); ctx.lineTo(mouseX+15, mouseY);
        ctx.moveTo(mouseX, mouseY-15); ctx.lineTo(mouseX, mouseY+15);
        ctx.stroke();
    }

    if (gameState === STATE.PAUSED) {
        ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
        ctx.fillStyle = '#00ffff'; ctx.font = 'bold 40px Arial'; ctx.textAlign = 'center';
        ctx.fillText('遊戲暫停', WIDTH/2, HEIGHT/4);
    }
}

function loop(timestamp) {
    const dt = (timestamp - (lastTime || timestamp)) / 1000;
    lastTime = timestamp;
    update(dt); draw();
    requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
