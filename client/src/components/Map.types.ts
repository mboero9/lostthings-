import type { Point, Post } from "../lib/types";

export type MapProps = {
  center: Point;
  selected?: Point;
  posts?: Post[];
  onPick?: (point: Point) => void;
  onSelectPost?: (post: Post) => void;
  label?: string;
};
