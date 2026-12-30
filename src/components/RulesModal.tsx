import { X } from 'lucide-react';
import {
  COLAPSO_META,
  RULE_CARD_META,
  RuleType,
} from '../../shared/types.ts';
import { CardVisual } from './CardVisual.tsx';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

const RULE_KEYS: RuleType[] = ['via_libre', 'espejo', 'cumbre', 'base', 'purga'];

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[86vh] overflow-y-auto card-scroll rounded-xl bg-[#112A24] border border-[#C69C4E]/35 text-[#F7F4EC] shadow-2xl p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#F7F4EC]/10">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight">
              Reglas de Vértice
            </h2>
            <p className="text-sm text-[#F7F4EC]/65 mt-1">
              68 cartas · 2 a 4 jugadores · gana quien se quede sin cartas primero
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar reglas"
            className="p-2 rounded-lg text-[#F7F4EC]/70 hover:text-[#F7F4EC] hover:bg-[#F7F4EC]/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-6 space-y-6 text-sm leading-relaxed text-[#F7F4EC]/85">
          <section className="space-y-2.5">
            <h3 className="font-display text-base font-semibold text-[#DEC07D]">
              01. Preparación e intercambio
            </h3>
            <p>
              Cada jugador recibe <strong className="text-[#F7F4EC]">3 cartas boca abajo</strong>,{' '}
              <strong className="text-[#F7F4EC]">3 boca arriba</strong> y{' '}
              <strong className="text-[#F7F4EC]">3 en su mano</strong>. Antes de empezar, en orden
              por turnos, cada jugador puede intercambiar libremente cartas entre su mano y sus
              cartas boca arriba. Al confirmar todos, el primer turno se asigna al azar.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="font-display text-base font-semibold text-[#DEC07D]">
              02. Cómo responder en tu turno
            </h3>
            <p>
              Debes responder a la última carta del <strong className="text-[#F7F4EC]">Pozo</strong>.
              Si es un número (1 al 10), tira un número{' '}
              <strong className="text-[#F7F4EC]">igual o mayor</strong>, varias copias idénticas a la
              vez, o cualquier carta de regla. Si no puedes responder, recoges todo el Pozo a tu mano
              e inicias de inmediato tu turno tirando libremente.
            </p>
            <p>
              <strong className="text-[#F7F4EC]">Recoger es opcional incluso si puedes jugar:</strong>{' '}
              nunca estás obligado a gastar una carta si no quieres. Por ejemplo, si tienes un{' '}
              <strong className="text-[#F7F4EC]">Colapso</strong> o una carta de regla que prefieres
              guardar, puedes pulsar <strong className="text-[#F7F4EC]">Recoger</strong> cuando haya
              cartas en el Pozo (o ante un Colapso), llevártelas a tu mano y empezar tu turno libre.
            </p>
            <p>
              Al terminar tu turno, mientras queden cartas en el mazo y tengas menos de 3 en mano,
              robas automáticamente hasta volver a tener 3.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="font-display text-base font-semibold text-[#DEC07D]">
              03. Cuarteto al Vacío (carta fantasma)
            </h3>
            <p>
              Si reúnes las <strong className="text-[#F7F4EC]">4 copias</strong> de un mismo número en
              tu mano y puedes jugarlo, puedes tirarlas juntas directo a{' '}
              <strong className="text-[#F7F4EC]">El Vacío</strong> (fuera del juego). En el Pozo
              aparece una <strong className="text-[#F7F4EC]">carta fantasma</strong> translúcida: el
              siguiente jugador debe responder a ese número aunque debajo haya otra carta física.
            </p>
          </section>

          <section className="space-y-2.5">
            <h3 className="font-display text-base font-semibold text-[#DEC07D]">
              04. Recta final
            </h3>
            <p>
              Cuando se agota el mazo y vacías tu mano, juegas tus cartas{' '}
              <strong className="text-[#F7F4EC]">boca arriba</strong> desde la mesa. Al agotarlas,
              revelas tus cartas <strong className="text-[#F7F4EC]">boca abajo</strong> una por una
              sin mirar: si no cumple la regla actual, recoges el Pozo junto con esa carta y tiras
              libre.
            </p>
          </section>

          <section className="space-y-3 pt-2 border-t border-[#F7F4EC]/10">
            <h3 className="font-display text-base font-semibold text-[#DEC07D]">
              05. Cartas de regla y Colapso
            </h3>
            <p className="text-xs text-[#F7F4EC]/65">
              Todas las cartas de regla pueden tirarse sobre cualquier carta, excepto sobre Colapso.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {RULE_KEYS.map((key) => {
                const meta = RULE_CARD_META[key];
                return (
                  <div
                    key={key}
                    className="flex items-start gap-3 p-3 rounded-lg bg-[#0D211C] border border-[#F7F4EC]/8"
                  >
                    <CardVisual
                      card={{ id: key, kind: 'rule', rule: key, name: meta.name }}
                      size="xs"
                    />
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="font-display font-semibold text-[#F7F4EC]">
                          {meta.name}
                        </span>
                        <span className="text-[11px] font-mono text-[#F7F4EC]/50 tabular-nums">
                          {meta.copies} copias
                        </span>
                      </div>
                      <p className="text-xs text-[#F7F4EC]/70 mt-0.5 leading-snug">
                        {meta.description}
                      </p>
                    </div>
                  </div>
                );
              })}

              <div className="flex items-start gap-3 p-3 rounded-lg bg-[#1C1412] border border-[#C0352B]/35">
                <CardVisual
                  card={{ id: 'colapso_demo', kind: 'colapso', name: COLAPSO_META.name }}
                  size="xs"
                />
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="font-display font-semibold text-[#F7F4EC]">
                      {COLAPSO_META.name}
                    </span>
                    <span className="text-[11px] font-mono text-[#E86A5F] tabular-nums">
                      {COLAPSO_META.copies} copias
                    </span>
                  </div>
                  <p className="text-xs text-[#F7F4EC]/75 mt-0.5 leading-snug">
                    {COLAPSO_META.description}
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="mt-6 pt-4 border-t border-[#F7F4EC]/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-lg bg-[#C69C4E] text-[#0F2621] font-semibold text-sm hover:bg-[#DEC07D] transition-colors cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
