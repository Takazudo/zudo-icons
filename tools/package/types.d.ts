type Paint = "ink" | "spot" | "hue";
type Stroke = {
  readonly fill: "none";
  readonly stroke: Paint;
  readonly "stroke-width": number;
};
type Fill = { readonly fill: Paint };
type Shape =
  | {
      readonly kind: "g";
      readonly children: readonly VectorNode[];
      readonly transform?: readonly Transform[];
    }
  | ({
      readonly kind: "circle";
      readonly cx: number;
      readonly cy: number;
      readonly r: number;
    } & Fill)
  | ({
      readonly kind: "rect";
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly rx: number;
    } & (Fill | Stroke))
  | ({ readonly kind: "path"; readonly d: readonly Command[] } & (
      | (Fill & { readonly "fill-rule": "evenodd" })
      | (Stroke & {
          readonly "stroke-linecap": "round" | "square" | "butt";
          readonly "stroke-linejoin": "miter" | "round";
        })
    ));
export type VectorNode = Shape & { readonly opacity?: number };
export type Leaf<F extends Family = Family, K extends Drawable = Drawable> = {
  readonly family: F;
  readonly id: K;
  readonly viewBox: readonly [0, 0, 24, 24];
  readonly nodes: readonly VectorNode[];
};
export type Selection =
  | { readonly enabled: false }
  | {
      readonly enabled: true;
      readonly family: Family;
      readonly ids: readonly Drawable[];
    };
