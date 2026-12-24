/** 학생 수. 5명이 안 되면 누구인지 짐작할 수 있어 서버가 비워서 준다 */
export const peopleLabel = (count: number | null) =>
  count === null ? "5명 미만" : `${count.toLocaleString()}명`;
