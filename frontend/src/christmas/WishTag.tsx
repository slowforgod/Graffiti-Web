import type { CSSProperties } from "react";
import tagArt from "./assets/wish-tag.png";

interface Props {
  mine: boolean;
  onOpen: () => void;
  style?: CSSProperties;
}

// A wish on the tree is the back of a gift tag; its words show only when the tag is pressed (현, 2026-12-17).
export default function WishTag({ mine, onOpen, style }: Props) {
  return (
    <button
      type="button"
      className={mine ? "wish-tag mine" : "wish-tag"}
      aria-label={mine ? "내 소원 보기" : "소원 보기"}
      onClick={onOpen}
      style={style}
    >
      <img src={tagArt} alt="" />
    </button>
  );
}
