const COUNT_WORDS = ["", "한", "두", "세", "네", "다섯", "여섯"];

/** 1~6을 "한, 두, 세…"로 바꾼다 ("세 가지"처럼 쓸 때). */
export function countWord(n: number): string {
  return COUNT_WORDS[n] ?? String(n);
}

/** 받침에 따라 "로" 또는 "으로"를 붙인다 (개발자로, 교원으로). */
export function withRo(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}로`;
  const final = code % 28;
  return final === 0 || final === 8 ? `${word}로` : `${word}으로`;
}

/** 화면에 짧게 보여줄 때 트랙 이름 끝의 "트랙"을 뗀다. */
export function shortUnitName(name: string): string {
  return name.replace(/트랙$/, "");
}
