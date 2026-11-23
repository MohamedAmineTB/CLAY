/* Process-scene rig, generated from design-reference/index.html (do not hand-edit coordinates). */
export type RigLabels = { aria: string; treatment: string; unit: string; oilWaste: string; labOk: string };

export default function RigScene({ labels }: { labels: RigLabels }) {
  return (
    <svg id="rig" viewBox="0 0 1600 900" role="img" aria-label={labels.aria}>
      <g id="rigg">
        <path d="M6 747 C28 700 70 678 96 688 C118 696 130 724 138 747 Z" fill="#2a2018" />
        <path d="M44 712 C60 698 80 694 96 700" stroke="#c97a2b" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".55" />
        <g stroke="#111" strokeWidth="8" strokeLinecap="round">
          <line x1="142" y1="534" x2="142" y2="747" /><line x1="288" y1="534" x2="288" y2="747" />
          <line x1="142" y1="560" x2="288" y2="720" /><line x1="288" y1="560" x2="142" y2="720" />
        </g>
        <rect x="128" y="520" width="174" height="16" rx="3" fill="#111" />
        <rect x="790" y="684" width="404" height="16" rx="8" fill="#111" />
        <line id="belt" x1="800" y1="688" x2="1184" y2="688" stroke="#4a4f4c" strokeWidth="4" strokeDasharray="18 14" />
        <g stroke="#111" strokeWidth="6"><line x1="840" y1="700" x2="840" y2="747" /><line x1="1150" y1="700" x2="1150" y2="747" /></g>
        <rect x="1196" y="729" width="226" height="18" fill="#6b4a2f" />
        <g stroke="#4e3522" strokeWidth="2"><line x1="1240" y1="731" x2="1240" y2="745" /><line x1="1308" y1="731" x2="1308" y2="745" /><line x1="1376" y1="731" x2="1376" y2="745" /></g>
        <g id="bricks"></g>
        <rect x="430" y="560" width="360" height="187" rx="6" fill="#0E6B57" />
        <rect id="fw" x="468" y="598" width="150" height="72" rx="6" fill="#262b29" />
        <g stroke="#0A5242" strokeWidth="5" strokeLinecap="round"><line x1="468" y1="700" x2="618" y2="700" /><line x1="468" y1="718" x2="618" y2="718" /></g>
        <text x="702" y="636" textAnchor="middle" fontSize="15" letterSpacing="1.5" fill="#fff" style={{fontFamily:"var(--font-jbm), 'JetBrains Mono', ui-monospace, monospace"}}>{labels.treatment}</text>
        <text x="702" y="658" textAnchor="middle" fontSize="12" letterSpacing="1.5" fill="#bfe6d8" style={{fontFamily:"var(--font-jbm), 'JetBrains Mono', ui-monospace, monospace"}}>{labels.unit}</text>
        <rect x="720" y="488" width="34" height="74" fill="#111" />
        <g id="puffs" fill="#d9dcdb"><circle cx="737" cy="480" r="8" opacity="0" /><circle cx="737" cy="480" r="8" opacity="0" /><circle cx="737" cy="480" r="8" opacity="0" /></g>
        <path id="stream" d="M490 405 C498 430 512 470 528 548" pathLength="160" stroke="#1a130d" strokeWidth="18" strokeLinecap="round" fill="none" strokeDasharray="160 160" strokeDashoffset="160" />
        <polygon points="448,470 612,470 562,562 498,562" fill="#111" />
        <g id="barrel">
          <rect x="150" y="310" width="150" height="210" rx="16" fill="#1f2a26" />
          <ellipse cx="225" cy="314" rx="72" ry="9" fill="#34423c" />
          <rect x="150" y="372" width="150" height="8" fill="#34423c" />
          <rect x="150" y="462" width="150" height="8" fill="#34423c" />
          <rect x="150" y="400" width="150" height="40" fill="#0E6B57" />
          <text x="225" y="425" textAnchor="middle" fontSize="13" letterSpacing="1.5" fill="#fff" style={{fontFamily:"var(--font-jbm), 'JetBrains Mono', ui-monospace, monospace"}}>{labels.oilWaste}</text>
        </g>
        <g id="stamp" transform="translate(782 520) scale(0)">
          <circle r="46" fill="#fff" stroke="#0E6B57" strokeWidth="4" />
          <path d="M-16 -8 l10 10 l20 -22" stroke="#0E6B57" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <text y="22" textAnchor="middle" fontSize="11" letterSpacing="1" fill="#0E6B57" style={{fontFamily:"var(--font-jbm), 'JetBrains Mono', ui-monospace, monospace"}}>{labels.labOk}</text>
        </g>
      </g>
    </svg>
  );
}
