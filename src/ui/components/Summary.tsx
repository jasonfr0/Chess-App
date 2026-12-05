/**
 * The verdict line on a move. A good, top or book move's starts with a tick, which pops in; key it by the
 * move's message so it pops once per move (not when the text is reworded or the line is explained).
 */
export function Summary({ text }: { text: string }) {
  return <p className={text.startsWith('✓') ? 'summary tick' : 'summary'}>{text}</p>;
}
