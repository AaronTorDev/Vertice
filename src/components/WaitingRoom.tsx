import { useState } from 'react';
import { Check, Copy, LogOut, Play, Users } from 'lucide-react';
import type { PublicGameSnapshot } from '../../shared/types.ts';

interface WaitingRoomProps {
  snapshot: PublicGameSnapshot;
  myClientId: string;
  onStartGame: () => void;
  onLeave: () => void;
}

export function WaitingRoom({
  snapshot,
  myClientId,
  onStartGame,
  onLeave,
}: WaitingRoomProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const isHost = snapshot.hostId === myClientId;
  const canStart = isHost && snapshot.players.length >= 2;
  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${snapshot.roomCode}`;

  const copyText = (text: string, type: 'code' | 'link') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    if (type === 'code') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const seatSlots = Array.from({ length: snapshot.maxPlayers }, (_, idx) => {
    return snapshot.players.find((p) => p.seat === idx) ?? null;
  });

  return (
    <div className="min-h-screen felt-surface flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8 border-b border-[#F7F4EC]/10">
        <span className="font-display text-xl font-bold tracking-tight text-[#F7F4EC] whitespace-nowrap shrink-0">
          Vértice
        </span>
        <div className="text-xs text-[#F7F4EC]/65 flex items-center gap-2 whitespace-nowrap">
          <span>{snapshot.isPrivate ? 'Sala privada' : 'Mesa pública'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {snapshot.players.length}/{snapshot.maxPlayers} asientos
          </span>
          <span aria-hidden="true">·</span>
          <span>{snapshot.autoPlayEnabled ? 'Auto AFK 25s' : 'Sin auto AFK'}</span>
        </div>
        <button
          type="button"
          onClick={onLeave}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-[#F7F4EC]/85 bg-[#F7F4EC]/8 hover:bg-[#F7F4EC]/15 border border-[#F7F4EC]/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Salir
        </button>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-6 py-10 sm:py-14 flex flex-col items-center justify-center">
        <div className="w-full rounded-2xl bg-[#0F2621]/90 border border-[#C69C4E]/30 shadow-2xl p-6 sm:p-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8 border-b border-[#F7F4EC]/10">
            <div>
              <p className="text-xs text-[#DEC07D] font-medium">
                {snapshot.isPrivate ? 'Invita a tus amigos con este código' : 'Esperando jugadores en la mesa'}
              </p>
              <div className="mt-2 flex items-center gap-3 flex-wrap">
                <h1 className="font-mono text-4xl sm:text-5xl font-semibold tracking-[0.14em] text-[#F7F4EC] tabular-nums">
                  {snapshot.roomCode}
                </h1>
                <button
                  type="button"
                  onClick={() => copyText(snapshot.roomCode, 'code')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F7F4EC]/8 hover:bg-[#F7F4EC]/15 text-xs font-medium text-[#F7F4EC] transition-colors cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-[#DEC07D]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copiado' : 'Copiar código'}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => copyText(shareUrl, 'link')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#C69C4E]/45 text-[#DEC07D] hover:bg-[#C69C4E]/15 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? 'Enlace copiado' : 'Copiar enlace de invitación'}
            </button>
          </div>

          <div className="mt-8">
            <div className="flex items-center gap-2 text-xs text-[#F7F4EC]/60 mb-4">
              <Users className="w-4 h-4" />
              <span>Orden de asientos en sentido horario</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {seatSlots.map((player, seatIdx) => {
                const isMe = player?.id === myClientId;
                const isSeatHost = player?.id === snapshot.hostId;
                return (
                  <div
                    key={seatIdx}
                    className={`rounded-xl p-5 flex items-center justify-between gap-4 border transition-colors ${
                      player
                        ? isMe
                          ? 'bg-[#194037] border-[#C69C4E]/60'
                          : 'bg-[#14332B] border-[#F7F4EC]/12'
                        : 'bg-[#0B1D18]/60 border-dashed border-[#F7F4EC]/15'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-[#F7F4EC]/50 tabular-nums">
                        Asiento {seatIdx + 1}
                      </div>
                      <div className="font-display text-lg font-semibold mt-0.5 truncate text-[#F7F4EC]">
                        {player ? player.name : 'Disponible'}
                      </div>
                      {player && (
                        <div className="text-xs text-[#F7F4EC]/60 mt-1 flex items-center gap-2">
                          {isSeatHost && <span className="text-[#DEC07D]">Anfitrión</span>}
                          {isSeatHost && isMe && <span aria-hidden="true">·</span>}
                          {isMe && <span>Tú</span>}
                          {!player.connected && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#E86A5F]">Reconectando</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-mono text-sm font-semibold shrink-0 tabular-nums ${
                        player
                          ? 'bg-[#C69C4E]/20 text-[#DEC07D] border border-[#C69C4E]/45'
                          : 'bg-[#F7F4EC]/5 text-[#F7F4EC]/25 border border-[#F7F4EC]/10'
                      }`}
                    >
                      {seatIdx + 1}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[#F7F4EC]/10 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs text-[#F7F4EC]/65">
              {snapshot.players.length < 2
                ? 'Necesitas al menos 2 jugadores para comenzar la partida.'
                : isHost
                  ? `Todo listo para repartir las 68 cartas entre ${snapshot.players.length} jugadores.`
                  : 'Esperando a que el anfitrión inicie la partida.'}
            </p>

            {isHost ? (
              <button
                type="button"
                onClick={onStartGame}
                disabled={!canStart}
                className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg font-semibold text-sm transition-colors whitespace-nowrap shrink-0 ${
                  canStart
                    ? 'bg-[#C69C4E] text-[#0F2621] hover:bg-[#DEC07D] cursor-pointer shadow-lg'
                    : 'bg-[#F7F4EC]/10 text-[#F7F4EC]/35 cursor-not-allowed'
                }`}
              >
                <Play className="w-4 h-4" />
                Iniciar partida
              </button>
            ) : (
              <span className="text-xs font-medium text-[#DEC07D] whitespace-nowrap">
                Conectado a la sala
              </span>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
