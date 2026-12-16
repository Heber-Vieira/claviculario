import React from 'react';
import { RESERVATION_AUTO_EXPIRE_MINUTES } from '../services/keyVaultEngine';

export type IllustrationId =
  | 'op-scan'
  | 'op-pin-critical'
  | 'op-express'
  | 'op-physical-audit'
  | 'op-return'
  | 'op-overdue'
  | 'op-handover'
  | 'req-search'
  | 'req-pin'
  | 'req-expire'
  | 'req-return'
  | 'adm-whitelabel'
  | 'adm-csv'
  | 'adm-labels'
  | 'adm-critical-ops'
  | 'adm-backup';

interface OnboardingIllustrationProps {
  id: IllustrationId;
}

export const OnboardingIllustration: React.FC<OnboardingIllustrationProps> = ({ id }) => {
  return (
    <div className="flex h-44 w-full items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 overflow-hidden">
      <svg
        viewBox="0 0 320 150"
        className="h-full w-full max-w-[300px]"
        role="img"
        aria-hidden="true"
      >
        {id === 'op-scan' && (
          <g>
            {/* Quick scan bar */}
            <rect x="24" y="22" width="272" height="34" rx="10" fill="var(--bg-surface)" stroke="var(--primary-color)" strokeWidth="2" />
            <rect x="36" y="34" width="120" height="10" rx="4" fill="var(--bg-muted)" />
            <rect x="234" y="29" width="52" height="20" rx="6" fill="var(--primary-color)" />
            {/* QR Badge & laser beam */}
            <rect x="114" y="72" width="92" height="62" rx="12" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <rect x="128" y="84" width="16" height="16" rx="3" fill="none" stroke="var(--text-primary)" strokeWidth="2.5" />
            <rect x="133" y="89" width="6" height="6" fill="var(--brand-accent-text)" />
            <rect x="176" y="84" width="16" height="16" rx="3" fill="none" stroke="var(--text-primary)" strokeWidth="2.5" />
            <rect x="181" y="89" width="6" height="6" fill="var(--brand-accent-text)" />
            <rect x="128" y="108" width="16" height="16" rx="3" fill="none" stroke="var(--text-primary)" strokeWidth="2.5" />
            <rect x="152" y="86" width="16" height="6" rx="2" fill="var(--text-secondary)" opacity="0.5" />
            <rect x="152" y="98" width="16" height="12" rx="2" fill="var(--text-secondary)" opacity="0.4" />
            <rect x="176" y="108" width="16" height="14" rx="2" fill="var(--brand-accent-text)" opacity="0.7" />
            {/* Scanner laser line */}
            <line x1="100" y1="103" x2="220" y2="103" stroke="var(--brand-accent-text)" strokeWidth="2.5" strokeDasharray="4 3" />
          </g>
        )}

        {id === 'op-pin-critical' && (
          <g>
            {/* Shield */}
            <path
              d="M96 30 L144 46 V82 C144 108 122 124 96 132 C70 124 48 108 48 82 V46 Z"
              fill="var(--bg-surface)"
              stroke="#D97706"
              strokeWidth="2.5"
            />
            <path
              d="M96 48 L124 58 V80 C124 96 112 108 96 114 C80 108 68 96 68 80 V58 Z"
              fill="#F59E0B"
              opacity="0.18"
            />
            <rect x="86" y="76" width="20" height="16" rx="3" fill="#D97706" />
            <path d="M90 76 V70 A6 6 0 0 1 102 70 V76" fill="none" stroke="#D97706" strokeWidth="2.5" />
            {/* PIN boxes */}
            <rect x="166" y="34" width="126" height="44" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
            {[0, 1, 2, 3].map((i) => (
              <g key={i}>
                <rect x={178 + i * 27} y="45" width="20" height="22" rx="5" fill="var(--bg-muted)" stroke="var(--brand-accent-text)" strokeWidth="1.5" />
                <circle cx={188 + i * 27} cy="56" r="3" fill="var(--brand-accent-text)" />
              </g>
            ))}
            {/* Ordem de Serviço line */}
            <rect x="166" y="90" width="126" height="36" rx="10" fill="var(--bg-surface)" stroke="var(--brand-accent-text)" strokeWidth="1.5" />
            <rect x="178" y="103" width="76" height="8" rx="4" fill="var(--text-secondary)" opacity="0.55" />
            <circle cx="274" cy="107" r="7" fill="var(--primary-color)" />
          </g>
        )}

        {id === 'op-express' && (
          <g>
            {/* Cabinet mini grid */}
            <rect x="24" y="24" width="114" height="102" rx="12" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="2" />
            {[0, 1, 2].map((row) =>
              [0, 1, 2].map((col) => {
                const isMaintenance = row === 1 && col === 1;
                const isClicked = row === 0 && col === 2;
                return (
                  <rect
                    key={`${row}-${col}`}
                    x={38 + col * 30}
                    y={38 + row * 28}
                    width="24"
                    height="20"
                    rx="5"
                    fill={isMaintenance ? '#4F46E5' : 'var(--bg-muted)'}
                    stroke={isMaintenance ? '#6366F1' : isClicked ? 'var(--brand-accent-text)' : 'var(--border-subtle)'}
                    strokeWidth={isMaintenance || isClicked ? '1.8' : '1'}
                  />
                );
              }),
            )}
            {/* Arrow to Express Modal */}
            <path d="M144 75 H166 M159 68 L167 75 L159 82" stroke="#6366F1" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Express 1-Click Card */}
            <rect x="172" y="24" width="124" height="102" rx="12" fill="var(--bg-surface)" stroke="#6366F1" strokeWidth="2" />
            <rect x="184" y="36" width="52" height="14" rx="4" fill="#6366F1" opacity="0.22" />
            <text x="210" y="46" textAnchor="middle" fontSize="8" fontWeight="800" fill="#818CF8">1 CLIQUE</text>
            <rect x="242" y="36" width="42" height="14" rx="4" fill="var(--bg-muted)" />
            {/* Quick technician chips */}
            <rect x="184" y="58" width="100" height="18" rx="6" fill="var(--bg-muted)" stroke="#6366F1" strokeWidth="1.2" />
            <circle cx="195" cy="67" r="4" fill="#6366F1" />
            <rect x="204" y="64" width="56" height="6" rx="3" fill="var(--text-primary)" opacity="0.75" />
            {/* Confirm button */}
            <rect x="184" y="88" width="100" height="24" rx="7" fill="var(--primary-color)" />
            <text x="234" y="103" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#FFFFFF">CONFIRMAR AGORA</text>
          </g>
        )}

        {id === 'op-physical-audit' && (
          <g>
            {/* Cabinet in Audit Mode */}
            <rect x="24" y="22" width="132" height="106" rx="12" fill="var(--bg-surface)" stroke="#F59E0B" strokeWidth="2" />
            {[0, 1, 2].map((row) =>
              [0, 1, 2, 3].map((col) => {
                const isMissing = (row === 0 && col === 2) || (row === 2 && col === 1);
                return (
                  <g key={`${row}-${col}`}>
                    <rect
                      x={36 + col * 28}
                      y={36 + row * 28}
                      width="22"
                      height="20"
                      rx="5"
                      fill={isMissing ? '#F59E0B' : 'var(--bg-muted)'}
                      stroke={isMissing ? '#D97706' : 'var(--brand-accent-text)'}
                      strokeWidth={isMissing ? '1.8' : '1'}
                      opacity={isMissing ? 1 : 0.85}
                    />
                    {isMissing && (
                      <text x={47 + col * 28} y={50 + row * 28} textAnchor="middle" fontSize="11" fontWeight="800" fill="#FFFFFF">!</text>
                    )}
                  </g>
                );
              }),
            )}
            {/* Audit Summary Report Card */}
            <rect x="172" y="28" width="124" height="94" rx="12" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="2" />
            <circle cx="192" cy="50" r="10" fill="#F59E0B" opacity="0.22" />
            <path d="M192 45 V51 M192 54 V55" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="208" y="44" width="72" height="7" rx="3" fill="var(--text-primary)" opacity="0.8" />
            <rect x="208" y="55" width="52" height="5" rx="2.5" fill="var(--text-secondary)" opacity="0.55" />
            <rect x="184" y="72" width="100" height="14" rx="5" fill="#F59E0B" opacity="0.2" stroke="#F59E0B" strokeWidth="1" />
            <text x="234" y="82" textAnchor="middle" fontSize="8" fontWeight="700" fill="#F59E0B">2 DIVERGÊNCIAS</text>
            <rect x="184" y="94" width="100" height="18" rx="6" fill="var(--primary-color)" />
            <text x="234" y="106" textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF">REGULARIZAR</text>
          </g>
        )}

        {id === 'op-return' && (
          <g>
            {/* Cabinet Slots */}
            <rect x="174" y="22" width="114" height="106" rx="12" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="2" />
            {[0, 1, 2].map((row) =>
              [0, 1, 2].map((col) => {
                const isTarget = row === 1 && col === 1;
                return (
                  <rect
                    key={`${row}-${col}`}
                    x={190 + col * 29}
                    y={38 + row * 28}
                    width="22"
                    height="18"
                    rx="5"
                    fill={isTarget ? 'var(--primary-color)' : 'var(--bg-muted)'}
                    stroke={isTarget ? 'var(--brand-accent-text)' : 'var(--border-subtle)'}
                    strokeWidth="1.2"
                  />
                );
              }),
            )}
            {/* Key returning arrow */}
            <circle cx="62" cy="75" r="20" fill="var(--bg-surface)" stroke="var(--brand-accent-text)" strokeWidth="3" />
            <circle cx="62" cy="75" r="7" fill="var(--bg-app)" stroke="var(--brand-accent-text)" strokeWidth="2" />
            <path d="M82 75 H122 V84 M110 75 V82" stroke="var(--brand-accent-text)" strokeWidth="3.5" strokeLinecap="round" fill="none" />
            <path d="M134 75 H164 M156 67 L166 75 L156 83" stroke="var(--brand-accent-text)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        )}

        {id === 'op-overdue' && (
          <g>
            {/* Alert Card */}
            <rect x="28" y="34" width="116" height="82" rx="12" fill="var(--bg-surface)" stroke="#EF4444" strokeWidth="2" />
            <circle cx="86" cy="60" r="14" fill="#EF4444" opacity="0.18" />
            <path d="M86 52 V62 M86 67 V68" stroke="#EF4444" strokeWidth="3" strokeLinecap="round" />
            <rect x="46" y="84" width="80" height="8" rx="4" fill="#EF4444" opacity="0.75" />
            <rect x="56" y="98" width="60" height="6" rx="3" fill="var(--text-secondary)" opacity="0.5" />
            {/* Connector */}
            <path d="M148 75 H174" stroke="var(--brand-accent-text)" strokeWidth="2" strokeDasharray="3 3" />
            {/* Chat/WhatsApp message */}
            <rect x="176" y="28" width="116" height="94" rx="12" fill="var(--bg-surface)" stroke="var(--brand-accent-text)" strokeWidth="2" />
            <rect x="190" y="44" width="88" height="10" rx="4" fill="var(--bg-muted)" />
            <rect x="190" y="60" width="70" height="8" rx="4" fill="var(--bg-muted)" />
            <rect x="190" y="86" width="88" height="22" rx="7" fill="var(--primary-color)" />
          </g>
        )}

        {id === 'op-handover' && (
          <g>
            {/* Checklist */}
            <rect x="40" y="22" width="128" height="108" rx="12" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="2" />
            {[0, 1, 2].map((i) => (
              <g key={i}>
                <circle cx="64" cy={48 + i * 28} r="8" fill="var(--primary-color)" opacity={i === 2 ? 0.35 : 1} />
                <path d={`M60 ${48 + i * 28} L63 ${51 + i * 28} L69 ${45 + i * 28}`} stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
                <rect x="82" y={44 + i * 28} width="68" height="8" rx="4" fill="var(--bg-muted)" />
              </g>
            ))}
            {/* Clock */}
            <circle cx="232" cy="76" r="40" fill="var(--bg-surface)" stroke="var(--brand-accent-text)" strokeWidth="2.5" />
            <circle cx="232" cy="76" r="4" fill="var(--brand-accent-text)" />
            <path d="M232 76 V52 M232 76 L250 84" stroke="var(--text-primary)" strokeWidth="3" strokeLinecap="round" />
          </g>
        )}

        {id === 'req-search' && (
          <g>
            <rect x="34" y="24" width="252" height="32" rx="10" fill="var(--bg-surface)" stroke="var(--brand-accent-text)" strokeWidth="2" />
            <circle cx="54" cy="40" r="6" fill="none" stroke="var(--brand-accent-text)" strokeWidth="2" />
            <line x1="59" y1="45" x2="64" y2="50" stroke="var(--brand-accent-text)" strokeWidth="2" strokeLinecap="round" />
            <rect x="74" y="36" width="120" height="8" rx="4" fill="var(--bg-muted)" />
            {/* Floor options */}
            <rect x="34" y="68" width="252" height="24" rx="8" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <circle cx="50" cy="80" r="4" fill="var(--brand-accent-text)" />
            <rect x="64" y="76" width="130" height="8" rx="4" fill="var(--text-primary)" opacity="0.7" />
            <rect x="34" y="100" width="252" height="24" rx="8" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <circle cx="50" cy="112" r="4" fill="#F59E0B" />
            <rect x="64" y="108" width="108" height="8" rx="4" fill="var(--text-secondary)" opacity="0.55" />
          </g>
        )}

        {id === 'req-pin' && (
          <g>
            <rect x="44" y="24" width="232" height="102" rx="14" fill="var(--bg-surface)" stroke="var(--brand-accent-text)" strokeWidth="2" />
            <text x="82" y="54" fontSize="11" fontWeight="700" fill="var(--text-secondary)">PIN DE RETIRADA</text>
            <rect x="68" y="66" width="110" height="38" rx="8" fill="var(--bg-muted)" />
            <text x="123" y="91" textAnchor="middle" fontSize="18" fontWeight="800" fontFamily="monospace" fill="var(--brand-accent-text)">482910</text>
            <rect x="196" y="42" width="58" height="58" rx="8" fill="var(--bg-muted)" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <rect x="206" y="52" width="12" height="12" fill="var(--text-primary)" />
            <rect x="232" y="52" width="12" height="12" fill="var(--brand-accent-text)" />
            <rect x="206" y="78" width="12" height="12" fill="var(--brand-accent-text)" />
            <rect x="224" y="70" width="20" height="20" fill="var(--text-primary)" opacity="0.65" />
          </g>
        )}

        {id === 'req-expire' && (
          <g>
            <circle cx="88" cy="75" r="38" fill="var(--bg-surface)" stroke="#F59E0B" strokeWidth="3" />
            <path d="M88 49 A26 26 0 1 1 62 75" fill="none" stroke="#F59E0B" strokeWidth="4" strokeLinecap="round" />
            <text x="88" y="81" textAnchor="middle" fontSize="16" fontWeight="800" fontFamily="monospace" fill="var(--text-primary)">{`${RESERVATION_AUTO_EXPIRE_MINUTES}m`}</text>
            <rect x="148" y="34" width="138" height="82" rx="12" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.8" />
            <rect x="162" y="48" width="84" height="8" rx="4" fill="var(--primary-color)" />
            <rect x="162" y="66" width="110" height="8" rx="4" fill="var(--bg-muted)" />
            <rect x="162" y="86" width="76" height="18" rx="6" fill="#EF4444" opacity="0.16" stroke="#EF4444" strokeWidth="1" />
          </g>
        )}

        {id === 'req-return' && (
          <g>
            <circle cx="160" cy="75" r="42" fill="var(--bg-surface)" stroke="var(--primary-color)" strokeWidth="3" />
            <path d="M142 75 L154 87 L179 62" fill="none" stroke="var(--primary-color)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="44" y="58" width="52" height="34" rx="8" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <rect x="224" y="58" width="52" height="34" rx="8" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
          </g>
        )}

        {id === 'adm-whitelabel' && (
          <g>
            <rect x="34" y="24" width="252" height="102" rx="14" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="2" />
            <rect x="52" y="42" width="56" height="40" rx="8" fill="var(--bg-muted)" stroke="var(--primary-color)" strokeWidth="2" strokeDasharray="4 2" />
            <circle cx="80" cy="62" r="10" fill="var(--primary-color)" />
            {[0, 1, 2, 3].map((i) => (
              <circle
                key={i}
                cx={146 + i * 32}
                cy="58"
                r="11"
                fill={['#007A33', '#0284C7', '#7C3AED', '#EA580C'][i]}
                stroke={i === 0 ? 'var(--text-primary)' : 'none'}
                strokeWidth="2"
              />
            ))}
            <rect x="135" y="86" width="128" height="22" rx="8" fill="var(--bg-muted)" />
            <rect x="139" y="90" width="58" height="14" rx="6" fill="var(--bg-surface)" />
          </g>
        )}

        {id === 'adm-csv' && (
          <g>
            <rect x="46" y="22" width="110" height="106" rx="10" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="2" />
            {[0, 1, 2, 3].map((r) => (
              <g key={r}>
                <rect x="58" y={36 + r * 22} width="38" height="12" rx="3" fill={r === 0 ? 'var(--primary-color)' : 'var(--bg-muted)'} />
                <rect x="102" y={36 + r * 22} width="42" height="12" rx="3" fill={r === 0 ? 'var(--primary-color)' : 'var(--bg-muted)'} opacity={r === 0 ? 0.8 : 1} />
              </g>
            ))}
            <path d="M168 75 H206 M196 67 L206 75 L196 83" stroke="var(--primary-color)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <rect x="218" y="34" width="60" height="82" rx="10" fill="var(--bg-surface)" stroke="var(--primary-color)" strokeWidth="2" />
            <circle cx="248" cy="66" r="14" fill="var(--primary-color)" opacity="0.2" />
            <path d="M242 66 L246 70 L255 61" stroke="var(--primary-color)" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </g>
        )}

        {id === 'adm-labels' && (
          <g>
            <rect x="44" y="20" width="232" height="110" rx="12" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="2" />
            {[0, 1].map((row) =>
              [0, 1, 2].map((col) => (
                <g key={`${row}-${col}`}>
                  <rect
                    x={58 + col * 72}
                    y={34 + row * 44}
                    width="60"
                    height="34"
                    rx="6"
                    fill="var(--bg-muted)"
                    stroke="var(--border-subtle)"
                  />
                  <rect x={64 + col * 72} y={40 + row * 44} width="20" height="20" rx="3" fill="var(--text-primary)" opacity="0.75" />
                  <rect x={88 + col * 72} y={42 + row * 44} width="24" height="6" rx="2" fill="var(--primary-color)" />
                  <rect x={88 + col * 72} y={52 + row * 44} width="20" height="5" rx="2" fill="var(--text-secondary)" opacity="0.5" />
                </g>
              )),
            )}
          </g>
        )}

        {id === 'adm-critical-ops' && (
          <g>
            <rect x="38" y="28" width="112" height="94" rx="12" fill="var(--bg-surface)" stroke="#D97706" strokeWidth="2" />
            <circle cx="94" cy="60" r="16" fill="#F59E0B" opacity="0.2" />
            <path d="M94 50 L104 56 V66 C104 74 94 79 94 79 C94 79 84 74 84 66 V56 Z" fill="#D97706" />
            <rect x="60" y="92" width="68" height="10" rx="4" fill="var(--bg-muted)" />
            <rect x="170" y="28" width="112" height="94" rx="12" fill="var(--bg-surface)" stroke="var(--primary-color)" strokeWidth="2" />
            <circle cx="226" cy="56" r="12" fill="var(--primary-color)" opacity="0.2" />
            <circle cx="226" cy="54" r="6" fill="var(--primary-color)" />
            <rect x="192" y="82" width="68" height="10" rx="4" fill="var(--bg-muted)" />
            <rect x="202" y="98" width="48" height="8" rx="4" fill="var(--primary-color)" opacity="0.7" />
          </g>
        )}

        {id === 'adm-backup' && (
          <g>
            <ellipse cx="102" cy="44" rx="42" ry="12" fill="var(--bg-surface)" stroke="var(--primary-color)" strokeWidth="2" />
            <path d="M60 44 V104 C60 111 144 111 144 104 V44" fill="var(--bg-surface)" stroke="var(--primary-color)" strokeWidth="2" />
            <path d="M60 74 C60 81 144 81 144 74" fill="none" stroke="var(--primary-color)" strokeWidth="1.5" opacity="0.6" />
            <rect x="174" y="34" width="110" height="82" rx="12" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="2" />
            <circle cx="196" cy="58" r="6" fill="#10B981" />
            <rect x="210" y="54" width="58" height="8" rx="4" fill="var(--text-primary)" opacity="0.7" />
            <circle cx="196" cy="86" r="6" fill="#F59E0B" />
            <rect x="210" y="82" width="52" height="8" rx="4" fill="var(--text-secondary)" opacity="0.5" />
          </g>
        )}
      </svg>
    </div>
  );
};
