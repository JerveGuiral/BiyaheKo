import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

/** The BiyaheKo jeepney. Its own colours stay the same in both themes, like a painted jeep. */
export function Jeepney({ width = 96 }: { width?: number }) {
  return (
    <Svg width={width} height={width * 0.56} viewBox="0 0 120 67">
      {/* Body and hood */}
      <Path d="M8 17h76v34H12a6 6 0 0 1-6-6V19a2 2 0 0 1 2-2z" fill="#F6C762" />
      <Path d="M84 29h15c9 0 14 5 15 13v9H84z" fill="#F0B94E" />
      <Path d="M84 13h4l10 16H84z" fill="#DDF0F2" />
      {/* Roof with its rack */}
      <Rect x={2} y={10} width={90} height={8} rx={4} fill="#2C757B" />
      <Path d="M14 10V6h58v4" stroke="#2C757B" strokeWidth={2.5} fill="none" strokeLinejoin="round" />
      {/* Open windows */}
      {[13, 31, 49, 67].map((x) => (
        <Rect key={x} x={x} y={22} width={14} height={11} rx={3} fill="#E9F5F5" />
      ))}
      {/* Painted stripes */}
      <Rect x={6} y={37} width={108} height={4} fill="#D9705C" />
      <Rect x={6} y={42.5} width={108} height={2.5} fill="#2C757B" />
      <Circle cx={110} cy={36} r={3.2} fill="#FFF6E2" />
      <Rect x={80} y={49} width={38} height={4} rx={2} fill="#B9C6C7" />
      {[28, 95].map((x) => (
        <G key={x}>
          <Circle cx={x} cy={53} r={10} fill="#33454C" />
          <Circle cx={x} cy={53} r={4.4} fill="#C9D5D5" />
        </G>
      ))}
    </Svg>
  );
}
