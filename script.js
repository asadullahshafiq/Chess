// Initialization & Game State
const game = new Chess();
let gameMode = 'offline';
let myColor = 'w';
let peer = null;
let conn = null;
let mediaCall = null;
let localStream = null;
let selectedSquare = null;

// Unicode Pieces Map
const pieceSymbols = {
    'p': '♟', 'r': '♜', 'n': '♞', 'b': '♝', 'q': '♛', 'k': '♚',
    'P': '♙', 'R': '♖', 'N': '♘', 'B': '♗', 'Q': '♕', 'K': '♔'
};

// UI Elements
const boardEl = document.getElementById('board');
const statusEl = document.getElementById('status-text');
const modeSelect = document.getElementById('game-mode');
const aiEloGroup = document.getElementById('ai-elo-group');
const aiEloInput = document.getElementById('ai-elo');
const eloValSpan = document.getElementById('elo-val');
const onlineControls = document.getElementById('online-controls');
const myPeerIdSpan = document.getElementById('my-peer-id');
const hostBtn = document.getElementById('host-btn');
const joinBtn = document.getElementById('join-btn');
const joinIdInput = document.getElementById('join-id');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const micBtn = document.getElementById('mic-btn');

// Mode Switcher Handler
modeSelect.addEventListener('change', (e) => {
    gameMode = e.target.value;
    aiEloGroup.style.display = gameMode === 'ai' ? 'flex' : 'none';
    onlineControls.style.display = gameMode === 'online' ? 'flex' : 'none';
    if (gameMode === 'online' && !peer) initPeer();
    resetGame();
});

aiEloInput.addEventListener('input', (e) => {
    eloValSpan.textContent = e.target.value;
});

// Create Interactive Board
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
                const symbolKey = piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
                squareEl.textContent = pieceSymbols[symbolKey];
            }

            squareEl.addEventListener('click', () => handleSquareClick(squareCoord));
            boardEl.appendChild(squareEl);
        }
    }
    updateStatus();
}

// Handle Moves & Selection
function handleSquareClick(square) {
    if (game.game_over()) return;

    // Restrict turn in online/AI mode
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
                setTimeout(makeAIMove, 400);
            }
            return;
        }
    }

    // Select piece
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

// AI Move Generator using ELO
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
    createBoard();
}

function updateStatus() {
    let status = '';
    let moveColor = game.turn() === 'w' ? 'White' : 'Black';

    if (game.in_checkmate()) {
        status = `Game over, ${moveColor} is in checkmate.`;
    } else if (game.in_draw()) {
        status = 'Game over, drawn position.';
    } else {
        status = `${moveColor} to move`;
        if (game.in_check()) status += `, ${moveColor} is in check!`;
    }
    statusEl.textContent = status;
}

function resetGame() {
    game.reset();
    selectedSquare = null;
    createBoard();
}

// PeerJS Networking & Multiplayer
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
        addChatMessage('System', 'Connected to player!');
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

// Chat System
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
    msgEl.textContent = `${sender}: ${msg}`;
    chatMessages.appendChild(msgEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Microphone / Voice WebRTC Setup
micBtn.addEventListener('click', async () => {
    if (!localStream) {
        try {
            localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            micBtn.textContent = '🎤 Mic On';
            micBtn.className = 'mic-on';

            if (conn && peer) {
                const call = peer.call(conn.peer, localStream);
                call.on('stream', (remoteStream) => {
                    document.getElementById('remote-audio').srcObject = remoteStream;
                });
            }
        } catch (err) {
            alert('Microphone access denied or unverified!');
        }
    } else {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
        micBtn.textContent = '🎤 Mic Off';
        micBtn.className = 'mic-off';
    }
});

// Boot Game On Load
createBoard();
