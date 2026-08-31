const game = new Chess();
let gameMode = 'ai';
let myColor = 'w';
let peer = null;
let conn = null;
let localStream = null;
let selectedSquare = null;

const pieceImages = {
    'p': 'https://upload.wikimedia.org/wikipedia/commons/c/c7/Chess_pdt45.svg',
    'r': 'https://upload.wikimedia.org/wikipedia/commons/ff/ff/Chess_rdt45.svg',
    'n': 'https://upload.wikimedia.org/wikipedia/commons/f/f1/Chess_ndt45.svg',
    'b': 'https://upload.wikimedia.org/wikipedia/commons/9/98/Chess_bdt45.svg',
    'q': 'https://upload.wikimedia.org/wikipedia/commons/4/47/Chess_qdt45.svg',
    'k': 'https://upload.wikimedia.org/wikipedia/commons/f/f0/Chess_kdt45.svg',
    'P': 'https://upload.wikimedia.org/wikipedia/commons/4/45/Chess_plt45.svg',
    'R': 'https://upload.wikimedia.org/wikipedia/commons/7/72/Chess_rlt45.svg',
    'N': 'https://upload.wikimedia.org/wikipedia/commons/7/70/Chess_nlt45.svg',
    'B': 'https://upload.wikimedia.org/wikipedia/commons/b/b1/Chess_blt45.svg',
    'Q': 'https://upload.wikimedia.org/wikipedia/commons/1/15/Chess_qlt45.svg',
    'K': 'https://upload.wikimedia.org/wikipedia/commons/4/42/Chess_klt45.svg'
};

const boardEl = document.getElementById('board');
const gameStatusText = document.getElementById('game-status-text');
const opponentName = document.getElementById('opponent-name');
const opponentStatus = document.getElementById('opponent-status');

const settingsModal = document.getElementById('settings-modal');
const chatModal = document.getElementById('chat-modal');
const settingsToggleBtn = document.getElementById('settings-toggle-btn');
const chatToggleBtn = document.getElementById('chat-toggle-btn');
const closeSettingsBtn = document.getElementById('close-settings');
const closeChatBtn = document.getElementById('close-chat');

const modeSelect = document.getElementById('game-mode');
const aiEloGroup = document.getElementById('ai-elo-group');
const aiEloInput = document.getElementById('ai-elo');
const eloValSpan = document.getElementById('elo-val');
const onlineControls = document.getElementById('online-controls');
const myPeerIdSpan = document.getElementById('my-peer-id');
const hostBtn = document.getElementById('host-btn');
const joinBtn = document.getElementById('join-btn');
const joinIdInput = document.getElementById('join-id');
const newGameBtn = document.getElementById('new-game-btn');

const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const micBtn = document.getElementById('mic-btn');

settingsToggleBtn.addEventListener('click', () => settingsModal.style.display = 'flex');
closeSettingsBtn.addEventListener('click', () => settingsModal.style.display = 'none');

chatToggleBtn.addEventListener('click', () => chatModal.style.display = 'flex');
closeChatBtn.addEventListener('click', () => chatModal.style.display = 'none');

modeSelect.addEventListener('change', (e) => {
    gameMode = e.target.value;
    aiEloGroup.style.display = gameMode === 'ai' ? 'flex' : 'none';
    onlineControls.style.display = gameMode === 'online' ? 'flex' : 'none';
    
    if (gameMode === 'ai') {
        opponentName.textContent = 'Opponent (AI)';
    } else if (gameMode === 'offline') {
        opponentName.textContent = 'Player 2 (Pass & Play)';
    } else if (gameMode === 'online') {
        opponentName.textContent = 'Online Opponent';
        if (!peer) initPeer();
    }
    resetGame();
});

aiEloInput.addEventListener('input', (e) => {
    eloValSpan.textContent = e.target.value;
});

newGameBtn.addEventListener('click', () => {
    resetGame();
    settingsModal.style.display = 'none';
});

function createBoard() {
    boardEl.innerHTML = '';
    const boardState = game.board();

    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const squareEl = document.createElement('div');
            const file = String.fromCharCode(97 + c);
            const rank = 8 - r;
            const squareCoord = `${file}${rank}`;

            squareEl.classList.add('square', (r + c) % 2 === 0 ? 'light' : 'dark');
            squareEl.dataset.square = squareCoord;

            const piece = boardState[r][c];
            if (piece) {
                const imgKey = piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
                const img = document.createElement('img');
                img.src = pieceImages[imgKey];
                squareEl.appendChild(img);
            }

            squareEl.addEventListener('click', () => handleSquareClick(squareCoord));
            boardEl.appendChild(squareEl);
        }
    }
    updateStatus();
}

function handleSquareClick(square) {
    if (game.game_over()) return;

    if (gameMode === 'online' && game.turn() !== myColor) return;
    if (gameMode === 'ai' && game.turn() !== 'w') return;

    if (selectedSquare) {
        const move = game.move({
            from: selectedSquare,
            to: square,
            promotion: 'q'
        });

        if (move) {
            if (gameMode === 'online' && conn) {
                conn.send({ type: 'move', move: move });
            }
            selectedSquare = null;
            createBoard();

            if (gameMode === 'ai' && !game.game_over()) {
                opponentStatus.textContent = 'Thinking...';
                setTimeout(makeAIMove, 500);
            }
            return;
        }
    }

    const piece = game.get(square);
    if (piece && piece.color === game.turn()) {
        selectedSquare = square;
        highlightSquares(square);
    } else {
        selectedSquare = null;
        createBoard();
    }
}

function highlightSquares(square) {
    createBoard();
    const squareEls = document.querySelectorAll('.square');
    squareEls.forEach(el => {
        if (el.dataset.square === square) el.classList.add('selected');
        const moves = game.moves({ square: square, verbose: true });
        moves.forEach(m => {
            if (el.dataset.square === m.to) el.classList.add('highlight');
        });
    });
}

function makeAIMove() {
    const moves = game.moves({ verbose: true });
    if (moves.length === 0) return;

    const elo = parseInt(aiEloInput.value);
    let selectedMove;

    if (Math.random() * 2000 > elo) {
        selectedMove = moves[Math.floor(Math.random() * moves.length)];
    } else {
        selectedMove = moves.find(m => m.captured || m.san.includes('+')) || moves[Math.floor(Math.random() * moves.length)];
    }

    game.move(selectedMove);
    opponentStatus.textContent = 'Your Turn';
    createBoard();
}

function updateStatus() {
    let status = '';
    let moveColor = game.turn() === 'w' ? 'White' : 'Black';

    if (game.in_checkmate()) {
        status = `Checkmate! ${moveColor} lost.`;
    } else if (game.in_draw()) {
        status = 'Game Drawn!';
    } else {
        status = `${moveColor} to move`;
        if (game.in_check()) status += ` (Check!)`;
    }
    gameStatusText.textContent = status;
}

function resetGame() {
    game.reset();
    selectedSquare = null;
    createBoard();
}

function initPeer() {
    peer = new Peer();
    peer.on('open', (id) => {
        myPeerIdSpan.textContent = id;
    });

    peer.on('connection', (connection) => {
        conn = connection;
        myColor = 'b';
        setupConnectionListeners();
    });

    peer.on('call', (call) => {
        if (localStream) {
            call.answer(localStream);
            call.on('stream', (remoteStream) => {
                document.getElementById('remote-audio').srcObject = remoteStream;
            });
        }
    });
}

hostBtn.addEventListener('click', () => {
    myColor = 'w';
    addChatMessage('System', 'Waiting for opponent to join...');
});

joinBtn.addEventListener('click', () => {
    const hostId = joinIdInput.value.trim();
    if (hostId && peer) {
        conn = peer.connect(hostId);
        myColor = 'b';
        setupConnectionListeners();
    }
});

function setupConnectionListeners() {
    conn.on('open', () => {
        addChatMessage('System', 'Connected! Game started.');
        opponentStatus.textContent = 'Connected';
        settingsModal.style.display = 'none';
        resetGame();
    });

    conn.on('data', (data) => {
        if (data.type === 'move') {
            game.move(data.move);
            createBoard();
        } else if (data.type === 'chat') {
            addChatMessage('Opponent', data.msg);
        }
    });
}

sendBtn.addEventListener('click', sendChatMessage);
chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendChatMessage();
});

function sendChatMessage() {
    const msg = chatInput.value.trim();
    if (!msg) return;

    addChatMessage('Me', msg);
    chatInput.value = '';

    if (gameMode === 'online' && conn) {
        conn.send({ type: 'chat', msg: msg });
    }
}

function addChatMessage(sender, msg) {
    const msgEl = document.createElement('div');
    msgEl.classList.add('chat-msg');
    if (sender === 'Me') msgEl.classList.add('me');
    if (sender === 'System') msgEl.classList.add('system');
    msgEl.textContent = `${sender}: ${msg}`;
    chatMessages.appendChild(msgEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

micBtn.addEventListener('click', async () => {
    if (!localStream) {
        try {
            localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            micBtn.textContent = '🎤 Mic On';
            micBtn.className = 'mic-on';

            if (conn && peer) {
                const call = peer.call(conn.peer, localStream);
                call.on('stream', (remoteStream) => {
                    document.getElementById('remote-audio').srcObject = remoteStream;
                });
            }
        } catch (err) {
            alert('Mic permission denied!');
        }
    } else {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
        micBtn.textContent = '🎤 Mic Off';
        micBtn.className = 'mic-off';
    }
});

createBoard();
