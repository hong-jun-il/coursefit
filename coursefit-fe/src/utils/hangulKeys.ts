/** 두벌식 자판에서 자모를 치는 영문 키. 겹모음과 겹받침은 누르는 차례대로 적는다. */
const INITIALS = "r R s e E f a q Q t T d w W c z x v g".split(" ");
const VOWELS = "k o i O j p u P h hk ho hl y n nj np nl b m ml l".split(" ");
const FINALS = " r R rt s sw sg e f fr fa fq ft fx fv fg a q qt t T d w c z x v g".split(" ");
/** 홀로 쓰인 자모 ㄱ(U+3131)부터 ㅣ(U+3163)까지 */
const JAMO = (
  "r R rt s sw sg e E f fr fa fq ft fx fv fg a q Q qt t T d w W c z x v g " + VOWELS.join(" ")
).split(" ");

const HANGUL = /[ㄱ-ㅣ가-힣]/;
const HANGUL_RUN = /[ㄱ-ㅣ가-힣]+/g;

export const hasHangul = (text: string) => HANGUL.test(text);

function keysOf(char: string): string {
  const code = char.charCodeAt(0);
  if (code < 0xac00) return JAMO[code - 0x3131];
  const index = code - 0xac00;
  return (
    INITIALS[Math.floor(index / 588)] + VOWELS[Math.floor((index % 588) / 28)] + FINALS[index % 28]
  );
}

/**
 * 한글 자판으로 잘못 친 글자를 같은 자리의 영문 키로 되돌린다 (ㅗㅑ → hi).
 * 한글에는 대소문자가 없어서(Shift+ㅗ도 ㅗ), 실제로 누른 글자쇠(pressed)에 같은 순서가 있으면 그 대소문자를 따른다.
 */
export function hangulToKeys(text: string, pressed = ""): string {
  return text.replace(HANGUL_RUN, (run) => {
    const keys = [...run].map(keysOf).join("");
    const at = pressed.toLowerCase().lastIndexOf(keys.toLowerCase());
    return at < 0 ? keys : pressed.slice(at, at + keys.length);
  });
}
