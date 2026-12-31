import { useState } from 'react';
import { ArrowRight, BookOpen, Cpu, LogIn, LogOut, Plus, Search, Users } from 'lucide-react';
import {
  getAllCardCatalog,
  OpenRoomSummary,
} from '../../shared/types.ts';
import { CardVisual } from './CardVisual.tsx';

const HERO_SPREAD_SRC = '/src/assets/images/hero_deck_spread_1798658244246.jpg';

export interface AuthUserSummary {
  uid: string;
  displayName: string | null;
}

interface LobbyViewProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  authUser: AuthUserSummary | null;
  authReady: boolean;
  authLoading: boolean;
  busyAction: boolean;
  openRooms: OpenRoomSummary[];
  initialRoomCode: string;
  onSignIn: () => void;
  onSignOut: () => void;
  onCreateRoom: (maxPlayers: 2 | 3 | 4, isPrivate: boolean, autoPlayEnabled: boolean) => void;
  onJoinRoom: (roomCode: string) => void;
  onQuickMatch: (maxPlayers: 0 | 2 | 3 | 4) => void;
  onStartPractice: (botCount: 1 | 2 | 3, autoPlayEnabled: boolean) => void;
  onOpenRules: () => void;
}

type LobbyTab = 'create' | 'join' | 'match' | 'cpu';

export function LobbyView({
  playerName,
  onPlayerNameChange,
  authUser,
  authReady,
  authLoading,
  busyAction,
  openRooms,
  initialRoomCode,
  onSignIn,
  onSignOut,
  onCreateRoom,
  onJoinRoom,
  onQuickMatch,
  onStartPractice,
  onOpenRules,
}: LobbyViewProps) {
  const [tab, setTab] = useState<LobbyTab>(initialRoomCode ? 'join' : 'create');
  const [roomSize, setRoomSize] = useState<2 | 3 | 4>(4);
  const [cpuSeats, setCpuSeats] = useState<2 | 3 | 4>(4);
  const [isPrivate, setIsPrivate] = useState(true);
  const [autoPlayEnabled, setAutoPlayEnabled] = useState(false);
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [matchPref, setMatchPref] = useState<0 | 2 | 3 | 4>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const catalog = getAllCardCatalog();
  const valueCatalog = catalog.filter((c) => c.kind === 'value');
  const specialCatalog = catalog.filter((c) => c.kind !== 'value');

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (clean.length >= 4) onJoinRoom(clean);
  };

  return (
    <div className="min-h-screen bg-[#0D221D] text-[#F7F4EC] flex flex-col">
      {/* Top Bar Contract: exactly 3 zones */}
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8 border-b border-[#F7F4EC]/10">
        <a
          href="#inicio"
          className="font-display text-xl font-bold tracking-tight text-[#F7F4EC] whitespace-nowrap shrink-0"
        >
          Vértice
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#F7F4EC]/75">
          <button
            type="button"
            onClick={onOpenRules}
            className="hover:text-[#F7F4EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reglas
          </button>
          <a
            href="#baraja"
            className="hover:text-[#F7F4EC] transition-colors whitespace-nowrap shrink-0"
          >
            La baraja
          </a>
          <a
            href="#mesas"
            className="hover:text-[#F7F4EC] transition-colors whitespace-nowrap shrink-0"
          >
            Mesas abiertas
          </a>
        </nav>

        <button
          type="button"
          onClick={() => {
            setTab('cpu');
            document.getElementById('play-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }}
          className="px-4 py-2 rounded-lg bg-[#C69C4E] text-[#0F2621] text-xs font-semibold hover:bg-[#DEC07D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Práctica CPU
        </button>
      </header>

      {/* Hero Split */}
      <section
        id="inicio"
        className="w-full max-w-6xl mx-auto px-6 pt-10 pb-14 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch"
      >
        <div className="lg:col-span-6 flex flex-col justify-center">
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.06] text-[#F7F4EC] text-balance">
            Cartas rápidas, lectura fina y riesgo en cada tiro.
          </h1>
          <p className="mt-4 text-base text-[#F7F4EC]/72 leading-relaxed max-w-xl">
            Juega en tiempo real con amigos en salas privadas de 2 a 4 asientos o entra a una mesa
            pública. 68 cartas geométricas, reglas directas y partidas ágiles.
          </p>

          {/* Compact real-time lobby metadata */}
          <div className="mt-5 flex flex-wrap items-center gap-2.5 text-xs text-[#F7F4EC]/60">
            {!authReady ? (
              <span>Verificando sesión...</span>
            ) : authUser ? (
              <>
                <span className="text-[#DEC07D]">
                  Conectado como {authUser.displayName || playerName || 'Jugador'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {openRooms.length} {openRooms.length === 1 ? 'mesa abierta' : 'mesas abiertas'}
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 text-[#F7F4EC]/65 hover:text-[#F7F4EC] underline underline-offset-2 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  Salir
                </button>
              </>
            ) : (
              <>
                <span>Multijugador en línea con Google</span>
                <span aria-hidden="true">·</span>
                <span>vs. CPU sin registro</span>
              </>
            )}
          </div>

          {/* Primary Play Panel */}
          <div
            id="play-panel"
            className="mt-7 rounded-xl bg-[#122E27] border border-[#C69C4E]/28 p-5 sm:p-6 shadow-xl"
          >
            <label className="block text-xs font-medium text-[#DEC07D] mb-2" htmlFor="player-name">
              Tu nombre en la mesa
            </label>
            <input
              id="player-name"
              type="text"
              maxLength={18}
              value={playerName}
              onChange={(e) => onPlayerNameChange(e.target.value)}
              placeholder="Ej. Valeria"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1E1A] border border-[#F7F4EC]/15 text-sm text-[#F7F4EC] placeholder:text-[#F7F4EC]/35 focus:outline-none focus:border-[#C69C4E]"
            />

            {/* Segmented Mode Tabs */}
            <div className="mt-5 grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0B1E1A]">
              {(
                [
                  { id: 'create', label: 'Crear' },
                  { id: 'join', label: 'Unirse' },
                  { id: 'match', label: 'Buscar' },
                  { id: 'cpu', label: 'vs. CPU' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`py-2 px-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    tab === item.id
                      ? 'bg-[#1A4238] text-[#F7F4EC] shadow-sm'
                      : 'text-[#F7F4EC]/60 hover:text-[#F7F4EC]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab !== 'cpu' && !authUser && (
              <div className="mt-5 space-y-4">
                <p className="text-xs text-[#F7F4EC]/75 leading-relaxed">
                  {tab === 'join' && initialRoomCode
                    ? `Inicia sesión con Google para entrar a la sala ${initialRoomCode}.`
                    : 'Inicia sesión con Google para crear salas privadas, abrir mesas públicas o unirte a partidas en tiempo real.'}
                </p>
                <button
                  type="button"
                  disabled={!authReady || authLoading}
                  onClick={onSignIn}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#C69C4E] text-[#0F2621] font-semibold text-sm hover:bg-[#DEC07D] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  {authLoading ? 'Abriendo Google...' : 'Continuar con Google'}
                </button>
              </div>
            )}

            {tab === 'create' && authUser && (
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-[#F7F4EC]/75">Asientos</span>
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B1E1A]">
                    {([2, 3, 4] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRoomSize(n)}
                        className={`px-3.5 py-1.5 rounded-md font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                          roomSize === n
                            ? 'bg-[#C69C4E] text-[#0F2621]'
                            : 'text-[#F7F4EC]/65 hover:text-[#F7F4EC]'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-[#F7F4EC]/75">Visibilidad</span>
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B1E1A]">
                    <button
                      type="button"
                      onClick={() => setIsPrivate(true)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        isPrivate
                          ? 'bg-[#1A4238] text-[#F7F4EC]'
                          : 'text-[#F7F4EC]/60 hover:text-[#F7F4EC]'
                      }`}
                    >
                      Privada
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPrivate(false)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        !isPrivate
                          ? 'bg-[#1A4238] text-[#F7F4EC]'
                          : 'text-[#F7F4EC]/60 hover:text-[#F7F4EC]'
                      }`}
                    >
                      Pública
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <span className="text-xs text-[#F7F4EC]/75 block">Auto AFK (25s)</span>
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B1E1A]">
                    <button
                      type="button"
                      onClick={() => setAutoPlayEnabled(false)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        !autoPlayEnabled
                          ? 'bg-[#1A4238] text-[#F7F4EC]'
                          : 'text-[#F7F4EC]/60 hover:text-[#F7F4EC]'
                      }`}
                    >
                      Desactivado
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoPlayEnabled(true)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        autoPlayEnabled
                          ? 'bg-[#1A4238] text-[#F7F4EC]'
                          : 'text-[#F7F4EC]/60 hover:text-[#F7F4EC]'
                      }`}
                    >
                      Activo
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => onCreateRoom(roomSize, isPrivate, autoPlayEnabled)}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#C69C4E] text-[#0F2621] font-semibold text-sm hover:bg-[#DEC07D] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {busyAction ? 'Creando sala...' : `Crear sala de ${roomSize} jugadores`}
                </button>
              </div>
            )}

            {tab === 'join' && authUser && (
              <form onSubmit={handleJoinSubmit} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="room-code" className="block text-xs text-[#F7F4EC]/75 mb-1.5">
                    Código de sala (5 caracteres)
                  </label>
                  <input
                    id="room-code"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="EJ. V7K2M"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1E1A] border border-[#F7F4EC]/15 font-mono text-base tracking-[0.18em] uppercase text-[#F7F4EC] placeholder:text-[#F7F4EC]/30 focus:outline-none focus:border-[#C69C4E]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAction || joinCode.trim().length < 4}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#C69C4E] text-[#0F2621] font-semibold text-sm hover:bg-[#DEC07D] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {busyAction ? 'Entrando...' : 'Entrar a la mesa'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {tab === 'match' && authUser && (
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-[#F7F4EC]/75">Tamaño preferido</span>
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B1E1A]">
                    {(
                      [
                        { v: 0, label: 'Cualq.' },
                        { v: 2, label: '2' },
                        { v: 3, label: '3' },
                        { v: 4, label: '4' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() => setMatchPref(opt.v)}
                        className={`px-2.5 py-1.5 rounded-md font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                          matchPref === opt.v
                            ? 'bg-[#C69C4E] text-[#0F2621]'
                            : 'text-[#F7F4EC]/65 hover:text-[#F7F4EC]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => onQuickMatch(matchPref)}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#C69C4E] text-[#0F2621] font-semibold text-sm hover:bg-[#DEC07D] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  {busyAction ? 'Buscando mesa...' : 'Buscar mesa ahora'}
                </button>
              </div>
            )}

            {tab === 'cpu' && (
              <div className="mt-5 space-y-4">
                <p className="text-xs text-[#F7F4EC]/70 leading-relaxed">
                  Juega sin conexión contra bots locales en mesas de 2, 3 o 4 asientos con las mismas
                  reglas oficiales.
                </p>

                <div className="grid grid-cols-3 gap-2">
                  {([2, 3, 4] as const).map((seats) => {
                    const bots = seats - 1;
                    const active = cpuSeats === seats;
                    return (
                      <button
                        key={seats}
                        type="button"
                        onClick={() => setCpuSeats(seats)}
                        className={`py-2.5 px-2 rounded-lg border text-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1A4238] border-[#C69C4E] text-[#F7F4EC]'
                            : 'bg-[#0B1E1A] border-[#F7F4EC]/12 text-[#F7F4EC]/70 hover:text-[#F7F4EC] hover:border-[#F7F4EC]/25'
                        }`}
                      >
                        <div className="font-mono text-sm font-semibold tabular-nums">
                          {seats} jug.
                        </div>
                        <div className="text-[11px] text-[#DEC07D]/90 mt-0.5 tabular-nums">
                          {bots === 1 ? '1 CPU' : `${bots} CPU`}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-[#F7F4EC]/75">Auto AFK (25s)</span>
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B1E1A]">
                    <button
                      type="button"
                      onClick={() => setAutoPlayEnabled(false)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        !autoPlayEnabled
                          ? 'bg-[#1A4238] text-[#F7F4EC]'
                          : 'text-[#F7F4EC]/60 hover:text-[#F7F4EC]'
                      }`}
                    >
                      Desactivado
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoPlayEnabled(true)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        autoPlayEnabled
                          ? 'bg-[#1A4238] text-[#F7F4EC]'
                          : 'text-[#F7F4EC]/60 hover:text-[#F7F4EC]'
                      }`}
                    >
                      Activo
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onStartPractice((cpuSeats - 1) as 1 | 2 | 3, autoPlayEnabled)}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#C69C4E] text-[#0F2621] font-semibold text-sm hover:bg-[#DEC07D] transition-colors cursor-pointer"
                >
                  <Cpu className="w-4 h-4" />
                  Iniciar mesa de {cpuSeats} jugadores
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Hero Visual Panel */}
        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#C69C4E]/25 min-h-[300px] lg:min-h-full bg-[#13312A] shadow-2xl">
          {!heroImgFailed ? (
            <img
              src={HERO_SPREAD_SRC}
              alt="Cartas geométricas de Vértice desplegadas sobre tapete esmeralda"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full felt-surface flex items-center justify-center p-10">
              <div className="flex -space-x-6">
                <CardVisual card={{ id: 'h1', kind: 'value', value: 7, name: 'Astrolabio' }} size="lg" className="-rotate-12" />
                <CardVisual card={{ id: 'h2', kind: 'rule', rule: 'purga', name: 'Purga' }} size="lg" />
                <CardVisual card={{ id: 'h3', kind: 'colapso', name: 'Colapso' }} size="lg" className="rotate-12" />
              </div>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#091915]/85 via-transparent to-transparent pointer-events-none" />
          <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
            <div>
              <p className="font-display text-lg font-semibold text-[#F7F4EC]">
                68 cartas · 10 valores · 5 reglas · 8 Colapsos
              </p>
              <p className="text-xs text-[#F7F4EC]/75 mt-0.5">
                Intercambio inicial, cuartetos fantasma y sincronización en vivo.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenRules}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F2621]/85 border border-[#C69C4E]/45 text-xs font-medium text-[#DEC07D] hover:bg-[#194037] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Ver reglas
            </button>
          </div>
        </div>
      </section>

      {/* Open Public Rooms */}
      <section
        id="mesas"
        className="w-full max-w-6xl mx-auto px-6 py-10 border-t border-[#F7F4EC]/10"
      >
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight">
              Mesas públicas abiertas
            </h2>
            <p className="text-sm text-[#F7F4EC]/60 mt-1">
              Únete al instante a una sala en espera creada por otros jugadores.
            </p>
          </div>
        </div>

        {!authUser ? (
          <div className="rounded-xl border border-dashed border-[#F7F4EC]/15 bg-[#0F2621]/50 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-sm text-[#F7F4EC]/70">
              <Users className="w-5 h-5 text-[#DEC07D] shrink-0" />
              <span>Inicia sesión con Google para ver y unirte a mesas públicas en vivo.</span>
            </div>
            <button
              type="button"
              disabled={!authReady || authLoading}
              onClick={onSignIn}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1A4238] hover:bg-[#23574A] text-xs font-semibold text-[#F7F4EC] border border-[#C69C4E]/35 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-3.5 h-3.5" />
              Entrar con Google
            </button>
          </div>
        ) : openRooms.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#F7F4EC]/15 bg-[#0F2621]/50 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-sm text-[#F7F4EC]/70">
              <Users className="w-5 h-5 text-[#DEC07D] shrink-0" />
              <span>No hay mesas públicas esperando ahora mismo. Crea una nueva para que se unan.</span>
            </div>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => onCreateRoom(4, false, autoPlayEnabled)}
              className="px-4 py-2 rounded-lg bg-[#1A4238] hover:bg-[#23574A] text-xs font-semibold text-[#F7F4EC] border border-[#C69C4E]/35 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              Abrir mesa pública
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {openRooms.map((room) => (
              <div
                key={room.roomCode}
                className="rounded-xl bg-[#122E27] border border-[#F7F4EC]/12 p-5 flex items-center justify-between gap-4"
              >
                <div>
                  <div className="font-mono text-sm font-semibold text-[#DEC07D] tracking-wider tabular-nums">
                    {room.roomCode}
                  </div>
                  <div className="text-sm font-medium text-[#F7F4EC] mt-0.5">
                    Mesa de {room.hostName}
                  </div>
                  <div className="text-xs text-[#F7F4EC]/55 mt-1 font-mono tabular-nums">
                    {room.playerCount}/{room.maxPlayers} jugadores
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onJoinRoom(room.roomCode)}
                  className="px-3.5 py-2 rounded-lg bg-[#C69C4E] text-[#0F2621] text-xs font-semibold hover:bg-[#DEC07D] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Unirse
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Complete Rebranded Card Showcase */}
      <section
        id="baraja"
        className="w-full max-w-6xl mx-auto px-6 py-12 border-t border-[#F7F4EC]/10"
      >
        <div className="max-w-2xl mb-8">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
            La baraja de Vértice
          </h2>
          <p className="text-sm text-[#F7F4EC]/68 mt-2 leading-relaxed">
            Diez figuras numeradas (4 copias cada una), cinco cartas de regla (4 copias cada una) y
            ocho cartas de Colapso.
          </p>
        </div>

        <h3 className="text-xs font-mono text-[#DEC07D] mb-4">
          Cartas de valor · 40 en total (4 copias de cada figura)
        </h3>
        <div className="flex flex-wrap gap-3 sm:gap-4 mb-10">
          {valueCatalog.map((meta) => (
            <div key={meta.key} className="flex flex-col items-center gap-2">
              <CardVisual
                card={{
                  id: meta.key,
                  kind: 'value',
                  value: meta.value,
                  name: meta.name,
                }}
                size="md"
                title={meta.description}
              />
            </div>
          ))}
        </div>

        <h3 className="text-xs font-mono text-[#DEC07D] mb-4">
          Cartas de regla y ruptura · 28 en total
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {specialCatalog.map((meta) => (
            <div
              key={meta.key}
              className="flex items-start gap-4 p-4 rounded-xl bg-[#112A24] border border-[#F7F4EC]/10"
            >
              <CardVisual
                card={
                  meta.kind === 'colapso'
                    ? { id: meta.key, kind: 'colapso', name: meta.name }
                    : { id: meta.key, kind: 'rule', rule: meta.rule, name: meta.name }
                }
                size="sm"
              />
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-display font-semibold text-[#F7F4EC]">{meta.name}</span>
                  <span className="text-[11px] font-mono text-[#F7F4EC]/50 tabular-nums">
                    {meta.copies}×
                  </span>
                </div>
                <p className="text-xs text-[#F7F4EC]/70 mt-1 leading-relaxed">
                  {meta.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className="mt-auto w-full max-w-6xl mx-auto px-6 py-6 border-t border-[#F7F4EC]/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#F7F4EC]/50">
        <span>Vértice · Juego de cartas multijugador</span>
        <span>68 cartas · 2 a 4 jugadores en tiempo real</span>
      </footer>
    </div>
  );
}
