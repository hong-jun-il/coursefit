/**
 * 누를 수 있는 카드에 붙이는 호버: 살짝 떠오르고 그림자가 생긴다.
 * 마우스가 있는 기기에서만 동작한다. 테두리 색과 누름 반응은 카드마다 따로 붙인다.
 */
export const lift =
  "transition-[translate,scale,box-shadow,border-color,background-color] duration-200 hover:-translate-y-1 hover:shadow-lift";
