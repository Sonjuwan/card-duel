import '../../packages/engine/src/types.ts';

declare module '../../packages/engine/src/types.ts' {
  interface CoinCard {
    /** The generated Coin has no collectible-card rarity. */
    readonly rarity?: never;
  }
}
