/** 학점은 정수로 떨어지면 정수로, 아니면 소수 한 자리로 보여준다. */
export function credits(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
