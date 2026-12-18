const COUNT_WORDS = ["", "한", "두", "세", "네", "다섯", "여섯"];

/** 1~6을 "한, 두, 세…"로 바꾼다 ("세 가지"처럼 쓸 때). */
export function countWord(n: number): string {
  return COUNT_WORDS[n] ?? String(n);
}

/** 끝소리의 받침 번호. 없으면 0, 한글도 숫자도 아니면 null. 숫자는 읽는 소리로 본다 (3 → 삼). */
function finalOf(word: string): number | null {
  const last = word.at(-1) ?? "";
  const spoken = /\d/.test(last) ? "영일이삼사오육칠팔구"[Number(last)] : last;
  const code = spoken.charCodeAt(0) - 0xac00;
  return code >= 0 && code <= 11171 ? code % 28 : null;
}

/** 받침에 따라 "로" 또는 "으로" (개발자로, 교원으로, 로드맵 3으로). */
function roOf(word: string): string {
  const final = finalOf(word);
  return !final || final === 8 ? "로" : "으로";
}

/** "로"나 "으로"를 붙인다. */
export function withRo(word: string): string {
  return word + roOf(word);
}

/** 받침에 따라 "과" 또는 "와"를 붙인다 (알고리즘과, 자료구조와). */
export function withGwa(word: string): string {
  return word + (finalOf(word) ? "과" : "와");
}

/** 받침에 따라 "을" 또는 "를"을 붙인다 (로드맵 1을, 로드맵 2를). */
export function withEul(word: string): string {
  return word + (finalOf(word) ? "을" : "를");
}

/** 화면에 짧게 보여줄 때 트랙 이름 끝의 "트랙"을 뗀다. */
export function shortUnitName(name: string): string {
  return name.replace(/트랙$/, "");
}
