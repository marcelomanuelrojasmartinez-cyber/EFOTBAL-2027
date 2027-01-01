import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Plus, LogIn, Send, RefreshCw, Check } from 'lucide-react';
import { CLUBS, getClubById } from '../data/clubs';
import type {
  MatchConfig,
  MultiplayerChatMessage,
  MultiplayerLobbyRoom,
  NetMatchSnapshot,
  PlayerInputState,
} from '../game/types';
import { ClubCrest } from './ClubCrest';

interface MultiplayerLobbyProps {
  onBack: () => void;
  onStartOnlineMatch: (
    config: MatchConfig,
    sendInput: (input: PlayerInputState) => void,
    registerSnapshotHandler: (cb: (snap: NetMatchSnapshot) => void) => void,
  ) => void;
}

export function MultiplayerLobby({
  onBack,
  onStartOnlineMatch,
}: MultiplayerLobbyProps) {
  const wsRef = useRef<WebSocket | null>(null);
  const snapHandlerRef = useRef<((snap: NetMatchSnapshot) => void) | null>(null);
  const roleRef = useRef<'host' | 'guest' | null>(null);
  const matchStartedRef = useRef(false);

  const [connected, setConnected] = useState(false);
  const [playerName, setPlayerName] = useState('Entrenador');
  const [selectedClubId, setSelectedClubId] = useState('real-madrid');
  const [joinCode, setJoinCode] = useState('');
  const [openRooms, setOpenRooms] = useState<MultiplayerLobbyRoom[]>([]);
  const [room, setRoom] = useState<MultiplayerLobbyRoom | null>(null);
  const [role, setRole] = useState<'host' | 'guest' | null>(null);
  const [chat, setChat] = useState<MultiplayerChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchOpenRooms = useCallback(async () => {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return;
      const data = (await res.json()) as { rooms: MultiplayerLobbyRoom[] };
      setOpenRooms(data.rooms ?? []);
    } catch {
      // ignore offline error
    }
  }, []);

  useEffect(() => {
    void fetchOpenRooms();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        if (msg.type === 'room:joined') {
          const joinedRole = msg.role as 'host' | 'guest';
          roleRef.current = joinedRole;
          setRoom(msg.room as MultiplayerLobbyRoom);
          setRole(joinedRole);
          setChat((msg.chat as MultiplayerChatMessage[]) ?? []);
          setErrorMsg(null);
        } else if (msg.type === 'room:state') {
          setRoom(msg.room as MultiplayerLobbyRoom);
          setChat((msg.chat as MultiplayerChatMessage[]) ?? []);
        } else if (msg.type === 'room:error') {
          setErrorMsg(String(msg.message ?? 'Error de sala'));
        } else if (msg.type === 'room:closed') {
          roleRef.current = null;
          setRoom(null);
          setRole(null);
          setErrorMsg(String(msg.reason ?? 'La sala se cerró.'));
          void fetchOpenRooms();
        } else if (msg.type === 'match:start') {
          matchStartedRef.current = true;
          const homeClubId = String(msg.homeClubId);
          const awayClubId = String(msg.awayClubId);
          const roomCode = String(msg.roomCode);
          const currentRole = roleRef.current ?? 'host';
          onStartOnlineMatch(
            {
              homeClubId,
              awayClubId,
              durationMinutes: 4,
              difficulty: 'pro',
              timeOfDay: 'night',
              homeFormation: getClubById(homeClubId).formation,
              awayFormation: getClubById(awayClubId).formation,
              isMultiplayer: true,
              multiplayerRole: currentRole,
              roomCode,
            },
            (input) => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'match:input', input }));
              }
            },
            (cb) => {
              snapHandlerRef.current = cb;
            },
          );
        } else if (msg.type === 'match:snapshot') {
          snapHandlerRef.current?.(msg.snapshot as NetMatchSnapshot);
        }
      } catch {
        // ignore invalid message
      }
    };

    return () => {
      if (!matchStartedRef.current && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
    // Intentionally connect once on lobby mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = (payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const handleCreate = () => {
    setErrorMsg(null);
    send({ type: 'room:create', playerName, clubId: selectedClubId });
  };

  const handleJoin = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setErrorMsg('Introduce un código de sala válido.');
      return;
    }
    setErrorMsg(null);
    send({ type: 'room:join', code: clean, playerName, clubId: selectedClubId });
  };

  const handleChangeClub = (clubId: string) => {
    setSelectedClubId(clubId);
    if (room) send({ type: 'room:team', clubId });
  };

  const handleToggleReady = () => {
    if (!room || !role) return;
    const currentlyReady = role === 'host' ? room.hostReady : room.guestReady;
    send({ type: 'room:ready', ready: !currentlyReady });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
    send({ type: 'room:chat', text: chatDraft });
    setChatDraft('');
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#0b1117] text-[#f3f5f4]">
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-white/80 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </button>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide">
          Multijugador Online · 11 vs 11
        </h1>
        <div className="text-xs text-white/60">
          {connected ? 'Servidor conectado' : 'Conectando...'}
        </div>
      </header>

      {errorMsg && (
        <div className="px-6 py-2.5 bg-red-950/75 text-red-200 border-b border-red-500/30 text-sm">
          {errorMsg}
        </div>
      )}

      <main className="flex-1 min-h-0 overflow-y-auto scroll-sleek p-6">
        {!room ? (
          <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Create / Join Controls */}
            <div className="lg:col-span-6 p-6 rounded-2xl bg-[#111921] border border-white/10 space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold">Tu Perfil de Partido</h2>
                <p className="text-xs text-white/60 mt-1">
                  Crea una sala privada y comparte el código de 5 caracteres o únete a una partida abierta.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs text-white/70">
                  Tu Nombre
                  <input
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    maxLength={20}
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0b1117] border border-white/15 text-sm text-white"
                  />
                </label>
                <label className="text-xs text-white/70">
                  Tu Club
                  <select
                    value={selectedClubId}
                    onChange={(e) => handleChangeClub(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0b1117] border border-white/15 text-sm text-white"
                  >
                    {CLUBS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.rating})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                type="button"
                disabled={!connected}
                onClick={handleCreate}
                className="w-full py-3.5 rounded-xl bg-[#10b981] hover:bg-[#0ea372] disabled:opacity-50 text-[#051510] font-display text-2xl font-extrabold uppercase flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                Crear Sala Online
              </button>

              <div className="pt-3 border-t border-white/10">
                <label className="block text-xs text-white/70 mb-2">Unirse con código de sala</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Ej. K7P4M"
                    maxLength={6}
                    className="flex-1 px-3 py-2.5 rounded-lg bg-[#0b1117] border border-white/15 text-sm font-mono uppercase tracking-widest text-white"
                  />
                  <button
                    type="button"
                    disabled={!connected}
                    onClick={() => handleJoin(joinCode)}
                    className="px-5 py-2.5 rounded-lg bg-white/12 hover:bg-white/20 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    Entrar
                  </button>
                </div>
              </div>
            </div>

            {/* Active Open Rooms */}
            <div className="lg:col-span-6 p-6 rounded-2xl bg-[#111921] border border-white/10 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-2xl font-bold">Salas Activas</h2>
                <button
                  type="button"
                  onClick={() => void fetchOpenRooms()}
                  className="inline-flex items-center gap-1.5 text-xs text-white/70 hover:text-white cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Actualizar
                </button>
              </div>
              {openRooms.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-10 text-center text-white/55 text-sm">
                  No hay salas esperando rival ahora mismo. Crea una sala nueva para invitar a un amigo.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {openRooms.map((r) => {
                    const hc = getClubById(r.hostClubId);
                    return (
                      <div
                        key={r.code}
                        className="p-3.5 rounded-xl bg-[#0b1117] border border-white/10 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <ClubCrest club={hc} size={36} />
                          <div>
                            <div className="font-semibold text-sm">{r.hostName} · {hc.shortName}</div>
                            <div className="text-xs text-white/55 font-mono">Código {r.code}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleJoin(r.code)}
                          className="px-4 py-2 rounded-lg bg-[#10b981] text-[#051510] text-xs font-bold uppercase cursor-pointer"
                        >
                          Unirse
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Room Lobby State */}
            <div className="lg:col-span-7 p-6 rounded-2xl bg-[#111921] border border-white/10 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-white/55 uppercase">Código de Sala</div>
                  <div className="font-mono text-4xl font-bold tracking-[0.2em] text-[#10b981]" data-testid="room-code">
                    {room.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    send({ type: 'room:leave' });
                    setRoom(null);
                    setRole(null);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-semibold cursor-pointer"
                >
                  Salir de Sala
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#0b1117] border border-[#10b981]/50 text-center">
                  <div className="text-xs text-[#10b981] font-semibold uppercase mb-2">Local (Anfitrión)</div>
                  <ClubCrest club={getClubById(room.hostClubId)} size={56} className="mx-auto" />
                  <div className="font-display text-2xl font-bold mt-2">{getClubById(room.hostClubId).shortName}</div>
                  <div className="text-xs text-white/65">{room.hostName}</div>
                  <div className="mt-2 text-xs font-semibold text-white/80">
                    {room.hostReady ? 'Listo para jugar' : 'Esperando'}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#0b1117] border border-white/15 text-center">
                  <div className="text-xs text-[#f59e0b] font-semibold uppercase mb-2">Visitante</div>
                  {room.guestClubId ? (
                    <>
                      <ClubCrest club={getClubById(room.guestClubId)} size={56} className="mx-auto" />
                      <div className="font-display text-2xl font-bold mt-2">{getClubById(room.guestClubId).shortName}</div>
                      <div className="text-xs text-white/65">{room.guestName}</div>
                      <div className="mt-2 text-xs font-semibold text-white/80">
                        {room.guestReady ? 'Listo para jugar' : 'Esperando'}
                      </div>
                    </>
                  ) : (
                    <div className="py-10 text-sm text-white/50">Esperando rival...</div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={selectedClubId}
                  onChange={(e) => handleChangeClub(e.target.value)}
                  className="flex-1 px-3 py-2.5 rounded-lg bg-[#0b1117] border border-white/15 text-sm text-white"
                >
                  {CLUBS.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.rating})</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleToggleReady}
                  className="px-6 py-2.5 rounded-lg bg-[#10b981] hover:bg-[#0ea372] text-[#051510] font-display text-xl font-extrabold uppercase inline-flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-5 h-5" />
                  {(role === 'host' ? room.hostReady : room.guestReady) ? 'Listo ✓' : 'Estoy Listo'}
                </button>
              </div>
            </div>

            {/* Live Room Chat */}
            <div className="lg:col-span-5 p-5 rounded-2xl bg-[#111921] border border-white/10 flex flex-col h-[380px]">
              <h2 className="font-display text-xl font-bold mb-3">Chat de Sala</h2>
              <div className="flex-1 overflow-y-auto scroll-sleek space-y-2 pr-1 mb-3">
                {chat.length === 0 ? (
                  <p className="text-xs text-white/45">Sin mensajes todavía.</p>
                ) : (
                  chat.map((m) => (
                    <div key={m.id} className="text-sm bg-white/5 rounded-lg px-3 py-2">
                      <span className="font-semibold text-[#10b981] mr-2">{m.sender}:</span>
                      <span className="text-white/90">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleSendChat} className="flex gap-2">
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  maxLength={120}
                  placeholder="Escribe un mensaje..."
                  className="flex-1 px-3 py-2 rounded-lg bg-[#0b1117] border border-white/15 text-sm text-white"
                />
                <button
                  type="submit"
                  aria-label="Enviar mensaje"
                  className="px-3.5 py-2 rounded-lg bg-white/12 hover:bg-white/20 text-white cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
