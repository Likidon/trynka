import { useState, useEffect, useRef } from "react";
import { supabase } from "./lib/supabase";
import "./App.css";

const SUITS = {
  "♠": "black",
  "♣": "black",
  "♥": "red",
  "♦": "red",
};

export default function App() {
  const [screen, setScreen] = useState("home");
  const [nickname, setNickname] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [maxPlayers, setMaxPlayers] = useState(6);
  const [stack, setStack] = useState(1000);
  const [ante, setAnte] = useState(10);
  const [interval, setInterval] = useState(5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [room, setRoom] = useState(null);
  const [lobby, setLobby] = useState(null);
  const [game, setGame] = useState(null);
  const [anteTimerNow, setAnteTimerNow] = useState(Date.now());
  const anteRemaining = game?.ante_interval > 0 && game?.next_ante_increase_at && game?.server_now
  ? Math.max(
      0,
      Math.ceil(
        (
          new Date(game.next_ante_increase_at).getTime() -
          (anteTimerNow + (
            new Date(game.server_now).getTime() - anteTimerNow
          ))
        ) / 1000
      )
    )
  : null;

const anteTimerText = anteRemaining !== null
  ? `${String(Math.floor(anteRemaining / 60)).padStart(2, "0")}:${String(anteRemaining % 60).padStart(2, "0")}`
  : null;
  const [revealedSeats, setRevealedSeats] = useState([]);
  useEffect(() => {
  const isShowdown = [
    "finished",
    "swara_registration"
  ].includes(game?.game_phase);

  if (screen !== "game" || !isShowdown) {
    setRevealedSeats([]);
    return;
  }

  // Одинаковый порядок для всех игроков.
  const seatsToReveal = (game?.players || [])
    .filter(
      (player) =>
        player.is_active &&
        !player.has_folded &&
        Array.isArray(player.cards) &&
        player.cards.length === 3
    )
    .map((player) => Number(player.seat))
    .sort((a, b) => a - b);

  setRevealedSeats([]);

  const timers = seatsToReveal.map((seat, index) =>
    window.setTimeout(() => {
      setRevealedSeats((previous) =>
        previous.includes(seat)
          ? previous
          : [...previous, seat]
      );
    }, index * 1500)
  );

  return () => {
    timers.forEach((timer) => window.clearTimeout(timer));
  };
}, [
  screen,
  room?.room_id,
  game?.game_phase,
  game?.round_number,
  game?.game_state?.result?.swara_round
]);
  const [betAmount, setBetAmount] = useState("");
  const [hodMultiplier, setHodMultiplier] = useState(1);
  const [blindSeconds, setBlindSeconds] = useState(15);
  const [swaraSeconds, setSwaraSeconds] = useState(0);
  const [chipFlights, setChipFlights] = useState([]);
  const animatedPayoutRef = useRef(null);
  const lastDealRoundRef = useRef(null);
 const [soundEnabled, setSoundEnabled] = useState(true);
const soundEnabledRef = useRef(true);
const audioContextRef = useRef(null);

const [soundVolume, setSoundVolume] = useState(() => {
  try {
    const saved = localStorage.getItem("trynka_sound_volume");

    if (saved === null) return 100;

    const value = Number(saved);

    return Number.isFinite(value)
      ? Math.min(100, Math.max(0, value))
      : 100;
  } catch {
    return 100;
  }
});
const [selectedAvatarId, setSelectedAvatarId] = useState("avatar_1");
const soundVolumeRef = useRef(100);

soundEnabledRef.current = soundEnabled;
soundVolumeRef.current = soundVolume;
useEffect(() => {
  try {
    localStorage.setItem(
      "trynka_sound_volume",
      String(soundVolume)
    );
  } catch (error) {
    console.warn("Не удалось сохранить громкость:", error);
  }
}, [soundVolume]);

soundEnabledRef.current = soundEnabled;
  useEffect(() => {
  const deadline = game?.blind_deadline;

  if (game?.game_phase !== "blind_start" || !deadline) {
    setBlindSeconds(0);
    return;
  }

  function updateCountdown() {
    const remaining = Math.max(
      0,
      Math.ceil(
        (new Date(deadline).getTime() - Date.now()) / 1000
      )
    );

    setBlindSeconds(remaining);
  }

  updateCountdown();

  const timer = window.setInterval(updateCountdown, 250);

  return () => window.clearInterval(timer);
}, [game?.game_phase, game?.blind_deadline]);
useEffect(() => {
  const deadline = game?.game_state?.result?.join_deadline;

  if (
    game?.game_state?.phase !== "swara_registration" ||
    !deadline
  ) {
    setSwaraSeconds(0);
    return;
  }

  function updateCountdown() {
    const remaining = Math.max(
      0,
      Math.ceil(
        (new Date(deadline).getTime() - Date.now()) / 1000
      )
    );

    setSwaraSeconds(remaining);
  }

  updateCountdown();

  const timer = window.setInterval(updateCountdown, 250);

  return () => window.clearInterval(timer);
}, [
  game?.game_state?.phase,
  game?.game_state?.result?.join_deadline,
]);
  async function ensureGuest() {
  const { data } = await supabase.auth.getSession();

  if (!data.session) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
  }

  const { data: userData } = await supabase.auth.getUser();
  console.log("МОЙ USER ID:", userData.user?.id);
}

  async function createRoom() {
    setError("");

    if (nickname.trim().length < 2) {
      setError("Никнейм должен содержать минимум 2 символа");
      return;
    }

    setLoading(true);

    try {
      await ensureGuest();

      const { data, error } = await supabase.rpc("create_game_room", {
        p_nickname: nickname.trim(),
        p_max_players: maxPlayers,
        p_starting_stack: stack,
        p_ante_percent: ante,
        p_ante_interval: interval,
      });

      if (error) throw error;

const { error: avatarError } = await supabase.rpc(
  "set_my_room_avatar",
  {
    p_room_id: data.room_id,
    p_avatar_id: selectedAvatarId,
  }
);

if (avatarError) {
  console.error("Ошибка сохранения аватара:", avatarError);
}

setRoom({ room_id: data.room_id, code: data.code });
      setScreen("lobby");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function joinRoom() {
    setError("");

    if (nickname.trim().length < 2) {
      setError("Введите никнейм от 2 до 20 символов");
      return;
    }

    if (roomCode.trim().length !== 6) {
      setError("Введите шестизначный код комнаты");
      return;
    }

    setLoading(true);

    try {
      await ensureGuest();

      const { data, error } = await supabase.rpc("join_game_room", {
        p_code: roomCode.trim().toUpperCase(),
        p_nickname: nickname.trim(),
      });

      if (error) throw error;

const { error: avatarError } = await supabase.rpc(
  "set_my_room_avatar",
  {
    p_room_id: data.room_id,
    p_avatar_id: selectedAvatarId,
  }
);

if (avatarError) {
  console.error("Ошибка сохранения аватара:", avatarError);
}

setRoom({
  room_id: data.room_id,
  code: data.code,
});

      setScreen("lobby");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }
    useEffect(() => {
    if (!room?.room_id) return;

    let active = true;

    async function ping() {
      if (!active) return;

      const { error } = await supabase.rpc("ping_game_room", {
        p_room_id: room.room_id,
      });

      if (error && active) {
        console.error("Ошибка проверки активности:", error.message);
      }
    }

    ping();

    const timer = window.setInterval(ping, 15000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [room?.room_id]);
async function leaveRoom() {
  if (!room?.room_id) return;

  setLoading(true);
  setError("");

  try {
    const { error } = await supabase.rpc("leave_game_room", {
      p_room_id: room.room_id,
    });

    if (error) throw error;

    setRoom(null);
    setLobby(null);
    setGame(null);
    setScreen("home");
  } catch (err) {
    setError(err.message);
  } finally {
    setLoading(false);
  }
}
  async function refreshLobby() {
    if (!room?.room_id) return;

    const { data, error } = await supabase.rpc("get_room_lobby", {
      p_room_id: room.room_id,
    });

    if (error) {
      setError(error.message);
      return;
    }

    setLobby(data);

    if (data.status === "playing") {
      await refreshGame();
    }
  }

  async function refreshGame() {
    if (!room?.room_id) return;

    const { data, error } = await supabase.rpc("get_my_game_state", {
      p_room_id: room.room_id,
    });

    if (error) {
      setError(error.message);
      return;
    }

    setGame(data);
    setBetAmount(
      String(Number(data.current_bet || 0) + Number(data.current_ante || 0))
    );
    setScreen("game");
    setError("");
  }

  async function startGame() {
    if (!room?.room_id) return;
    unlockAudio();

    setLoading(true);
    setError("");

    try {
      const { error } = await supabase.rpc("start_game_room", {
        p_room_id: room.room_id,
      });

      if (error) throw error;

playSound("deal");

await refreshGame();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }
function unlockAudio() {
  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) return;

  if (!audioContextRef.current) {
    audioContextRef.current = new AudioContextClass();
  }

  if (audioContextRef.current.state === "suspended") {
    audioContextRef.current.resume().catch(() => {});
  }
}
function playSound(type) {
  if (
  !soundEnabledRef.current ||
  soundVolumeRef.current <= 0
) return;

  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) return;

  if (!audioContextRef.current) {
    audioContextRef.current = new AudioContextClass();
  }

  const ctx = audioContextRef.current;

  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const sounds = {
    deal: [
      { f: 950, d: 0.045, t: 0, w: "triangle", v: 0.035 },
      { f: 760, d: 0.045, t: 0.12, w: "triangle", v: 0.035 },
      { f: 880, d: 0.045, t: 0.24, w: "triangle", v: 0.035 },
    ],

    chip: [
      { f: 720, d: 0.07, t: 0, w: "triangle", v: 0.06 },
      { f: 1050, d: 0.08, t: 0.055, w: "sine", v: 0.035 },
    ],

    fold: [
      { f: 420, d: 0.12, t: 0, w: "triangle", v: 0.045 },
      { f: 290, d: 0.16, t: 0.09, w: "sine", v: 0.035 },
    ],

    win: [
      { f: 523, d: 0.18, t: 0, w: "sine", v: 0.045 },
      { f: 659, d: 0.18, t: 0.14, w: "sine", v: 0.045 },
      { f: 784, d: 0.22, t: 0.28, w: "sine", v: 0.05 },
      { f: 1047, d: 0.38, t: 0.46, w: "sine", v: 0.05 },
    ],
  };

  const notes = sounds[type];

  if (!notes) return;

  notes.forEach((note) => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    const start = ctx.currentTime + note.t;

    oscillator.type = note.w;
    oscillator.frequency.setValueAtTime(note.f, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(
  note.v * (soundVolumeRef.current / 100) * 5,
  start + 0.01
);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      start + note.d
    );

    oscillator.connect(gain);
    gain.connect(ctx.destination);

    oscillator.start(start);
    oscillator.stop(start + note.d + 0.02);
  });
}
function toggleSound() {
  const next = !soundEnabled;

  setSoundEnabled(next);

  if (next) {
    unlockAudio();
  }
}
function animateChipsToPot(seat) {
  const source = document.querySelector(
    `.opponent-seat[data-seat="${seat}"] .player-chip-stacks`
  );

  const target = document.querySelector(".pot-chip-stacks");

  if (!source || !target) return;

  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();

  const flights = Array.from({ length: 3 }, (_, i) => ({
    id: `${Date.now()}-${i}`,
    x: from.left + from.width / 2,
    y: from.top + from.height / 2,
    dx: to.left + to.width / 2 - (from.left + from.width / 2),
    dy: to.top + to.height / 2 - (from.top + from.height / 2),
    delay: i * 100,
  }));

  setChipFlights((previous) => [...previous, ...flights]);

  flights.forEach((flight) => {
    window.setTimeout(() => {
      setChipFlights((previous) =>
        previous.filter((item) => item.id !== flight.id)
      );
    }, 1100);
  });
}
function animatePotToWinner(seat) {
  const source = document.querySelector(".table-center");

  const target = document.querySelector(
    `.opponent-seat[data-seat="${seat}"]`
  );

  if (!source || !target) return;

  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();

  const flights = Array.from({ length: 8 }, (_, i) => ({
    id: `winner-${Date.now()}-${i}`,
    x: from.left + from.width / 2,
    y: from.top + from.height / 2,
    dx:
      to.left + to.width / 2 -
      (from.left + from.width / 2),
    dy:
      to.top + to.height / 2 -
      (from.top + from.height / 2),
    delay: i * 90,
  }));

  setChipFlights((previous) => [...previous, ...flights]);

  flights.forEach((flight) => {
    window.setTimeout(() => {
      setChipFlights((previous) =>
        previous.filter((item) => item.id !== flight.id)
      );
    }, 1800);
  });
}
  async function performAction(actionName, args = {}) {
    if (!room?.room_id || loading) return;
    unlockAudio();

    setLoading(true);
    setError("");

    try {
      const { data, error } = await supabase.rpc(actionName, {
  p_room_id: room.room_id,
  ...args,
});

if (error) throw error;

if (
  ["make_game_bet", "call_game_bet"].includes(actionName)
) {
  animateChipsToPot(game?.my_seat);
  playSound("chip");
}

if (actionName === "fold_game_player") {
  playSound("fold");
}

await refreshGame();

      return data;
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function makeBet() {
    const amount = Number(betAmount);

    if (!Number.isInteger(amount) || amount <= 0) {
      setError("Укажи корректную сумму ставки");
      return;
    }

    await performAction("make_game_bet", {
      p_amount: amount,
    });
  }
  async function startHod() {
  await performAction("start_hod", {
    p_multiplier: hodMultiplier,
  });
}

async function continueHod() {
  await performAction("continue_hod");
}
async function seeAndCall() {
  await performAction("see_and_call");
}
async function declineHod() {
  await performAction("decline_hod");
}
async function joinSwara() {
  await performAction("join_swara");
}

  async function callBet() {
    await performAction("call_game_bet");
  }

  async function foldPlayer() {
    await performAction("fold_game_player");
  }

  async function finishHand() {
    if (!room?.room_id || loading) return;

    try {
      const { error } = await supabase.rpc("finish_game_hand", {
        p_room_id: room.room_id,
      });

      if (error) {
        // Другой игрок мог завершить раздачу одновременно.
        if (!error.message.toLowerCase().includes("заверш")) {
          console.error(error.message);
        }
      }

      await refreshGame();
    } catch (err) {
      console.error(err);
    }
  }

  async function nextHand() {
  if (!room?.room_id || loading) return;

  try {
    const { error } = await supabase.rpc("start_next_game_hand", {
      p_room_id: room.room_id,
    });

    if (error) throw error;

    await refreshGame();
  } catch (err) {
    console.error(err.message);
  }
}

  useEffect(() => {
    if (screen !== "lobby" || !room?.room_id) return;

    let active = true;

    async function check() {
      const { data, error } = await supabase.rpc("get_room_lobby", {
        p_room_id: room.room_id,
      });

      if (!active) return;

      if (error) {
        setError(error.message);
        return;
      }

      setLobby(data);

      if (data.status === "playing") {
        const { data: gameData, error: gameError } =
          await supabase.rpc("get_my_game_state", {
            p_room_id: room.room_id,
          });

        if (!active) return;

        if (gameError) {
          setError(gameError.message);
          return;
        }

        setGame(gameData);
        setScreen("game");
      }
    }

    check();

    const timer = window.setInterval(check, 2000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [screen, room]);

  useEffect(() => {
  if (screen !== "game" || !room?.room_id) return;

  let active = true;
  let finishing = false;
  let startingNext = false;
  let nextHandTimer = null;
  let previousPlayerBets = null;

  async function checkGame() {
    if (!active || finishing || startingNext) return;

    // Проверяем, не пришло ли время повысить отметку.
    const { error: anteError } = await supabase.rpc("check_ante_increase", {
      p_room_id: room.room_id,
    });

    if (!active) return;

    if (anteError) {
      setError(anteError.message);
      return;
    }

    const { data, error } = await supabase.rpc("get_my_game_state", {
      p_room_id: room.room_id,
    });

    if (!active) return;

    if (error) {
      setError(error.message);
      return;
    }

    if (!active) return;

    if (error) {
      setError(error.message);
      return;
    }

        if (
      data.game_phase === "blind_start" &&
      data.blind_deadline &&
      Date.now() >= new Date(data.blind_deadline).getTime()
    ) {
      const { error: resolveError } = await supabase.rpc(
        "resolve_blind_start",
        { p_room_id: room.room_id }
      );

      if (!active) return;

      if (resolveError) {
        setError(resolveError.message);
        return;
      }

      const { data: updatedData, error: updatedError } =
        await supabase.rpc("get_my_game_state", {
          p_room_id: room.room_id,
        });

      if (!active) return;

      if (updatedError) {
        setError(updatedError.message);
        return;
      }

      setGame(updatedData);
      return;
    }

    const currentBets = new Map(
  (data.players || []).map((player) => [
    Number(player.seat),
    Number(player.current_round_bet || 0),
  ])
);

if (previousPlayerBets !== null) {
  for (const player of data.players || []) {
    const seat = Number(player.seat);

    const previous = previousPlayerBets.get(seat) || 0;
    const current = currentBets.get(seat) || 0;

    if (
      seat !== Number(data.my_seat) &&
      current > previous &&
      player.is_active &&
      !player.has_folded
    ) {
      animateChipsToPot(seat);
      playSound("chip");
    }
  }
}

previousPlayerBets = currentBets;

setGame(data);

    if (
      data.current_turn_seat === null &&
      data.hand_paid === false
    ) {
      finishing = true;

      const { error: finishError } = await supabase.rpc(
        "finish_game_hand",
        { p_room_id: room.room_id }
      );

      if (finishError) {
        console.error(finishError.message);
      }

      if (!active) return;

      const { data: updatedGame } = await supabase.rpc(
        "get_my_game_state",
        { p_room_id: room.room_id }
      );

      if (updatedGame && active) {
        setGame(updatedGame);
      }

      finishing = false;
      return;
    }
if (
  data.hand_paid === true &&
  data.status === "playing" &&
  data.game_state?.phase === "swara_registration" &&
  data.game_state?.result?.join_deadline
) {
  if (nextHandTimer !== null) return;

  const deadline = new Date(
    data.game_state.result.join_deadline
  ).getTime();

  const delay = Math.max(0, deadline - Date.now());

  nextHandTimer = window.setTimeout(async () => {
    nextHandTimer = null;

    if (!active || startingNext) return;

    startingNext = true;

    try {
      const { error: swaraError } = await supabase.rpc(
        "start_swara_hand",
        { p_room_id: room.room_id }
      );

      const { data: nextGame, error: refreshError } =
        await supabase.rpc("get_my_game_state", {
          p_room_id: room.room_id,
        });

      if (refreshError) throw refreshError;

      if (nextGame && active) {
        setGame(nextGame);
      }

      // Возможно, другой игрок уже успел запустить свару.
      if (
        swaraError &&
        nextGame?.game_state?.phase === "swara_registration"
      ) {
        console.error(swaraError.message);
      }
    } catch (err) {
      console.error("Ошибка запуска свары:", err.message);
    } finally {
      startingNext = false;
    }
  }, delay);
}
    if (
  data.hand_paid === true &&
  data.status === "playing" &&
  data.game_state?.result?.phase !== "swara"
) {
  const showdownPlayerCount = (data.players || []).filter(
  (player) => player.is_active && !player.has_folded
).length;

const revealIntervalMs = 1500;
const pauseAfterShowdownMs = 6000;

const nextHandDelay =
  Math.max(0, showdownPlayerCount - 1) * revealIntervalMs +
  pauseAfterShowdownMs;
  if (nextHandTimer !== null) return;

  nextHandTimer = window.setTimeout(async () => {
    nextHandTimer = null;

    if (!active || startingNext) return;

    startingNext = true;

    try {
      const { error: nextError } = await supabase.rpc(
        "start_next_game_hand",
        { p_room_id: room.room_id }
      );

      if (
        nextError &&
        !nextError.message.includes("предыдущую")
      ) {
        console.error("Ошибка следующей раздачи:", nextError.message);
      }

      if (!active) return;

      const { data: nextGame, error: refreshError } =
        await supabase.rpc("get_my_game_state", {
          p_room_id: room.room_id,
        });

      if (refreshError) {
        console.error(refreshError.message);
        return;
      }

      if (nextGame && active) {
        setGame(nextGame);
      }
    } catch (err) {
      console.error(err.message);
    } finally {
      startingNext = false;
    }
  }, nextHandDelay);
}
  }

  checkGame();

  const timer = window.setInterval(checkGame, 2000);

  return () => {
    active = false;
    window.clearInterval(timer);
    if (nextHandTimer) window.clearTimeout(nextHandTimer);
  };
}, [screen, room]);
useEffect(() => {
  const timer = window.setInterval(() => {
    setAnteTimerNow(Date.now());
  }, 1000);

  return () => window.clearInterval(timer);
}, []);
function getBestHandCombinationIndexes(cards) {
  if (!Array.isArray(cards) || cards.length !== 3) {
    return [];
  }

  const ranks = ["7", "8", "9", "10", "J", "Q", "K", "A"];
  const suits = ["♠", "♥", "♦", "♣"];

  const values = {
    "7": 7,
    "8": 8,
    "9": 9,
    "10": 10,
    J: 10,
    Q: 10,
    K: 10,
    A: 11,
  };

  let bestScore = 0;
  let bestIndexes = [];

  for (const rank of ranks) {
    for (const suit of suits) {
      let suitCount = 0;
      let rankCount = 0;
      let suitSum = 0;
      let rankSum = 0;

      const suitIndexes = [];
      const rankIndexes = [];

      const targetCardExists = cards.some(
        (card) =>
          !card.is_joker &&
          card.rank === rank &&
          card.suit === suit
      );

      cards.forEach((card, index) => {
        if (card.is_joker) {
          if (!targetCardExists) {
            const value = values[rank];

            suitCount++;
            rankCount++;
            suitSum += value;
            rankSum += value;

            suitIndexes.push(index);
            rankIndexes.push(index);
          }
        } else {
          const value = Number(card.value ?? values[card.rank] ?? 0);

          if (card.suit === suit) {
            suitCount++;
            suitSum += value;
            suitIndexes.push(index);
          }

          if (card.rank === rank) {
            rankCount++;
            rankSum += value;
            rankIndexes.push(index);
          }
        }
      });

      // Комбинация одной масти
      if (suitCount >= 2 && suitSum > bestScore) {
        bestScore = suitSum;
        bestIndexes = [...suitIndexes];
      }

      // Три семёрки
      let combinationScore = 0;

      if (rank === "7" && rankCount === 3) {
        combinationScore = 34;
      } else if (
        (rank === "A" && rankCount === 2) ||
        rankCount === 3
      ) {
        combinationScore = rankSum;
      }

      if (combinationScore > bestScore) {
        bestScore = combinationScore;
        bestIndexes = [...rankIndexes];
      }
    }
  }

  return [...new Set(bestIndexes)];
}
  
function renderCard(card, index, isCombination = false) {
  const suit = card.suit;
  const color = SUITS[suit] || "black";

  return (
    <div
      className={`hand-card premium-card ${color} ${
        isCombination ? "combination-highlight" : ""
      }`}
      key={index}
    >
      <div className="card-inner">
        <div className="card-corner">
          <strong>{card.rank}</strong>
          <span>{suit}</span>
        </div>

        <div className="card-center">
          <span className="card-main-suit">{suit}</span>
        </div>

        <div className="card-corner bottom">
          <strong>{card.rank}</strong>
          <span>{suit}</span>
        </div>
      </div>
    </div>
  );
}


  const myTurn =
    game &&
    Number(game.current_turn_seat) === Number(game.my_seat);

  const myPlayer = game?.players?.find(
    (player) => Number(player.seat) === Number(game.my_seat)
  );

  const activePlayers =
    game?.players?.filter(
      (player) => player.is_active && !player.has_folded
    ) || [];
    const orderedTablePlayers = [...(game?.players || [])].sort(
  (a, b) => Number(a.seat) - Number(b.seat)
);
function getAvatarEmoji(avatarId) {
  const avatars = {
    avatar_1: "🦊",
    avatar_2: "🐺",
    avatar_3: "🦉",
    avatar_4: "🐯",
    avatar_5: "🦈",
    avatar_6: "🐻",
    avatar_7: "👑",
    avatar_8: "🎭",
    avatar_9: "🤖",
    avatar_10: "👻",
    avatar_11: "🏴‍☠️",
    avatar_12: "🃏",
  };

  return avatars[avatarId] || "🦊";
}
function getAvatarColor(nickname) {
  const hash = Array.from(String(nickname || "")).reduce(
    (acc, char) => (acc * 31 + char.charCodeAt(0)) >>> 0,
    7
  );

  return `avatar-color-${(hash % 8) + 1}`;
}

function getTablePosition(player) {
  const desktopLayouts = {
    2: [[50, 84], [50, 15]],
    3: [[50, 84], [25, 22], [75, 22]],
    4: [[50, 84], [20, 51], [50, 15], [80, 51]],
    5: [[50, 84], [21, 67], [26, 20], [74, 20], [79, 67]],
    6: [[50, 84], [21, 70], [19, 34], [50, 14], [81, 34], [79, 70]],
    7: [[50, 84], [21, 73], [18, 51], [27, 20], [73, 20], [82, 51], [79, 73]],
    8: [[50, 84], [22, 75], [18, 52], [24, 26], [50, 14], [76, 26], [82, 52], [78, 75]],
  };

  const mobileLayouts = {
    2: [[50, 86], [50, 14]],
    3: [[50, 86], [28, 23], [72, 23]],
    4: [[50, 86], [16, 50], [50, 14], [84, 50]],
    5: [[50, 86], [25, 69], [30, 22], [70, 22], [75, 69]],
    6: [[50, 86], [23, 70], [23, 35], [50, 13], [77, 35], [77, 70]],
    7: [[50, 86], [25, 74], [23, 51], [30, 22], [70, 22], [77, 51], [75, 74]],
    8: [[50, 86], [25, 75], [23, 51], [25, 27], [50, 13], [75, 27], [77, 51], [75, 75]],
  };

  const isMobile =
    typeof window !== "undefined" && window.innerWidth <= 600;

  const layouts = isMobile ? mobileLayouts : desktopLayouts;
  const count = orderedTablePlayers.length;

  if (count < 2 || count > 8) {
    return { left: "50%", top: "50%" };
  }

  const myIndex = orderedTablePlayers.findIndex(
    (p) => Number(p.seat) === Number(game.my_seat)
  );

  const playerIndex = orderedTablePlayers.findIndex(
    (p) => Number(p.seat) === Number(player.seat)
  );

  if (myIndex < 0 || playerIndex < 0) {
    return { left: "50%", top: "50%" };
  }

  const relativeIndex =
    (playerIndex - myIndex + count) % count;

  const [x, y] = layouts[count][relativeIndex];

  const seatWidth = isMobile
    ? 145
    : count >= 7
      ? 190
      : count >= 5
        ? 200
        : 210;

  return {
    left: `${x}%`,
    top: `${y}%`,
    "--seat-width": `${seatWidth}px`,
  };
}

  const handFinished = game?.hand_paid === true;
  const myPlayerScoreData = game?.players?.find(
  (player) => Number(player.seat) === Number(game?.my_seat)
);

const myHandScore = myPlayerScoreData?.score;

const myHandCombinationIndexes =
  getBestHandCombinationIndexes(game?.cards || []);

  const result = game?.game_state?.result;
  useEffect(() => {
  const roundNumber = game?.round_number;

  if (roundNumber == null) return;

  if (lastDealRoundRef.current === null) {
    lastDealRoundRef.current = roundNumber;
    return;
  }

  if (lastDealRoundRef.current !== roundNumber) {
    lastDealRoundRef.current = roundNumber;
    playSound("deal");
  }
}, [game?.round_number]);
useEffect(() => {
  const winnerSeat = result?.winner_seat;

const opponentsToReveal = (game?.players || []).filter(
  (player) =>
    player.is_active &&
    !player.has_folded &&
    Number(player.seat) !== Number(game?.my_seat)
);

const allOpponentsRevealed = opponentsToReveal.every(
  (player) =>
    revealedSeats.includes(Number(player.seat))
);

if (
  !handFinished ||
  result?.phase === "swara" ||
  winnerSeat == null ||
  !allOpponentsRevealed
) {
  return;
}

const animationKey =
  `${room?.room_id}:${game?.round_number}:${winnerSeat}`;

if (animatedPayoutRef.current === animationKey) {
  return;
}

animatedPayoutRef.current = animationKey;

const timer = window.setTimeout(() => {
  animatePotToWinner(winnerSeat);
  playSound("win");
}, 150);

return () => window.clearTimeout(timer);
}, [
  handFinished,
  result?.phase,
  result?.winner_seat,
  game?.round_number,
  game?.my_seat,
  room?.room_id,
  revealedSeats,
]);
  return (
    <div className="app">
      <header className="topbar">
        <div className="logo">
          <span className="logo-mark">T</span>
          <span>ТРЫНЬКА</span>
        </div>

        <div className="topbar-right">
  <button
    className="sound-toggle"
    onClick={toggleSound}
    type="button"
  >
    {soundEnabled ? "♫ ЗВУК ВКЛ" : "ЗВУК ВЫКЛ"}
  </button>
  <div className="sound-volume-control">
  <input
    type="range"
    min="0"
    max="100"
    step="5"
    value={soundVolume}
    onChange={(e) => setSoundVolume(Number(e.target.value))}
    aria-label="Громкость звука"
  />
  <span>{soundVolume}%</span>
</div>

  <span className="online-dot"></span>
  <span>ONLINE</span>
</div>
      </header>

      {screen === "home" && (
        <main className="home">
          <div className="hero">
            <div className="eyebrow">КАРТОЧНАЯ ИГРА · 2–8 ИГРОКОВ</div>

            <h1>
              ИГРАЙ.<br />
              <span>РИСКУЙ.</span><br />
              ПОБЕЖДАЙ.
            </h1>

            <p>
              Собери лучшую комбинацию, переиграй соперников
              и забери весь банк.
            </p>

            <div className="actions">
              <button className="primary-btn" onClick={() => {
                setError("");
                setScreen("create");
              }}>
                СОЗДАТЬ СТОЛ <span>↗</span>
              </button>

              <button className="secondary-btn" onClick={() => {
                setError("");
                setScreen("join");
              }}>
                ПРИСОЕДИНИТЬСЯ
              </button>
            </div>
          </div>

          <div className="playing-cards">
            <div className="playing-card card-one">A<span>♦</span></div>
            <div className="playing-card card-two">K<span>♠</span></div>
            <div className="playing-card card-three">7<span>♠</span></div>
          </div>

          <div className="bottom-info">
            <span>32 КАРТЫ</span>
            <span>·</span>
            <span>3 КАРТЫ НА РУКУ</span>
            <span>·</span>
            <span>ОДИН ПОБЕДИТЕЛЬ</span>
          </div>
        </main>
      )}

      {screen === "create" && (
        <main className="subpage">
          <button className="back-btn" onClick={() => setScreen("home")}>
            ← НАЗАД
          </button>

          <div className="setup-panel">
            <div className="eyebrow">НОВАЯ ИГРА</div>
            <h1>СОЗДАТЬ СТОЛ</h1>
            <p>Настрой стол и пригласи друзей по коду комнаты.</p>

            <label>ТВОЙ НИКНЕЙМ</label>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Например, Алекс"
              maxLength={20}
            />
            <label>ВЫБЕРИ СВОЙ АВАТАР</label>

<div className="avatar-picker">
  {[
    "avatar_1",
    "avatar_2",
    "avatar_3",
    "avatar_4",
    "avatar_5",
    "avatar_6",
    "avatar_7",
    "avatar_8",
    "avatar_9",
    "avatar_10",
    "avatar_11",
    "avatar_12",
  ].map((avatarId) => (
    <button
      key={avatarId}
      type="button"
      className={`avatar-option ${
        selectedAvatarId === avatarId ? "selected" : ""
      }`}
      onClick={() => setSelectedAvatarId(avatarId)}
      aria-label={`Выбрать ${avatarId}`}
      aria-pressed={selectedAvatarId === avatarId}
    >
      {getAvatarEmoji(avatarId)}
    </button>
  ))}
</div>

<div className="selected-avatar-label">
  Выбранный аватар: {getAvatarEmoji(selectedAvatarId)}
</div>

            <label>КОЛИЧЕСТВО ИГРОКОВ</label>
            <select
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
            >
              {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>{n} игроков</option>
              ))}
            </select>

            <label>НАЧАЛЬНЫЙ СТЕК</label>
            <select
              value={stack}
              onChange={(e) => setStack(Number(e.target.value))}
            >
              {[100, 500, 1000, 2000, 5000, 10000].map((n) => (
                <option key={n} value={n}>
                  {n.toLocaleString("ru-RU")}
                </option>
              ))}
            </select>

            <label>РАЗМЕР ОТМЕТКИ</label>
<select
  value={ante}
  onChange={(e) => setAnte(Number(e.target.value))}
>
  {[5, 10, 15, 20].map((n) => (
    <option key={n} value={n}>{n}%</option>
  ))}
</select>

<label>ПОВЫШЕНИЕ ОТМЕТКИ</label>
<select
  value={interval}
  onChange={(e) => setInterval(Number(e.target.value))}
>
  <option value={0}>НЕ ПОВЫШАТЬ</option>

  {[3, 5, 7, 10].map((n) => (
    <option key={n} value={n}>Каждые {n} минут</option>
  ))}
</select>

            {error && <div className="error-message">{error}</div>}

            <button
              className="primary-btn create-submit"
              onClick={createRoom}
              disabled={loading}
            >
              {loading ? "СОЗДАЁМ..." : "СОЗДАТЬ КОМНАТУ ↗"}
            </button>
          </div>
        </main>
      )}

      {screen === "join" && (
        <main className="subpage">
          <button className="back-btn" onClick={() => setScreen("home")}>
            ← НАЗАД
          </button>

          <div className="setup-panel">
            <div className="eyebrow">ВОЙТИ В ИГРУ</div>
            <h1>ПРИСОЕДИНИТЬСЯ</h1>
            <p>Введи код комнаты, который отправил тебе друг.</p>

            <label>ТВОЙ НИКНЕЙМ</label>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Твой никнейм"
              maxLength={20}
            />

            <label>КОД КОМНАТЫ</label>
            <input
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="Например, A1B2C3"
              maxLength={6}
            />
            <label>ВЫБЕРИ СВОЙ АВАТАР</label>

<div className="avatar-picker">
  {[
    "avatar_1",
    "avatar_2",
    "avatar_3",
    "avatar_4",
    "avatar_5",
    "avatar_6",
    "avatar_7",
    "avatar_8",
    "avatar_9",
    "avatar_10",
    "avatar_11",
    "avatar_12",
  ].map((avatarId) => (
    <button
      key={avatarId}
      type="button"
      className={`avatar-option ${
        selectedAvatarId === avatarId ? "selected" : ""
      }`}
      onClick={() => setSelectedAvatarId(avatarId)}
      aria-label={`Выбрать ${avatarId}`}
      aria-pressed={selectedAvatarId === avatarId}
    >
      {getAvatarEmoji(avatarId)}
    </button>
  ))}
</div>

<div className="selected-avatar-label">
  Выбранный аватар: {getAvatarEmoji(selectedAvatarId)}
</div>

            {error && <div className="error-message">{error}</div>}

            <button
              className="primary-btn create-submit"
              onClick={joinRoom}
              disabled={loading}
            >
              {loading ? "ПОДКЛЮЧАЕМСЯ..." : "ВОЙТИ В КОМНАТУ ↗"}
            </button>
          </div>
        </main>
      )}

      {screen === "lobby" && (
        <main className="subpage">
          <div className="lobby-panel">
            <div className="eyebrow">ИГРОВАЯ КОМНАТА</div>
            <h1>ОЖИДАНИЕ ИГРОКОВ</h1>

            <div className="lobby-code">
              <span>КОД КОМНАТЫ</span>
              <strong>{room?.code}</strong>
              <button
                className="secondary-btn"
                onClick={() => navigator.clipboard.writeText(room?.code || "")}
              >
                КОПИРОВАТЬ
              </button>
            </div>

            {error && <div className="error-message">{error}</div>}

            <div className="players-heading">
              <span>ИГРОКИ</span>
              <span>
                {lobby
                  ? `${lobby.players.length} / ${lobby.max_players}`
                  : "ЗАГРУЗКА..."}
              </span>
            </div>

            <div className="players-list">
              {lobby?.players.map((player) => (
                <div className="player-row" key={player.seat}>
                  <div className={`player-avatar ${getAvatarColor(player.nickname)}`}>
  {getAvatarEmoji(player.avatar_id)}
</div>
                  <div className="player-details">
                    <strong>{player.nickname}</strong>
                    <span>Место {player.seat}</span>
                  </div>
                  <strong className="player-balance">
                    {Number(player.balance).toLocaleString("ru-RU")}
                  </strong>
                </div>
              ))}
            </div>
            <button
  className="secondary-btn"
  onClick={leaveRoom}
  disabled={loading}
>
  ВЫЙТИ ИЗ КОМНАТЫ
</button>

            {lobby?.is_host && (
              <button
                className="primary-btn create-submit"
                onClick={startGame}
                disabled={loading || lobby.players.length < 2}
              >
                {loading ? "РАЗДАЁМ КАРТЫ..." : "НАЧАТЬ ИГРУ ↗"}
              </button>
            )}

            <div className="waiting-status">
              <span className="online-dot"></span>
              СТОЛ ОЖИДАЕТ ИГРОКОВ
            </div>

            <p className="lobby-hint">
              Отправь код друзьям. Когда все будут готовы, создатель сможет начать игру.
            </p>
          </div>
        </main>
      )}

      {screen === "game" && (
        <main className="subpage">
          <div className="game-panel">
            <div className="eyebrow">
              ТРЫНЬКА · КОМНАТА {room?.code}
            </div>

            <h1>ИГРА НАЧАЛАСЬ</h1>
            <button
  className="secondary-btn"
  onClick={leaveRoom}
  disabled={loading}
>
  ВЫЙТИ ИЗ ИГРЫ
</button>

            <div className="game-pot">
              <span>ТЕКУЩИЙ БАНК</span>
              <strong>
                {Number(game?.pot || 0).toLocaleString("ru-RU")}
              </strong>
            </div>

            <div className="game-info">
              <div>
                <span>РАЗДАЧА</span>
                <strong>{game?.round_number || 1}</strong>
              </div>
              <div>
  <span>ОТМЕТКА</span>
  <strong>{game?.current_ante || 0}</strong>

  {anteTimerText !== null && (
    <small className="ante-countdown">
      ↑ {anteTimerText}
    </small>
  )}
</div>
              <div>
                <span>ТЕКУЩАЯ СТАВКА</span>
                <strong>{game?.current_bet || 0}</strong>
              </div>
            </div>

            
<div className="game-table poker-table">
  <div className="game-table-label">
    TRYNKA · PRIVATE TABLE
  </div>

  <div className="table-center">
  <span className="table-center-kicker">ТЕКУЩИЙ БАНК</span>

 <div className="pot-chip-stacks premium-pot-stacks">
  {Number(game?.pot || 0) > 0 && (
    <>
      {[
        { color: "green", count: 4 },
        { color: "red", count: 3 },
        { color: "gold", count: 5 },
      ].map((stack) => (
        <div
          className={`premium-chip-stack ${stack.color}`}
          key={stack.color}
        >
          {Array.from({ length: stack.count }, (_, i) => (
            <span className="premium-pot-chip" key={i} />
          ))}
        </div>
      ))}
    </>
  )}
</div>

  <strong>
    {Number(game?.pot || 0).toLocaleString("ru-RU")}
  </strong>

  <span className="table-center-caption">ФИШЕК</span>
</div>
{chipFlights.map((flight) => (
  <span
    key={flight.id}
    className="chip-flight"
    style={{
      left: flight.x,
      top: flight.y,
      "--chip-dx": `${flight.dx}px`,
      "--chip-dy": `${flight.dy}px`,
      animationDelay: `${flight.delay}ms`,
    }}
  />
))}
  {orderedTablePlayers.map((player) => {
    const isMe =
      Number(player.seat) === Number(game.my_seat);

    const isCurrent =
      Number(player.seat) === Number(game.current_turn_seat);
      const isShowdown = [
  "finished",
  "swara_registration"
].includes(game?.game_phase);

const playerCombinationIndexes =
  isShowdown && Array.isArray(player.cards)
    ? getBestHandCombinationIndexes(player.cards)
    : [];

    const position = getTablePosition(player);
    const count = orderedTablePlayers.length;

const myIndex = orderedTablePlayers.findIndex(
  (p) => Number(p.seat) === Number(game.my_seat)
);

const playerIndex = orderedTablePlayers.findIndex(
  (p) => Number(p.seat) === Number(player.seat)
);

const relativeIndex =
  (playerIndex - myIndex + count) % count;

const isTopSeat =
  count > 1 &&
  count % 2 === 0 &&
  relativeIndex === count / 2;

    return (
      <div
        key={player.seat}
        data-seat={player.seat}
        style={position}
        className={`opponent-seat
          ${isTopSeat ? "is-top-seat" : ""}
          ${isMe ? "is-me" : ""}
          ${isCurrent ? "is-current" : ""}
          ${player.has_folded ? "is-folded" : ""}
          ${!player.is_active ? "is-inactive" : ""}
        `}
      >
        <div className="opponent-main-row">

  <div className="opponent-identity">
    <div className={`opponent-avatar ${getAvatarColor(player.nickname)}`}>
      {getAvatarEmoji(player.avatar_id)}
    </div>

    <div className="opponent-info">
      <strong className="opponent-name">
        {player.nickname}
        {isMe ? " (Вы)" : ""}
      </strong>

      {isCurrent && player.is_active && !player.has_folded && (
        <div className="current-turn-badge">ХОД</div>
      )}

      {player.has_folded && (
        <div className="opponent-status">СБРОСИЛ</div>
      )}
    </div>
  </div>

  {!isMe && player.is_active && !player.has_folded && (
  <div className={`opponent-cards ${
    isShowdown && revealedSeats.includes(Number(player.seat))
      ? "showdown-cards"
      : ""
  }`}>

    {isShowdown && revealedSeats.includes(Number(player.seat)) ? (
      Array.isArray(player.cards)
        ? player.cards.map((card, index) =>
            renderCard(
              card,
              index,
              playerCombinationIndexes.includes(index)
            )
          )
        : null
    ) : (
      [0, 1, 2].map((index) => (
        <span className="opponent-card-back" key={index} />
      ))
    )}

  </div>
)}

{isShowdown &&
  revealedSeats.includes(Number(player.seat)) &&
  !isMe &&
  !player.has_folded &&
  player.score != null && (
    <div className="opponent-score">
      {player.score} ОЧКОВ
    </div>
  )}

</div>

<div className="opponent-footer">
  <div className="opponent-stack">
    <strong>
      {Number(player.balance).toLocaleString("ru-RU")}
    </strong>
    <span>ФИШЕК</span>
  </div>

  <div className="player-chip-stacks" aria-hidden="true">
    <div className="player-chip-pile green">
      {[1, 2, 3].map((n) => <span key={n} />)}
    </div>

    <div className="player-chip-pile red">
      {[1, 2].map((n) => <span key={n} />)}
    </div>

    <div className="player-chip-pile gold">
      {[1, 2, 3].map((n) => <span key={n} />)}
    </div>
  </div>
</div>
      </div>
    );
  })}
</div>


<div className="game-bottom-layout">
  <div className="my-cards-panel">
    <h2>
      {game?.game_phase === "blind_start" ||
      game?.game_phase === "hod"
        ? "ТВОИ КАРТЫ ЗАКРЫТЫ"
        : "ТВОИ КАРТЫ"}
    </h2>

    <div className="my-hand">
  {game?.game_phase === "blind_start" ||
  game?.game_phase === "hod" ? (
    <div className="hidden-cards">
      <span>?</span>
      <span>?</span>
      <span>?</span>
    </div>
  ) : (
    <>
      {game?.cards?.map((card, index) =>
        renderCard(
          card,
          index,
          myHandCombinationIndexes.includes(index)
        )
      )}

      {myHandScore != null && (
        <div className="my-hand-score">
          <span>ТВОИ ОЧКИ</span>
          <strong>{myHandScore}</strong>
        </div>
      )}
    </>
  )}
</div>

    <div className="my-balance">
      ТВОЙ БАЛАНС:{" "}
      <strong>
        {Number(game?.balance || 0).toLocaleString("ru-RU")}
      </strong>
    </div>
  </div>

  <div className="game-actions-panel">
    {handFinished ? (
      result?.phase === "swara" ? (
        <div className="game-result swara-result">
          <h2>СВАРА</h2>

          <div className="swara-pot">
            <span>ТЕКУЩИЙ БАНК</span>
            <strong>
              {Number(game?.pot || 0).toLocaleString("ru-RU")}
            </strong>
          </div>

          <div className="bet-info">
            Повторная раздача через:
            <strong> {swaraSeconds} сек.</strong>
          </div>

          <div className="bet-info">
            Стоимость вступления:
            <strong>
              {" "}
              {Number(result?.entry_fee || 0).toLocaleString("ru-RU")}
            </strong>
          </div>

          <h3>РЕЗУЛЬТАТЫ ИГРОКОВ</h3>

          <div className="swara-scores">
            {(result?.scores || []).map((item) => {
              const player = game?.players?.find(
                (p) => Number(p.seat) === Number(item.seat)
              );

              return (
                <div className="swara-player-row" key={item.seat}>
                  <strong>
                    {player?.nickname || `Игрок ${item.seat}`}
                  </strong>

                  <span>
                    {item.score} очков
                    {item.winner ? " · СВАРА" : ""}
                  </span>
                </div>
              );
            })}
          </div>

          {(result?.winner_seats || []).some(
            (seat) => Number(seat) === Number(game?.my_seat)
          ) ? (
            <div className="bet-info">
              Вы автоматически участвуете в сваре.
            </div>
          ) : (result?.joined_seats || []).some(
            (seat) => Number(seat) === Number(game?.my_seat)
          ) ? (
            <div className="bet-info">
              Вы уже присоединились к сваре.
            </div>
          ) : swaraSeconds > 0 ? (
            <button
              className="primary-btn create-submit"
              onClick={joinSwara}
              disabled={
                loading ||
                Number(game?.balance || 0) <
                  Number(result?.entry_fee || 0)
              }
            >
              {loading
                ? "ПРИСОЕДИНЯЕМСЯ..."
                : `ВСТУПИТЬ В СВАРУ · ${Number(
                    result?.entry_fee || 0
                  ).toLocaleString("ru-RU")}`}
            </button>
          ) : (
            <div className="bet-info">
              Регистрация завершена. Начинается повторная раздача.
            </div>
          )}
        </div>
      ) : (
        <div className="game-result">
          <h2>РАЗДАЧА ЗАВЕРШЕНА</h2>

          {result?.winner_seat &&
  (game?.players || [])
    .filter(
      (player) =>
        player.is_active &&
        !player.has_folded &&
        Number(player.seat) !== Number(game?.my_seat)
    )
    .every((player) =>
      revealedSeats.includes(Number(player.seat))
    ) && (
      <p>Победитель: место {result.winner_seat}</p>
    )}

          <p>
  Следующая раздача начнётся автоматически после просмотра результатов.
</p>
        </div>
      )
    ) : (
      <>
        <div className="game-status">
          <span className="online-dot"></span>
          {myTurn
            ? "ТВОЙ ХОД"
            : `ХОД ИГРОКА № ${game?.current_turn_seat ?? "—"}`}
        </div>

        {myTurn && (
          <div
            className={`game-controls ${
              game?.game_phase === "hod" ||
              game?.game_phase === "blind_start"
                ? "hod-controls"
                : "betting-controls"
            }`}
          >
            {game?.game_phase === "blind_start" ? (
              <>
                <div className="bet-info">
                  <strong>НАЧАЛО РАЗДАЧИ</strong>
                  <br />
                  Все карты закрыты.
                  <br />
                  Начни ХОДУ за:
                  <strong> {blindSeconds} сек.</strong>
                </div>

                <label>МНОЖИТЕЛЬ ХОДУ</label>

                <div className="hod-multipliers">
                  {[1, 2, 3, 4, 5].map((multiplier) => (
                    <button
                      key={multiplier}
                      type="button"
                      className={
                        hodMultiplier === multiplier
                          ? "primary-btn"
                          : "secondary-btn"
                      }
                      onClick={() => setHodMultiplier(multiplier)}
                      disabled={loading || blindSeconds <= 0}
                    >
                      x{multiplier}
                    </button>
                  ))}
                </div>

                <button
                  className="primary-btn"
                  onClick={startHod}
                  disabled={loading || blindSeconds <= 0}
                >
                  НАЧАТЬ ХОДУ
                </button>

                <button
                  className="secondary-btn"
                  onClick={declineHod}
                  disabled={loading || blindSeconds <= 0}
                >
                  НЕ ДАВАТЬ ХОДУ
                </button>
              </>
            ) : game?.game_phase === "hod" ? (
              <>
                <div className="bet-info">
                  <strong>ХОДУ · x{game.hod_level}</strong>
                  <br />
                  Текущая цель: {game.hod_target}
                  <br />
                  <span>Карты закрыты</span>
                </div>

                <div className="hod-actions">
                  <button
                    className="primary-btn"
                    onClick={continueHod}
                    disabled={loading}
                  >
                    ПРОДОЛЖИТЬ
                  </button>

                  <button
                    className="secondary-btn"
                    onClick={seeAndCall}
                    disabled={loading}
                  >
                    ОТКРЫТЬ КАРТЫ
                  </button>
                </div>
              </>
            ) : game?.game_phase === "betting" ? (
              <>
                {Number(game?.current_bet || 0) > 0 ? (
                  <>
                    <div className="bet-info">
                      Текущая ставка:{" "}
                      <strong>{game.current_bet}</strong>
                    </div>

                    <button
                      className="primary-btn"
                      onClick={callBet}
                      disabled={loading}
                    >
                      КОЛЛ
                    </button>

                    <label>ПОВЫСИТЬ ДО</label>

                    <input
                      type="number"
                      min={Number(game.current_bet) + Number(game.current_ante)}
                      max={Number(game.current_ante) * 10}
                      step={Number(game.current_ante)}
                      value={betAmount}
                      onChange={(e) => setBetAmount(e.target.value)}
                    />

                    <button
                      className="secondary-btn"
                      onClick={makeBet}
                      disabled={loading}
                    >
                      ПОВЫСИТЬ СТАВКУ
                    </button>
                  </>
                ) : (
                  <>
                    <div className="bet-info">
                      ОБЫЧНАЯ ИГРА
                      <br />
                      Карты открыты. Сделай свою ставку.
                    </div>

                    <label>РАЗМЕР СТАВКИ</label>

                    <input
                      type="number"
                      min={Number(game?.current_ante || 1)}
                      max={Number(game?.current_ante || 1) * 10}
                      step={Number(game?.current_ante || 1)}
                      value={betAmount}
                      onChange={(e) => setBetAmount(e.target.value)}
                    />

                    <button
                      className="primary-btn"
                      onClick={makeBet}
                      disabled={loading}
                    >
                      ПОСТАВИТЬ
                    </button>
                  </>
                )}

                <button
                  className="secondary-btn"
                  onClick={foldPlayer}
                  disabled={loading}
                >
                  СБРОСИТЬ КАРТЫ
                </button>
              </>
            ) : null}
          </div>
        )}
      </>
    )}
  </div>
</div>
</div>
</main>
)}
</div>
);
}
