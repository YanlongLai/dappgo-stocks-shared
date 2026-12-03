/** Whole counts with thousands separators for tile links (「查看全部 1,836 檔 ›」). */
export function formatCount(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
