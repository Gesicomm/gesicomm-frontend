const EMOJIS = ['😀', '😊', '😉', '😍', '🙏', '👍', '👌', '👏', '🙌', '💪', '🎉', '🔥', '❤️', '💙', '✅', '❌', '⭐', '📦', '🚚', '💳', '💵', '📍', '⏰', '📸', '🛍️', '🎁', '😅', '🤔', '😢', '👋'];

/** Selector liviano de emojis (sin dependencias). */
export function EmojiPicker({ alElegir }) {
  return (
    <div className="wv-popover wv-emoji-grid" role="menu" aria-label="Emojis">
      {EMOJIS.map((e) => <button key={e} type="button" role="menuitem" onClick={() => alElegir(e)}>{e}</button>)}
    </div>
  );
}
